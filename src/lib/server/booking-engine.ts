import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { BookingRequest } from "@/generated/prisma/client";
import { db } from "./db";
import { vaultKey } from "./google-vault";
import { connectionFor, sheetsAccess, type Owner } from "./sheets-account";
import {
  findBookingRowNumber,
  insertSheetRowBelowHeader,
  readSheetValues,
  updateSheetCell,
} from "./sheets-booking";
import { telegramCall, telegramMethod } from "./telegram-connection";
import { getVerifiedOwner } from "./telegram-owner";

export const BOOKING_HOLD_TTL_MS = 30 * 60 * 1000; // 30 menit

const INACTIVE_SHEET_STATUSES = new Set([
  "ditolak",
  "kedaluwarsa",
  "konflik",
  "gagal_tulis_sheet",
  "cancelled",
  "canceled",
  "batal",
  "dibatalkan",
  "rejected",
  "expired",
  "completed",
  "selesai",
  "done",
]);

const UNAVAILABLE_ITEM_STATUSES = ["maintenance", "rusak", "perbaikan", "tidak tersedia", "nonaktif", "habis"];

const ZONES: Record<string, [string, string]> = {
  "WIB (UTC+7)": ["Asia/Jakarta", "+07:00"],
  "WITA (UTC+8)": ["Asia/Makassar", "+08:00"],
  "WIT (UTC+9)": ["Asia/Jayapura", "+09:00"],
};

export type ProposedBookingInput = {
  item_name?: string;
  start_datetime_iso?: string;
  duration_hours?: number;
  duration_days?: number;
  quantity?: number;
  customer_name?: string;
  customer_phone?: string;
  notes?: string;
};

type CustomerPII = {
  customerName: string;
  customerPhone: string;
  notes: string;
};

async function encryptCustomerPII(pii: CustomerPII, workspaceId: bigint, bookingCode: string): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await vaultKey(), iv);
  cipher.setAAD(Buffer.from(`booking:${workspaceId}:${bookingCode}`));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(pii), "utf8"), cipher.final()]);
  return Uint8Array.from(Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
}

async function decryptCustomerPII(
  data: Uint8Array,
  workspaceId: bigint,
  bookingCode: string,
): Promise<CustomerPII> {
  const buf = Buffer.from(data);
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), buf.subarray(0, 12));
  decipher.setAAD(Buffer.from(`booking:${workspaceId}:${bookingCode}`));
  decipher.setAuthTag(buf.subarray(12, 28));
  const plain = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
  return JSON.parse(plain) as CustomerPII;
}

