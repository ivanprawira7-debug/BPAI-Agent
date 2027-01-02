import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { vaultKey } from "./google-vault";
import { connectionFor, sheetsAccess, type Owner } from "./sheets-account";
import { deleteSheetRow, insertSheetRowBelowHeader, readSheetValues, updateSheetCells } from "./sheets-booking";
import { generateNextSheetId } from "./owner-sheet-id";

type Change = { column: string; value: string };
type Proposal = { operation: "create" | "update" | "delete"; sheet_name: string;
  lookup_column?: string; lookup_value?: string; changes?: Change[] };
type StoredPlan = { operation: Proposal["operation"]; sheetName: string; sheetGid: number;
  headerRowIndex: number; headers: string[]; lookupColumn: string | null; lookupValue: string | null;
  oldRowHash: string | null; oldRow: string[] | null; generatedIdColumnIndex: number | null;
  changes: { column: string; columnIndex: number; value: string }[] };

export class OwnerSheetError extends Error {}
function invalid(message: string): never { throw new OwnerSheetError(message); }
function normalized(value: string) { return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("id"); }
function digest(row: string[]) { return createHash("sha256").update(JSON.stringify(row)).digest("hex"); }
function display(value: string) { return value.length > 90 ? `${value.slice(0, 87)}...` : value; }

async function seal(plan: StoredPlan, workspaceId: bigint, telegramUserId: bigint) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await vaultKey(), iv);
  cipher.setAAD(Buffer.from(`owner-sheet:${workspaceId}:${telegramUserId}`));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(plan), "utf8"), cipher.final()]);
  return Uint8Array.from(Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
}

async function open(bytes: Uint8Array, workspaceId: bigint, telegramUserId: bigint): Promise<StoredPlan> {
  const data = Buffer.from(bytes);
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(`owner-sheet:${workspaceId}:${telegramUserId}`));
  decipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8")) as StoredPlan;
}

async function sheetContext(owner: Owner) {
  const connection = await connectionFor(owner);
  const file = connection?.spreadsheets[0];
  if (!file) invalid("Spreadsheet belum terhubung.");
  const schema = await db().schemaVersion.findFirst({
    where: { workspaceId: owner.workspaceId, spreadsheetId: file.id },
    orderBy: { versionNo: "desc" },
    include: { worksheets: { include: { sheetColumns: true } } },
  });
  if (!schema || schema.status !== "approved") invalid("Struktur spreadsheet terbaru belum disetujui.");
  return { file, schema };
}

function findUniqueRow(rows: string[][], headerRowIndex: number, columnIndex: number, value: string) {
  const matches: number[] = [];
  for (let index = headerRowIndex + 1; index < rows.length; index++) {
    if (normalized(rows[index]?.[columnIndex] ?? "") === normalized(value)) matches.push(index);
  }
  if (!matches.length) invalid("Data target tidak ditemukan. Periksa nilai identitasnya.");
  if (matches.length > 1) invalid("Ada beberapa baris yang cocok. Gunakan kolom dan nilai identitas yang lebih unik.");
  return matches[0];
}

export async function prepareOwnerSheetChange(params: {
  owner: Owner; telegramUserId: bigint; chatId: bigint; proposal: Record<string, unknown>;
}) {
  const { owner, telegramUserId, chatId } = params;
  const input = params.proposal as Proposal;
  if (!["create", "update", "delete"].includes(input.operation)) invalid("Jenis perubahan tidak dikenali.");
  const { file, schema } = await sheetContext(owner);
  const worksheet = schema.worksheets.find(w => normalized(w.title) === normalized(String(input.sheet_name ?? "")));
  if (!worksheet) invalid("Tab tidak ditemukan dalam struktur spreadsheet yang disetujui.");
  const { token } = await sheetsAccess(owner);
  const rows = await readSheetValues(token, file.spreadsheetId, worksheet.title);
  const headers = (rows[worksheet.headerRowIndex] ?? []).map(h => h.trim().replace(/\s+/g, " "));
  if (!headers.length) invalid("Baris header tab tidak ditemukan.");
  for (const column of worksheet.sheetColumns) {
    if (normalized(headers[column.columnIndex] ?? "") !== normalized(column.originalName)) {
      invalid("Struktur kolom Sheet berubah. Analisis ulang spreadsheet sebelum mengubah data.");
    }
  }
  const rawChanges = Array.isArray(input.changes) ? input.changes : [];
  if (rawChanges.length > 12) invalid("Maksimal 12 kolom dalam satu perubahan.");
  const idColumn = input.operation === "create" ? worksheet.sheetColumns.find(column =>
    !column.isForeignKey && !column.isFormula &&
    /^(id|id[\s_-].+|.+[\s_-]id|kode(?:[\s_-].*)?)$/i.test(column.originalName.trim()) &&
    (column.isPrimaryKey || column.canonicalField.endsWith("_id"))
  ) ?? worksheet.sheetColumns.find(column =>
    !column.isForeignKey && !column.isFormula &&
    /^(id|id[\s_-].+|.+[\s_-]id|kode(?:[\s_-].*)?)$/i.test(column.originalName.trim())
  ) : null;
  if (idColumn && headers.filter(header => normalized(header) === normalized(idColumn.originalName)).length !== 1) {
    invalid("Nama kolom ID tidak unik di Sheet. Analisis ulang struktur tab.");
  }
  const effectiveChanges = rawChanges.filter(entry =>
    !idColumn || typeof entry?.column !== "string" || normalized(entry.column) !== normalized(idColumn.originalName)
  );
  if (input.operation !== "delete" && !effectiveChanges.length) invalid("Sebutkan kolom dan nilai yang ingin disimpan.");
  const seen = new Set<number>();
  const changes = effectiveChanges.map(entry => {
    if (!entry || typeof entry.column !== "string" || typeof entry.value !== "string") {
      invalid("Format perubahan kolom tidak valid.");
    }
    const column = worksheet.sheetColumns.find(c => normalized(c.originalName) === normalized(entry.column));
    if (!column) invalid(`Kolom '${entry.column}' tidak ada pada tab ${worksheet.title}.`);
    if (column.isFormula) invalid(`Kolom '${column.originalName}' berisi rumus dan tidak boleh diubah.`);
    if (input.operation === "update" && column.isPrimaryKey) invalid("Kolom ID utama tidak boleh diubah.");
    if (headers.filter(h => normalized(h) === normalized(column.originalName)).length !== 1) invalid("Nama kolom tidak unik di Sheet. Analisis ulang struktur tab.");
    if (seen.has(column.columnIndex)) invalid(`Kolom '${column.originalName}' disebut lebih dari sekali.`);
    if (entry.value.length > 200) invalid(`Nilai kolom '${column.originalName}' terlalu panjang (maksimal 200 karakter).`);
    if (/[\t\r\n]/.test(entry.value)) invalid(`Nilai kolom '${column.originalName}' tidak boleh berisi tab atau baris baru.`);
    seen.add(column.columnIndex);
    return { column: column.originalName, columnIndex: column.columnIndex, value: entry.value };
  });
  if (idColumn) {
    const id = generateNextSheetId(rows.slice(worksheet.headerRowIndex + 1).map(row => row[idColumn.columnIndex] ?? ""), idColumn.dataType);
    changes.unshift({ column: idColumn.originalName, columnIndex: idColumn.columnIndex, value: id });
  }
  let lookupColumn: string | null = null;
  let lookupValue: string | null = null;
  let oldRow: string[] | null = null;
  if (input.operation !== "create") {
    lookupColumn = String(input.lookup_column ?? "").trim();
    lookupValue = String(input.lookup_value ?? "").trim();
    if (!lookupColumn || !lookupValue) invalid("Untuk mengubah atau menghapus, sebutkan kolom dan nilai identitas baris yang unik.");
    const column = worksheet.sheetColumns.find(c => normalized(c.originalName) === normalized(lookupColumn!));
    if (!column) invalid("Kolom identitas tidak ditemukan pada tab yang dipilih.");
    if (headers.filter(h => normalized(h) === normalized(column.originalName)).length !== 1) invalid("Nama kolom identitas tidak unik di Sheet.");
    const index = findUniqueRow(rows, worksheet.headerRowIndex, column.columnIndex, lookupValue);
    oldRow = rows[index] ?? [];
    lookupColumn = column.originalName;
    if (input.operation === "update" && changes.some(c => c.columnIndex === column.columnIndex)) {
      invalid("Kolom identitas baris tidak boleh diubah dalam operasi ini.");
    }
    if (worksheet.role === "transactions") {
      const idColumn = worksheet.sheetColumns.find(c => c.canonicalField === "transaction_id");
      const bookingCode = idColumn ? oldRow[idColumn.columnIndex] : null;
      if (bookingCode && await db().bookingRequest.findUnique({
        where: { workspaceId_bookingCode: { workspaceId: owner.workspaceId, bookingCode } }, select: { id: true },
      })) invalid("Pesanan ini dikelola sistem booking BPAI. Gunakan tombol Setujui/Tolak agar status MySQL dan Sheet tetap sinkron.");
    }
  }
  if (input.operation === "delete" && changes.length) invalid("Penghapusan baris tidak menerima nilai kolom baru.");
  const plan: StoredPlan = {
    operation: input.operation, sheetName: worksheet.title, sheetGid: Number(worksheet.sheetGid),
    headerRowIndex: worksheet.headerRowIndex, headers, lookupColumn, lookupValue,
    oldRowHash: oldRow ? digest(oldRow) : null, oldRow,
    generatedIdColumnIndex: idColumn?.columnIndex ?? null, changes,
  };
  await db().telegramOwnerSheetChange.updateMany({
    where: { workspaceId: owner.workspaceId, telegramUserId, chatId, status: "pending" },
    data: { status: "cancelled", completedAt: new Date() },
  });
  await db().telegramOwnerSheetChange.create({ data: {
    workspaceId: owner.workspaceId, telegramUserId, chatId, spreadsheetId: file.id,
    schemaVersionId: schema.id, planEncrypted: await seal(plan, owner.workspaceId, telegramUserId),
    expiresAt: new Date(Date.now() + 10 * 60_000),
  } });
  const label = { create: "menambahkan", update: "mengubah", delete: "menghapus" }[plan.operation];
  const lines = [`Rencana ${label} data pada tab ${plan.sheetName}:`];
  if (plan.operation === "create") lines.push(`Posisi: baris ${plan.headerRowIndex + 2}, tepat di bawah header (baris lama bergeser turun).`);
  if (lookupColumn) lines.push(`Baris: ${lookupColumn} = ${display(lookupValue!)}`);
  if (plan.operation === "delete" && oldRow) {
    lines.push(...headers.map((h, i) => oldRow?.[i] ? `${h}: ${display(oldRow[i])}` : "").filter(Boolean).slice(0, 12));
  } else {
    lines.push(...changes.map(c => {
      const old = oldRow?.[c.columnIndex] ?? "(kosong)";
      return plan.operation === "update"
        ? `${c.column}: ${display(old)} → ${display(c.value)}`
        : `${c.column}: ${display(c.value)}`;
    }));
  }
  lines.push("", "Yakin ingin menjalankan perubahan ini? Balas YA untuk menyimpan atau TIDAK untuk membatalkan. Berlaku 10 menit.");
  return lines.join("\n");
}