function normalizeText(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function parseNumericPrice(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return 0;
  if (text.endsWith("k")) {
    const num = Number.parseFloat(text.slice(0, -1).replace(/[^\d.]/g, ""));
    return Number.isFinite(num) ? num * 1000 : 0;
  }
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number.parseFloat(digits) : 0;
}

function formatRupiah(amount: number, currency = "IDR"): string {
  if (currency.toUpperCase() === "IDR") {
    return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
  }
  return `${currency} ${amount.toLocaleString("id-ID")}`;
}

function formatSheetDateTime(dt: Date | null, zone: string): string {
  if (!dt) return "";
  return dt.toLocaleString("sv-SE", { timeZone: zone, hourCycle: "h23" }).slice(0, 16);
}

function formatDateTime(dt: Date | null, zone: string): string {
  if (!dt) return "-";
  return dt.toLocaleString("id-ID", {
    timeZone: zone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function parseIsoDate(raw: unknown, defaultOffset: string): Date | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const normalized = text.replace(" ", "T");
  const withZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(normalized) ? normalized : `${normalized}${defaultOffset}`;
  const dt = new Date(withZone);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function generateBookingCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = randomBytes(3).toString("hex").toUpperCase();
  return `BK-${yy}${mm}${dd}-${rand}`;
}

async function loadApprovedSchemaForBooking(owner: Owner) {
  const connection = await connectionFor(owner);
  const file = connection?.spreadsheets[0];
  if (!file) throw new Error("Spreadsheet belum terhubung.");
  const schema = await db().schemaVersion.findFirst({
    where: { workspaceId: owner.workspaceId, spreadsheetId: file.id, status: "approved" },
    orderBy: { versionNo: "desc" },
    include: {
      worksheets: {
        include: { sheetColumns: { orderBy: { columnIndex: "asc" } } },
        orderBy: { sheetGid: "asc" },
      },
    },
  });
  if (!schema) throw new Error("Skema spreadsheet belum disetujui.");
  const txSheet = schema.worksheets.find(w => w.role === "transactions");
  if (!txSheet) throw new Error("Worksheet transaksi/pesanan belum dipetakan.");
  const catalogSheet = schema.worksheets.find(w => ["inventory", "services", "pricing"].includes(w.role));
  const customersSheet = schema.worksheets.find(w => w.role === "customers");
  return { file, schema, txSheet, catalogSheet, customersSheet };
}

type WorksheetWithCols = Awaited<ReturnType<typeof loadApprovedSchemaForBooking>>["txSheet"];

function canonicalColumnMap(ws: WorksheetWithCols): Record<string, string> {
  const map: Record<string, string> = {};
  for (const col of ws.sheetColumns) {
    if (col.canonicalField !== "unmapped" && !map[col.canonicalField]) {
      map[col.canonicalField] = col.originalName;
    }
  }
  return map;
}

function formulaColumnsSet(ws: WorksheetWithCols): Set<string> {
  return new Set(ws.sheetColumns.filter(c => c.isFormula).map(c => c.originalName.trim().toLowerCase()));
}

function parseSheetRecords(raw: string[][], headerRowIndex: number): { headers: string[]; rows: Record<string, string>[] } {
  if (raw.length <= headerRowIndex) return { headers: [], rows: [] };
  const headers = raw[headerRowIndex].map(h => h.replace(/\s+/g, " ").trim());
  const rows: Record<string, string>[] = [];
  for (let i = headerRowIndex + 1; i < raw.length; i += 1) {
    const line = raw[i];
    if (!line.some(cell => String(cell ?? "").trim())) continue;
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      if (headers[c]) rec[headers[c]] = String(line[c] ?? "").trim();
    }
    rows.push(rec);
  }
  return { headers, rows };
}

function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

function countSheetOverlaps(params: {
  txRows: Record<string, string>[];
  txCols: Record<string, string>;
  itemId: string;
  itemName: string;
  reqStart: Date;
  reqEnd: Date;
  isDaily: boolean;
  defaultOffset: string;
  excludeBookingCode?: string;
}): number {
  const { txRows, txCols, itemId, itemName, reqStart, reqEnd, isDaily, defaultOffset, excludeBookingCode } = params;
  const idCol = txCols.item_id;
  const nameCol = txCols.item_name;
  const startCol = txCols.start_datetime;
  const endCol = txCols.end_datetime;
  const durCol = txCols.duration;
  const statusCol = txCols.status;
  const txIdCol = txCols.transaction_id;

  if (!startCol) return 0;
  let conflicts = 0;
  const targetId = normalizeText(itemId);
  const targetName = normalizeText(itemName);
  const excluded = normalizeText(excludeBookingCode);

  for (const row of txRows) {
    if (excluded && txIdCol && normalizeText(row[txIdCol]) === excluded) continue;
    const rowStatus = statusCol ? normalizeText(row[statusCol]) : "";
    if (rowStatus && INACTIVE_SHEET_STATUSES.has(rowStatus)) continue;

    const rowItemId = idCol ? normalizeText(row[idCol]) : "";
    const rowItemName = nameCol ? normalizeText(row[nameCol]) : "";
    const sameItem =
      (targetId && rowItemId && rowItemId === targetId) ||
      (targetName && rowItemName && rowItemName === targetName);
    if (!sameItem) continue;

    const exStart = parseIsoDate(row[startCol], defaultOffset);
    if (!exStart) continue;
    let exEnd = endCol ? parseIsoDate(row[endCol], defaultOffset) : null;
    if (!exEnd) {
      const durNum = durCol ? Math.max(1, Number.parseFloat(row[durCol]) || 1) : 1;
      exEnd = new Date(exStart.getTime() + durNum * (isDaily ? 86400000 : 3600000));
    }
    if (intervalsOverlap(reqStart, reqEnd, exStart, exEnd)) {
      conflicts += 1;
    }
  }
  return conflicts;
}

async function updateBookingRowStatusInSheet(params: {
  token: string;
  spreadsheetId: string;
  txSheet: WorksheetWithCols;
  bookingCode: string;
  fallbackRowNumber: number | null;
  newStatus: string;
}): Promise<{ ok: boolean; rowNumber: number | null; error?: string }> {
  const { token, spreadsheetId, txSheet, bookingCode, fallbackRowNumber, newStatus } = params;
  const txCols = canonicalColumnMap(txSheet);
  const statusColName = txCols.status;
  if (!statusColName) {
    return { ok: false, rowNumber: fallbackRowNumber, error: "Kolom status tidak dipetakan di tab transaksi." };
  }
  try {
    const idColName = txCols.transaction_id;
    let headers: string[] = [];
    let rowNumber = fallbackRowNumber;

    if (idColName) {
      const found = await findBookingRowNumber(
        token,
        spreadsheetId,
        txSheet.title,
        txSheet.headerRowIndex,
        idColName,
        bookingCode,
      );
      headers = found.headers;
      if (!found.rowNumber) {
        return { ok: false, rowNumber: null, error: `Baris booking ${bookingCode} tidak ditemukan di Sheet.` };
      }
      rowNumber = found.rowNumber;
    } else {
      const raw = await readSheetValues(token, spreadsheetId, txSheet.title);
      headers = (raw[txSheet.headerRowIndex] ?? []).map(h => h.replace(/\s+/g, " ").trim());
    }

    if (!rowNumber) {
      return { ok: false, rowNumber: null, error: `Baris booking ${bookingCode} tidak ditemukan di Sheet.` };
    }
    const statusColIdx = headers.findIndex(h => h.toLowerCase() === statusColName.trim().toLowerCase());
    if (statusColIdx < 0) {
      return { ok: false, rowNumber, error: `Kolom '${statusColName}' tidak ditemukan di Sheet.` };
    }
    await updateSheetCell(token, spreadsheetId, txSheet.title, rowNumber, statusColIdx, newStatus);
    return { ok: true, rowNumber };
  } catch (err) {
    return {
      ok: false,
      rowNumber: fallbackRowNumber,
      error: err instanceof Error ? err.message.slice(0, 200) : "Gagal memperbarui status di Google Sheet.",
    };
  }
}

export async function expireStaleBookingHolds(owner: Owner, token: string, txSheet: WorksheetWithCols, spreadsheetId: string) {
  const now = new Date();
  const expiredRows = await db().bookingRequest.findMany({
    where: {
      workspaceId: owner.workspaceId,
      status: "menunggu_konfirmasi",
      holdExpiresAt: { lte: now },
    },
    take: 20,
  });

  for (const row of expiredRows) {
    const updated = await db().bookingRequest.updateMany({
      where: { id: row.id, status: "menunggu_konfirmasi" },
      data: { status: "kedaluwarsa", decidedAt: now, decisionReason: "Melewati batas waktu konfirmasi owner." },
    });
    if (!updated.count) continue;

    const sheetRes = await updateBookingRowStatusInSheet({
      token,
      spreadsheetId,
      txSheet,
      bookingCode: row.bookingCode,
      fallbackRowNumber: row.sheetRowNumber,
      newStatus: "kedaluwarsa",
    });
    await db().bookingRequest.update({
      where: { id: row.id },
      data: {
        sheetSyncStatus: sheetRes.ok ? "synced" : "update_failed",
        sheetLastError: sheetRes.ok ? null : (sheetRes.error ?? "Gagal sinkron status kedaluwarsa"),
      },
    }).catch(() => null);
  }
}

export type CreateBookingResult =
  | {
      ok: true;
      duplicate: boolean;
      bookingCode: string;
      status: string;
      replyToCustomer: string;
    }
  | {
      ok: false;
      code: string;
      replyToCustomer: string;
    };

export async function createCustomerBooking(params: {
  owner: Owner;
  connectionId: bigint;
  botToken: string;
  telegramUpdateId: bigint;
  customerChatId: bigint;
  customerTelegramUserId?: bigint | null;
  proposed: ProposedBookingInput;
}): Promise<CreateBookingResult> {
  const { owner, connectionId, botToken, telegramUpdateId, customerChatId, customerTelegramUserId, proposed } = params;

  // 1. Idempotensi MySQL berdasarkan telegram_update_id
  const existingByUpdate = await db().bookingRequest.findUnique({
    where: { workspaceId_telegramUpdateId: { workspaceId: owner.workspaceId, telegramUpdateId } },
  });
  if (existingByUpdate) {
    return {
      ok: true,
      duplicate: true,
      bookingCode: existingByUpdate.bookingCode,
      status: existingByUpdate.status,
      replyToCustomer:
        `Permintaan booking Anda sudah tercatat sebelumnya dengan nomor ${existingByUpdate.bookingCode} ` +
        `(status: ${existingByUpdate.status}).`,
    };
  }

  // 2. Validasi kelengkapan 5 data wajib dari usulan AI
  const itemQuery = String(proposed.item_name ?? "").trim();
  const customerName = String(proposed.customer_name ?? "").trim();
  const customerPhone = String(proposed.customer_phone ?? "").trim();
  const notes = String(proposed.notes ?? "").trim();
  if (!itemQuery || !customerName || !customerPhone) {
    return {
      ok: false,
      code: "missing_fields",
      replyToCustomer:
        "Mohon lengkapi data booking terlebih dahulu (layanan/unit, jadwal, durasi atau jumlah, nama lengkap, dan nomor HP aktif).",
    };
  }

  const workspace = await db().workspace.findUniqueOrThrow({
    where: { id: owner.workspaceId },
    select: { nama: true, timezone: true, mataUang: true },
  });
  const [zone, offset] = ZONES[workspace.timezone] ?? ["Asia/Jakarta", "+07:00"];
  const { file, txSheet, catalogSheet } = await loadApprovedSchemaForBooking(owner);
  const { token } = await sheetsAccess(owner);

  // Bersihkan hold lama yang sudah lewat batas waktu
  await expireStaleBookingHolds(owner, token, txSheet, file.spreadsheetId);

  // 3. Validasi ulang harga & item dari Google Sheets katalog (AI tidak boleh menentukan harga!)
  const txCols = canonicalColumnMap(txSheet);
  let resolvedItemId = "";
  let resolvedItemName = itemQuery;
  let unitPrice = 0;
  let isDaily = false;
  let stockQty = 1;

  if (catalogSheet) {
    const catCols = canonicalColumnMap(catalogSheet);
    const catRaw = await readSheetValues(token, file.spreadsheetId, catalogSheet.title);
    const { rows: catRows } = parseSheetRecords(catRaw, catalogSheet.headerRowIndex);
    const q = normalizeText(itemQuery);
    const matched = catRows.find(rec => {
      const idVal = catCols.item_id ? normalizeText(rec[catCols.item_id]) : "";
      const nameVal = catCols.item_name ? normalizeText(rec[catCols.item_name]) : "";
      return (idVal && idVal === q) || (nameVal && (nameVal.includes(q) || q.includes(nameVal)));
    });
    if (!matched) {
      return {
        ok: false,
        code: "item_not_found",
        replyToCustomer: `Maaf, layanan atau unit "${itemQuery}" tidak ditemukan di daftar resmi kami. Mohon pilih dari daftar yang tersedia.`,
      };
    }
    const statusVal = catCols.status ? normalizeText(matched[catCols.status]) : "";
    if (UNAVAILABLE_ITEM_STATUSES.some(bad => statusVal.includes(bad))) {
      return {
        ok: false,
        code: "item_unavailable",
        replyToCustomer: `Maaf, unit atau layanan "${matched[catCols.item_name] || itemQuery}" saat ini berstatus "${matched[catCols.status]}" sehingga belum bisa dipesan.`,
      };
    }
    resolvedItemId = catCols.item_id ? matched[catCols.item_id] ?? "" : "";
    resolvedItemName = catCols.item_name ? matched[catCols.item_name] || itemQuery : itemQuery;
    unitPrice = catCols.unit_price ? parseNumericPrice(matched[catCols.unit_price]) : 0;
    const priceColName = (catCols.unit_price ?? "").toLowerCase();
    const pricingUnitVal = catCols.pricing_unit ? normalizeText(matched[catCols.pricing_unit]) : "";
    isDaily = priceColName.includes("hari") || pricingUnitVal.includes("hari") || pricingUnitVal.includes("day");
    if (catCols.stock_qty) {
      const parsedStock = Number.parseInt(matched[catCols.stock_qty] ?? "", 10);
      if (Number.isFinite(parsedStock)) {
        if (parsedStock <= 0) {
          return {
            ok: false,
            code: "out_of_stock",
            replyToCustomer: `Maaf, stok untuk "${resolvedItemName}" saat ini sedang habis.`,
          };
        }
        stockQty = parsedStock;
      }
    }
  }

  // Hitung durasi, jumlah, dan total harga secara deterministik di server
  const quantity = Math.max(1, Math.round(Number(proposed.quantity ?? 1) || 1));
  let durationValue = 1;
  let durationUnit: "hari" | "jam" | "unit" = isDaily ? "hari" : "jam";
  let multiplier = quantity;

  if (isDaily) {
    if (proposed.duration_days && proposed.duration_days > 0) {
      durationValue = Number(proposed.duration_days);
    } else if (proposed.duration_hours && proposed.duration_hours > 0) {
      durationValue = Math.max(1, Math.ceil(Number(proposed.duration_hours) / 24));
    } else {
      durationValue = 1;
    }
    durationUnit = "hari";
    multiplier = durationValue * quantity;
  } else if (proposed.duration_hours && proposed.duration_hours > 0) {
    durationValue = Number(proposed.duration_hours);
    durationUnit = "jam";
    multiplier = durationValue * quantity;
  } else if (proposed.duration_days && proposed.duration_days > 0) {
    durationValue = Number(proposed.duration_days) * 24;
    durationUnit = "jam";
    multiplier = Number(proposed.duration_days) * quantity;
  } else {
    durationValue = quantity;
    durationUnit = "unit";
    multiplier = quantity;
  }
  const totalPrice = Math.round(unitPrice * multiplier);

  // Validasi jadwal
  const startAt = parseIsoDate(proposed.start_datetime_iso, offset);
  if (txCols.start_datetime && !startAt) {
    return {
      ok: false,
      code: "invalid_schedule",
      replyToCustomer:
        "Mohon sebutkan tanggal dan jam mulai booking yang jelas agar saya bisa mengecek ketersediaan slotnya.",
    };
  }
  const endAt = startAt
    ? new Date(startAt.getTime() + durationValue * (durationUnit === "hari" ? 86400000 : 3600000))
    : null;

  // 4. Baca tab transaksi di Google Sheets + pre-write header check
  const txRaw = await readSheetValues(token, file.spreadsheetId, txSheet.title);
  const { headers: txHeaders, rows: txRows } = parseSheetRecords(txRaw, txSheet.headerRowIndex);
  const actualLower = new Set(txHeaders.map(h => h.toLowerCase()));
  const missingHeaders = ["transaction_id", "status"]
    .map(k => txCols[k])
    .filter((col): col is string => !!col && !actualLower.has(col.toLowerCase()));
  if (missingHeaders.length) {
    return {
      ok: false,
      code: "schema_drift",
      replyToCustomer:
        "Struktur kolom pesanan di Google Sheet mengalami perubahan sehingga pencatatan booking ditahan sementara. Silakan hubungi pemilik usaha.",
    };
  }

  const slotKey = normalizeText(resolvedItemId || resolvedItemName);
  const bookingCode = generateBookingCode();
  const now = new Date();
  const holdExpiresAt = new Date(now.getTime() + BOOKING_HOLD_TTL_MS);
  const customerEncrypted = await encryptCustomerPII(
    { customerName, customerPhone, notes },
    owner.workspaceId,
    bookingCode,
  );

  // 5. Transaksi terkunci MySQL: cek bentrok (Sheet + active MySQL holds) lalu buat tahan slot
  let bookingRecordId: bigint;
  try {
    const created = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${owner.workspaceId} FOR UPDATE`;

      // Cek ulang idempotensi di dalam lock
      const dup = await tx.bookingRequest.findUnique({
        where: { workspaceId_telegramUpdateId: { workspaceId: owner.workspaceId, telegramUpdateId } },
      });
      if (dup) return { duplicate: true as const, record: dup };

      if (startAt && endAt) {
        const sheetConflicts = countSheetOverlaps({
          txRows,
          txCols,
          itemId: resolvedItemId,
          itemName: resolvedItemName,
          reqStart: startAt,
          reqEnd: endAt,
          isDaily: durationUnit === "hari",
          defaultOffset: offset,
        });

        const activeHolds = await tx.bookingRequest.findMany({
          where: {
            workspaceId: owner.workspaceId,
            slotKey,
            OR: [
              { status: "disetujui" },
              { status: "menunggu_konfirmasi", holdExpiresAt: { gt: now } },
            ],
          },
          select: { bookingCode: true, startAt: true, endAt: true },
        });
        const mysqlOnlyConflicts = activeHolds.filter(h => {
          if (!h.startAt || !h.endAt) return false;
          // Hindari hitung ganda jika baris booking sudah ada di Google Sheets
          const txIdCol = txCols.transaction_id;
          const alreadyInSheet =
            !!txIdCol && txRows.some(r => normalizeText(r[txIdCol]) === normalizeText(h.bookingCode));
          if (alreadyInSheet) return false;
          return intervalsOverlap(startAt, endAt, h.startAt, h.endAt);
        }).length;

        if (sheetConflicts + mysqlOnlyConflicts >= stockQty) {
          throw new Error("SLOT_CONFLICT");
        }
      }

      const record = await tx.bookingRequest.create({
        data: {
          workspaceId: owner.workspaceId,
          spreadsheetId: file.id,
          connectionId,
          bookingCode,
          telegramUpdateId,
          customerChatId,
          customerTelegramUserId: customerTelegramUserId ?? null,
          slotKey,
          itemId: resolvedItemId || null,
          itemName: resolvedItemName,
          startAt,
          endAt,
          durationValue,
          durationUnit,
          quantity,
          unitPrice,
          totalPrice,
          currency: workspace.mataUang,
          customerEncrypted,
          status: "menunggu_konfirmasi",
          holdExpiresAt,
          sheetName: txSheet.title,
          sheetSyncStatus: "pending",
        },
      });
      return { duplicate: false as const, record };
    });

    if (created.duplicate) {
      return {
        ok: true,
        duplicate: true,
        bookingCode: created.record.bookingCode,
        status: created.record.status,
        replyToCustomer:
          `Permintaan booking Anda sudah tercatat sebelumnya dengan nomor ${created.record.bookingCode} ` +
          `(status: ${created.record.status}).`,
      };
    }
    bookingRecordId = created.record.id;
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_CONFLICT") {
      return {
        ok: false,
        code: "slot_conflict",
        replyToCustomer:
          `Maaf, jadwal untuk ${resolvedItemName} pada ${formatDateTime(startAt, zone)} sedang terisi atau sedang ditahan oleh pesanan lain. Silakan pilih waktu atau layanan lain.`,
      };
    }
    throw err;
  }

  // 6. Tulis baris booking ke Google Sheets (status: menunggu_konfirmasi) dengan hormati kolom rumus
  const readonlyFormulas = formulaColumnsSet(txSheet);
  const rowMap: Record<string, string | number> = {};
  const setCol = (canonical: string, val: string | number) => {
    const colName = txCols[canonical];
    if (colName) rowMap[colName] = val;
  };
  setCol("transaction_id", bookingCode);
  setCol("item_id", resolvedItemId);
  setCol("item_name", resolvedItemName);
  setCol("customer_name", customerName);
  setCol("customer_phone", customerPhone);
  setCol("start_datetime", formatSheetDateTime(startAt, zone));
  setCol("end_datetime", formatSheetDateTime(endAt, zone));
  setCol("duration", durationValue);
  setCol("quantity", quantity);
  setCol("total_price", totalPrice);
  setCol("status", "menunggu_konfirmasi");
  setCol("notes", notes);
  setCol("created_at", formatSheetDateTime(now, zone));

  const rowValues = txHeaders.map(h =>
    readonlyFormulas.has(h.toLowerCase()) ? "" : String(rowMap[h] ?? "").replace(/[\t\r\n]+/g, " "),
  );

  let appendedRowNumber: number | null = null;
  try {
    appendedRowNumber = await insertSheetRowBelowHeader(token, file.spreadsheetId,
      Number(txSheet.sheetGid), txSheet.headerRowIndex, rowValues);
  } catch (err) {
    // Penulisan Sheet gagal -> lepas hold di MySQL & tandai gagal_tulis_sheet
    const errMsg = err instanceof Error ? err.message.slice(0, 200) : "Gagal menulis baris ke Google Sheet.";
    await db().bookingRequest.update({
      where: { id: bookingRecordId },
      data: {
        status: "gagal_tulis_sheet",
        sheetSyncStatus: "append_failed",
        sheetLastError: errMsg,
      },
    }).catch(() => null);
    return {
      ok: false,
      code: "sheet_write_failed",
      replyToCustomer:
        "Maaf, permintaan booking belum dapat dicatat ke Google Sheet karena gangguan koneksi. Slot belum dikunci; silakan coba lagi beberapa saat lagi.",
    };
  }

  // Penulisan Sheet berhasil -> perbarui MySQL (tangani jika update MySQL gagal agar tercatat untuk rekonsiliasi)
  try {
    await db().bookingRequest.update({
      where: { id: bookingRecordId },
      data: {
        sheetRowNumber: appendedRowNumber,
        sheetSyncStatus: "synced",
        sheetLastError: null,
      },
    });
  } catch (err) {
    console.error("[booking-reconcile] Sheet insert sukses tetapi update MySQL gagal", {
      bookingCode,
      appendedRowNumber,
    });
    await db().bookingRequest.update({
      where: { id: bookingRecordId },
      data: {
        sheetSyncStatus: "needs_reconcile",
        sheetLastError: err instanceof Error ? err.message.slice(0, 200) : "mysql_post_append_failed",
      },
    }).catch(() => null);
  }

  // 7. Kirim ringkasan + tombol Setujui / Tolak ke chat Telegram pribadi Owner (jika sudah tertaut)
  const verifiedOwner = await getVerifiedOwner(owner.workspaceId);
  const durationLabel =
    durationUnit === "unit" ? `${quantity} unit` : `${durationValue} ${durationUnit} (${quantity} unit)`;
  const scheduleLabel = startAt ? formatDateTime(startAt, zone) : "Sesuai kesepakatan";

  if (verifiedOwner) {
    const ownerText = [
      `Permintaan Booking Baru (${workspace.nama})`,
      "",
      `Nomor Booking: ${bookingCode}`,
      `Pelanggan: ${customerName} (${customerPhone})`,
      `Layanan: ${resolvedItemName}`,
      `Jadwal: ${scheduleLabel}`,
      `Durasi/Jumlah: ${durationLabel}`,
      `Total Harga Resmi: ${formatRupiah(totalPrice, workspace.mataUang)}`,
      ...(notes ? [`Catatan: ${notes}`] : []),
      `Status: menunggu_konfirmasi`,
      `Batas Konfirmasi: ${formatDateTime(holdExpiresAt, zone)}`,
    ].join("\n");

    const sent = await telegramCall<{ message_id?: number }>(botToken, "sendMessage", {
      chat_id: Number(verifiedOwner.telegramUserId),
      text: ownerText,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "Setujui", callback_data: `bk:approve:${bookingCode}` },
            { text: "Tolak", callback_data: `bk:reject:${bookingCode}` },
          ],
        ],
      },
    });
    if (sent.ok && sent.result?.message_id) {
      await db().bookingRequest.update({
        where: { id: bookingRecordId },
        data: {
          ownerChatId: verifiedOwner.telegramUserId,
          ownerMessageId: BigInt(sent.result.message_id),
        },
      }).catch(() => null);
    }
  }

  const replyToCustomer = [
    `Permintaan booking Anda telah dicatat dengan nomor ${bookingCode}.`,
    "",
    `Layanan: ${resolvedItemName}`,
    `Jadwal: ${scheduleLabel}`,
    `Durasi/Jumlah: ${durationLabel}`,
    `Total Harga Resmi: ${formatRupiah(totalPrice, workspace.mataUang)}`,
    `Status: menunggu_konfirmasi`,
    "",
    verifiedOwner
      ? `Slot Anda ditahan sementara hingga ${formatDateTime(holdExpiresAt, zone)} sambil menunggu konfirmasi dari pemilik usaha. Kami akan memberi kabar begitu disetujui.`
      : "Permintaan sudah tercatat di Google Sheet dan menunggu konfirmasi pemilik usaha.",
  ].join("\n");

  return {
    ok: true,
    duplicate: false,
    bookingCode,
    status: "menunggu_konfirmasi",
    replyToCustomer,
  };
}

export type OwnerDecisionResult = {
  callbackNotice: string;
  updatedOwnerText: string;
};

export async function decideBookingByOwner(params: {
  owner: Owner;
  botToken: string;
  ownerTelegramUserId: bigint;
  bookingCode: string;
  decision: "approve" | "reject";
}): Promise<OwnerDecisionResult> {
  const { owner, botToken, ownerTelegramUserId, bookingCode, decision } = params;

  const workspace = await db().workspace.findUniqueOrThrow({
    where: { id: owner.workspaceId },
    select: { nama: true, timezone: true, mataUang: true },
  });
  const [zone, offset] = ZONES[workspace.timezone] ?? ["Asia/Jakarta", "+07:00"];
  const { file, txSheet, catalogSheet } = await loadApprovedSchemaForBooking(owner);
  const { token } = await sheetsAccess(owner);

  // Bersihkan hold kedaluwarsa terlebih dahulu sebelum membaca Sheet untuk cek ulang
  await expireStaleBookingHolds(owner, token, txSheet, file.spreadsheetId);

  // Baca data Sheet terbaru sebelum masuk kunci transaksi untuk re-check ketersediaan
  const txCols = canonicalColumnMap(txSheet);
  const txRaw = await readSheetValues(token, file.spreadsheetId, txSheet.title);
  const { rows: txRows } = parseSheetRecords(txRaw, txSheet.headerRowIndex);

  let stockQty = 1;
  if (catalogSheet) {
    const catCols = canonicalColumnMap(catalogSheet);
    if (catCols.stock_qty) {
      const catRaw = await readSheetValues(token, file.spreadsheetId, catalogSheet.title);
      const { rows: catRows } = parseSheetRecords(catRaw, catalogSheet.headerRowIndex);
      const bookingPreview = await db().bookingRequest.findUnique({
        where: { workspaceId_bookingCode: { workspaceId: owner.workspaceId, bookingCode } },
        select: { itemId: true, itemName: true },
      });
      if (bookingPreview) {
        const match = catRows.find(r => {
          const rId = catCols.item_id ? normalizeText(r[catCols.item_id]) : "";
          const rName = catCols.item_name ? normalizeText(r[catCols.item_name]) : "";
          return (bookingPreview.itemId && rId === normalizeText(bookingPreview.itemId)) ||
            rName === normalizeText(bookingPreview.itemName);
        });
        const parsed = match ? Number.parseInt(match[catCols.stock_qty] ?? "", 10) : NaN;
        if (Number.isFinite(parsed) && parsed > 0) stockQty = parsed;
      }
    }
  }

  const now = new Date();

  type TxOutcome =
    | { kind: "not_found" }
    | { kind: "already_decided"; status: string; itemName: string }
    | { kind: "expired"; record: BookingRequest }
    | { kind: "conflict"; record: BookingRequest }
    | { kind: "decided"; newStatus: "disetujui" | "ditolak"; record: BookingRequest };

  const outcome: TxOutcome = await db().$transaction(async tx => {
    // Kunci workspace & baris booking agar 2 klik persetujuan bersamaan tidak bisa bentrok
    await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${owner.workspaceId} FOR UPDATE`;
    const record = await tx.bookingRequest.findUnique({
      where: { workspaceId_bookingCode: { workspaceId: owner.workspaceId, bookingCode } },
    });
    if (!record) return { kind: "not_found" };
    if (record.status !== "menunggu_konfirmasi") {
      return { kind: "already_decided", status: record.status, itemName: record.itemName };
    }

    // 1. Cek apakah hold sudah kedaluwarsa
    if (record.holdExpiresAt.getTime() <= now.getTime()) {
      const updated = await tx.bookingRequest.update({
        where: { id: record.id },
        data: {
          status: "kedaluwarsa",
          decidedAt: now,
          decidedByTelegramId: ownerTelegramUserId,
          decisionReason: "Melewati batas waktu konfirmasi.",
          sheetSyncStatus: "pending",
        },
      });
      return { kind: "expired", record: updated };
    }

    // 2. Jika ditolak, langsung tandai ditolak
    if (decision === "reject") {
      const updated = await tx.bookingRequest.update({
        where: { id: record.id },
        data: {
          status: "ditolak",
          decidedAt: now,
          decidedByTelegramId: ownerTelegramUserId,
          decisionReason: "Ditolak oleh pemilik usaha.",
          sheetSyncStatus: "pending",
        },
      });
      return { kind: "decided", newStatus: "ditolak", record: updated };
    }

    // 3. Jika disetujui -> CEK ULANG KETERSEDIAAN sebelum menyetujui!
    if (record.startAt && record.endAt) {
      const otherApproved = await tx.bookingRequest.findMany({
        where: {
          workspaceId: owner.workspaceId,
          slotKey: record.slotKey,
          status: "disetujui",
          id: { not: record.id },
        },
        select: { bookingCode: true, startAt: true, endAt: true },
      });
      const mysqlApprovedConflicts = otherApproved.filter(
        b => b.startAt && b.endAt && intervalsOverlap(record.startAt!, record.endAt!, b.startAt, b.endAt),
      ).length;

      const sheetConflicts = countSheetOverlaps({
        txRows,
        txCols,
        itemId: record.itemId ?? "",
        itemName: record.itemName,
        reqStart: record.startAt,
        reqEnd: record.endAt,
        isDaily: record.durationUnit === "hari",
        defaultOffset: offset,
        excludeBookingCode: record.bookingCode,
      });

      // Hitung konflik unik (jangan hitung ganda baris yang ada di MySQL dan Sheet sekaligus)
      const approvedCodes = new Set(otherApproved.map(b => normalizeText(b.bookingCode)));
      const txIdCol = txCols.transaction_id;
      const sheetOnlyRows = txIdCol
        ? txRows.filter(r => !approvedCodes.has(normalizeText(r[txIdCol])))
        : txRows;
      const sheetOnlyConflicts = countSheetOverlaps({
        txRows: sheetOnlyRows,
        txCols,
        itemId: record.itemId ?? "",
        itemName: record.itemName,
        reqStart: record.startAt,
        reqEnd: record.endAt,
        isDaily: record.durationUnit === "hari",
        defaultOffset: offset,
        excludeBookingCode: record.bookingCode,
      });

      if (Math.max(sheetConflicts, mysqlApprovedConflicts + sheetOnlyConflicts) >= stockQty) {
        const updated = await tx.bookingRequest.update({
          where: { id: record.id },
          data: {
            status: "konflik",
            decidedAt: now,
            decidedByTelegramId: ownerTelegramUserId,
            decisionReason: "Slot sudah terisi oleh pesanan lain saat akan disetujui.",
            sheetSyncStatus: "pending",
          },
        });
        return { kind: "conflict", record: updated };
      }
    }

    const updated = await tx.bookingRequest.update({
      where: { id: record.id },
      data: {
        status: "disetujui",
        decidedAt: now,
        decidedByTelegramId: ownerTelegramUserId,
        decisionReason: "Disetujui oleh pemilik usaha.",
        sheetSyncStatus: "pending",
      },
    });
    return { kind: "decided", newStatus: "disetujui", record: updated };
  });

  if (outcome.kind === "not_found") {
    return {
      callbackNotice: "Booking tidak ditemukan.",
      updatedOwnerText: `Nomor booking ${bookingCode} tidak ditemukan di sistem.`,
    };
  }
  if (outcome.kind === "already_decided") {
    return {
      callbackNotice: `Sudah diproses (${outcome.status}).`,
      updatedOwnerText: `Booking ${bookingCode} (${outcome.itemName}) sudah diproses sebelumnya dengan status: ${outcome.status}.`,
    };
  }

  const targetStatus =
    outcome.kind === "expired"
      ? "kedaluwarsa"
      : outcome.kind === "conflict"
        ? "konflik"
        : outcome.newStatus;

  const pii = await decryptCustomerPII(
    outcome.record.customerEncrypted,
    owner.workspaceId,
    bookingCode,
  ).catch(() => ({ customerName: "-", customerPhone: "-", notes: "" }));

  // Update baris booking yang sama di Google Sheets
  const sheetRes = await updateBookingRowStatusInSheet({
    token,
    spreadsheetId: file.spreadsheetId,
    txSheet,
    bookingCode,
    fallbackRowNumber: outcome.record.sheetRowNumber,
    newStatus: targetStatus,
  });

  await db().bookingRequest.update({
    where: { id: outcome.record.id },
    data: {
      sheetRowNumber: sheetRes.rowNumber ?? outcome.record.sheetRowNumber,
      sheetSyncStatus: sheetRes.ok ? "synced" : "update_failed",
      sheetLastError: sheetRes.ok ? null : (sheetRes.error ?? "Gagal memperbarui Google Sheet"),
    },
  }).catch(() => null);

  const scheduleLabel = outcome.record.startAt
    ? formatDateTime(outcome.record.startAt, zone)
    : "Sesuai kesepakatan";
  const priceLabel = formatRupiah(Number(outcome.record.totalPrice), outcome.record.currency);

  // Kirim notifikasi hasil ke pelanggan
  let customerMessage = "";
  if (!sheetRes.ok && targetStatus === "disetujui") {
    customerMessage =
      `Booking ${bookingCode} (${outcome.record.itemName}) sudah diterima pemilik usaha, ` +
      `tetapi pencatatan status akhir di Google Sheet sedang disinkronkan. Mohon tunggu konfirmasi lanjutan.`;
  } else if (targetStatus === "disetujui") {
    customerMessage = [
      `Booking Anda DISETUJUI!`,
      "",
      `Nomor Booking: ${bookingCode}`,
      `Layanan: ${outcome.record.itemName}`,
      `Jadwal: ${scheduleLabel}`,
      `Total Harga: ${priceLabel}`,
      `Status: disetujui`,
    ].join("\n");
  } else if (targetStatus === "ditolak") {
    customerMessage =
      `Mohon maaf, permintaan booking ${bookingCode} (${outcome.record.itemName}, ${scheduleLabel}) ` +
      `belum dapat disetujui oleh pemilik usaha. Silakan hubungi kami atau ajukan jadwal lain.`;
  } else if (targetStatus === "kedaluwarsa") {
    customerMessage =
      `Permintaan booking ${bookingCode} (${outcome.record.itemName}) telah kedaluwarsa karena melewati batas waktu konfirmasi. Silakan kirim ulang pesanan bila masih berminat.`;
  } else {
    customerMessage =
      `Mohon maaf, permintaan booking ${bookingCode} (${outcome.record.itemName}, ${scheduleLabel}) ` +
      `tidak dapat disetujui karena slot tersebut baru saja terisi oleh pesanan lain. Silakan pilih jadwal lain.`;
  }

  await telegramMethod(botToken, "sendMessage", {
    chat_id: Number(outcome.record.customerChatId),
    text: customerMessage,
  });

  const syncLine = sheetRes.ok
    ? "Google Sheet: Tersinkron"
    : `Google Sheet: GAGAL diperbarui (${sheetRes.error ?? "periksa koneksi Sheet"}) — mohon cek baris ${bookingCode} secara manual.`;

  const updatedOwnerText = [
    `Booking ${bookingCode} — ${targetStatus.toUpperCase()}`,
    "",
    `Pelanggan: ${pii.customerName} (${pii.customerPhone})`,
    `Layanan: ${outcome.record.itemName}`,
    `Jadwal: ${scheduleLabel}`,
    `Total Harga: ${priceLabel}`,
    syncLine,
  ].join("\n");

  const callbackNotice =
    targetStatus === "disetujui"
      ? sheetRes.ok
        ? "Booking disetujui & Sheet diperbarui."
        : "Disetujui di MySQL, tetapi Sheet gagal diperbarui."
      : targetStatus === "ditolak"
        ? "Booking ditolak."
        : targetStatus === "kedaluwarsa"
          ? "Booking sudah kedaluwarsa."
          : "Gagal setujui: slot bentrok dengan pesanan lain.";

  return { callbackNotice, updatedOwnerText };
}

export async function sendPendingBookingsToOwner(params: {
  owner: Owner;
  botToken: string;
  ownerChatId: bigint;
}): Promise<{ count: number }> {
  const { owner, botToken, ownerChatId } = params;
  const workspace = await db().workspace.findUniqueOrThrow({
    where: { id: owner.workspaceId },
    select: { nama: true, timezone: true },
  });
  const [zone] = ZONES[workspace.timezone] ?? ["Asia/Jakarta", "+07:00"];
  const { file, txSheet } = await loadApprovedSchemaForBooking(owner);
  const { token } = await sheetsAccess(owner);

  // Bersihkan booking yang sudah lewat batas hold terlebih dahulu
  await expireStaleBookingHolds(owner, token, txSheet, file.spreadsheetId);

  const now = new Date();
  const pendingRows = await db().bookingRequest.findMany({
    where: {
      workspaceId: owner.workspaceId,
      status: "menunggu_konfirmasi",
      holdExpiresAt: { gt: now },
    },
    orderBy: { createdAt: "asc" },
    take: 10,
  });

  for (const row of pendingRows) {
    const pii = await decryptCustomerPII(
      row.customerEncrypted,
      owner.workspaceId,
      row.bookingCode,
    ).catch(() => ({ customerName: "-", customerPhone: "-", notes: "" }));

    const durationLabel =
      row.durationUnit === "unit" || !row.durationValue
        ? `${row.quantity} unit`
        : `${Number(row.durationValue)} ${row.durationUnit} (${row.quantity} unit)`;
    const scheduleLabel = row.startAt ? formatDateTime(row.startAt, zone) : "Sesuai kesepakatan";

    const ownerText = [
      `Booking Menunggu Konfirmasi (${workspace.nama})`,
      "",
      `Nomor Booking: ${row.bookingCode}`,
      `Pelanggan: ${pii.customerName} (${pii.customerPhone})`,
      `Layanan: ${row.itemName}`,
      `Jadwal: ${scheduleLabel}`,
      `Durasi/Jumlah: ${durationLabel}`,
      `Total Harga Resmi: ${formatRupiah(Number(row.totalPrice), row.currency)}`,
      ...(pii.notes ? [`Catatan: ${pii.notes}`] : []),
      `Status: menunggu_konfirmasi`,
      `Batas Konfirmasi: ${formatDateTime(row.holdExpiresAt, zone)}`,
    ].join("\n");

    const sent = await telegramCall<{ message_id?: number }>(botToken, "sendMessage", {
      chat_id: Number(ownerChatId),
      text: ownerText,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "Setujui", callback_data: `bk:approve:${row.bookingCode}` },
            { text: "Tolak", callback_data: `bk:reject:${row.bookingCode}` },
          ],
        ],
      },
    });
    if (sent.ok && sent.result?.message_id) {
      await db().bookingRequest.update({
        where: { id: row.id },
        data: {
          ownerChatId,
          ownerMessageId: BigInt(sent.result.message_id),
        },
      }).catch(() => null);
    }
  }

  return { count: pendingRows.length };
}