export async function handleOwnerSheetConfirmation(params: {
  owner: Owner; telegramUserId: bigint; chatId: bigint; answer: "yes" | "no";
}): Promise<string | null> {
  const { owner, telegramUserId, chatId } = params;
  const pending = await db().telegramOwnerSheetChange.findFirst({
    where: { workspaceId: owner.workspaceId, telegramUserId, chatId, status: "pending" },
    orderBy: { id: "desc" },
  });
  if (!pending) return null;
  const now = new Date();
  if (pending.expiresAt <= now || params.answer === "no") {
    await db().telegramOwnerSheetChange.updateMany({
      where: { id: pending.id, status: "pending" },
      data: { status: pending.expiresAt <= now ? "expired" : "cancelled", completedAt: now },
    });
    return pending.expiresAt <= now ? "Konfirmasi sudah kedaluwarsa. Kirim permintaan perubahan lagi." : "Perubahan dibatalkan. Tidak ada data yang diubah.";
  }
  const claimed = await db().telegramOwnerSheetChange.updateMany({
    where: { id: pending.id, status: "pending", expiresAt: { gt: now } },
    data: { status: "processing" },
  });
  if (!claimed.count) return "Permintaan ini sudah diproses atau kedaluwarsa.";
  try {
    const plan = await open(pending.planEncrypted, owner.workspaceId, telegramUserId);
    const { file, schema } = await sheetContext(owner);
    if (file.id !== pending.spreadsheetId || schema.id !== pending.schemaVersionId) {
      invalid("Struktur spreadsheet telah berubah. Ajukan perubahan ulang.");
    }
    const worksheet = schema.worksheets.find(w => w.title === plan.sheetName && Number(w.sheetGid) === plan.sheetGid);
    if (!worksheet) invalid("Tab target telah berubah. Ajukan perubahan ulang.");
    const { token } = await sheetsAccess(owner);
    const rows = await readSheetValues(token, file.spreadsheetId, plan.sheetName);
    const headers = (rows[plan.headerRowIndex] ?? []).map(h => h.trim().replace(/\s+/g, " "));
    if (JSON.stringify(headers) !== JSON.stringify(plan.headers)) invalid("Header Sheet berubah. Ajukan perubahan ulang.");
    let result: string;
    if (plan.operation === "create") {
      if (plan.generatedIdColumnIndex !== null) {
        const generated = plan.changes.find(change => change.columnIndex === plan.generatedIdColumnIndex);
        if (!generated || rows.slice(plan.headerRowIndex + 1).some(row =>
          normalized(row[plan.generatedIdColumnIndex!] ?? "") === normalized(generated.value))) {
          invalid("ID yang disiapkan sudah digunakan. Ajukan penambahan ulang untuk membuat ID baru.");
        }
      }
      const values: string[] = Array(headers.length).fill("");
      for (const change of plan.changes) values[change.columnIndex] = change.value;
      const rowNumber = await insertSheetRowBelowHeader(token, file.spreadsheetId,
        plan.sheetGid, plan.headerRowIndex, values);
      result = `Data berhasil ditambahkan pada tab ${plan.sheetName}, baris ${rowNumber}.`;
    } else {
      const columnIndex = headers.findIndex(h => normalized(h) === normalized(plan.lookupColumn ?? ""));
      if (columnIndex < 0) invalid("Kolom identitas berubah. Ajukan perubahan ulang.");
      const index = findUniqueRow(rows, plan.headerRowIndex, columnIndex, plan.lookupValue ?? "");
      if (digest(rows[index] ?? []) !== plan.oldRowHash) invalid("Isi baris berubah sejak pratinjau. Ajukan perubahan ulang.");
      if (plan.operation === "update") {
        await updateSheetCells(token, file.spreadsheetId, plan.sheetName, index + 1, plan.changes);
        result = `Data pada tab ${plan.sheetName} berhasil diperbarui.`;
      } else {
        await deleteSheetRow(token, file.spreadsheetId, plan.sheetGid, index + 1);
        result = `Baris pada tab ${plan.sheetName} berhasil dihapus.`;
      }
    }
    await db().telegramOwnerSheetChange.update({ where: { id: pending.id }, data: { status: "done", completedAt: new Date() } });
    await db().auditLog.create({ data: { workspaceId: owner.workspaceId, actorType: "owner", action: `telegram_sheet_${plan.operation}`,
      targetType: "worksheet", targetId: plan.sheetName, outcome: "success", details: { changeId: pending.id.toString(), columns: plan.changes.map(c => c.column) } } })
      .catch(() => console.error("[owner-sheet] audit log gagal disimpan"));
    return result;
  } catch (error) {
    await db().telegramOwnerSheetChange.update({ where: { id: pending.id }, data: { status: "failed", completedAt: new Date() } });
    console.error("[owner-sheet] perubahan gagal", error instanceof Error ? error.name : "unknown");
    const reason = error instanceof OwnerSheetError ? error.message : "terjadi gangguan saat menyimpan";
    return `Perubahan belum dapat dipastikan berhasil: ${reason}. Periksa Sheet sebelum mengulang.`;
  }
}

export async function cancelPendingOwnerSheetChange(owner: Owner, telegramUserId: bigint, chatId: bigint) {
  await db().telegramOwnerSheetChange.updateMany({
    where: { workspaceId: owner.workspaceId, telegramUserId, chatId, status: "pending" },
    data: { status: "cancelled", completedAt: new Date() },
  });
}
