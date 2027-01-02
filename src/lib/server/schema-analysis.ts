import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";
import { readSpreadsheet, SheetError } from "./sheets-data";
import { sheetOwner, sheetsAccess, verifyOrigin, type Owner } from "./sheets-account";

const roles = ["inventory", "services", "customers", "transactions", "pricing", "schedule", "faq", "other"];
const fields = ["item_id", "item_name", "category", "unit_price", "pricing_unit", "stock_qty", "status",
  "customer_id", "customer_name", "customer_phone", "transaction_id", "start_datetime", "end_datetime",
  "duration", "quantity", "total_price", "notes", "created_at", "unmapped"];
const types = ["string", "integer", "decimal", "currency", "date", "time", "datetime", "boolean", "phone", "email", "enum", "unknown"];
type Col = { original_name: string; column_index: number; canonical_field: string; data_type: string;
  nullable: boolean; is_primary_key: boolean; is_foreign_key: boolean; is_formula_suspected: boolean;
  confidence: number; needs_review: boolean; notes?: string | null };
type Ws = { sheet_name: string; sheet_id: string | number; header_row_index: number; role: string;
  confidence: number; needs_review: boolean; warnings: string[]; columns: Col[] };
type Analysis = { structure_hash: string; worksheets: Ws[]; relationships: { from_sheet: string; from_column: string;
  to_sheet: string; to_column: string; relationship_type: string; description: string }[];
  warnings: string[]; usage?: { provider: string; model: string } };

export async function schemaRequest(request: Request, action: (owner: Owner) => Promise<unknown>) {
  const reply = (body: unknown, status = 200) => Response.json(body, {
    status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
  try {
    if (request.method !== "GET") verifyOrigin(request);
    return reply(await action(await sheetOwner()));
  } catch (error) {
    if (error instanceof SheetError) return reply({ error: error.kind }, error.status);
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) return reply({ error: "network" }, 502);
    return reply({ error: "failed" }, 503);
  }
}

async function selectedFile(owner: Owner) {
  const file = await db().spreadsheet.findFirst({ where: { workspaceId: owner.workspaceId, status: "connected",
    connection: { connectedById: owner.connectedById, googleSubject: owner.googleSubject, status: "active" } },
    orderBy: [{ lastCheckedAt: "desc" }, { id: "desc" }] });
  if (!file) throw new SheetError("file_missing", 404);
  return file;
}

function structureHash(tabs: { title: string; headers: string[] }[]) {
  const snapshot = tabs.map(t => [t.title.trim(), t.headers.map(h => h.trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean)])
    .sort((a, b) => String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0);
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
}

function normalizeHeader(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function hasHeaderCandidate(rows: unknown[][]) {
  return rows.slice(0, 5).some(row => row.filter(cell => normalizeHeader(cell)).length >= 2);
}

async function readGridRows(token: string, id: string, tabs: { gid: number; title: string }[], limit: number) {
  const rows = new Map<number, unknown[][]>();
  for (let i = 0; i < tabs.length; i += 50) {
    const batch = tabs.slice(i, i + 50);
    const raw = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + id + "/values:batchGetByDataFilter", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(25000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ dataFilters: batch.map(t => ({
        gridRange: { sheetId: t.gid, startRowIndex: 0, endRowIndex: limit },
      })), majorDimension: "ROWS", valueRenderOption: "FORMATTED_VALUE" }),
    });
    if (raw.status === 401) throw new SheetError("reconnect", 401);
    if (!raw.ok) throw new SheetError("access", 502);
    const values = await raw.json() as { valueRanges?: { dataFilters?: { gridRange: { sheetId?: number } }[];
      valueRange?: { values?: unknown[][] } }[] };
    for (const item of values.valueRanges ?? []) for (const filter of item.dataFilters ?? [])
      rows.set(filter.gridRange.sheetId ?? 0, item.valueRange?.values ?? []);
  }
  return rows;
}

export async function readSchema(owner: Owner) {
  const file = await selectedFile(owner);
  const version = await db().schemaVersion.findFirst({ where: { workspaceId: owner.workspaceId, spreadsheetId: file.id },
    orderBy: { versionNo: "desc" }, include: { worksheets: { include: { sheetColumns: { orderBy: { columnIndex: "asc" } } },
      orderBy: { sheetGid: "asc" } } } });
  const rels = version ? await db().sheetRelationship.findMany({ where: {
    workspaceId: owner.workspaceId, fromColumn: { worksheet: { schemaVersionId: version.id } } },
    include: { fromColumn: { include: { worksheet: true } }, toColumn: { include: { worksheet: true } } } }) : [];
  return { file: { id: file.spreadsheetId, title: file.title }, version: version ? {
    id: version.id.toString(), versionNo: version.versionNo, status: version.status,
    provider: version.provider, model: version.model, warnings: version.warnings,
    worksheets: version.worksheets.map(w => ({ id: w.id.toString(), gid: Number(w.sheetGid), title: w.title,
      headerRowIndex: w.headerRowIndex,
      role: w.role, confidence: Number(w.confidence), needsReview: w.needsReview, warnings: w.warnings,
      columns: w.sheetColumns.map(c => ({ id: c.id.toString(), name: c.originalName, index: c.columnIndex,
        field: c.canonicalField, type: c.dataType, confidence: Number(c.confidence), needsReview: c.needsReview,
        formula: c.isFormula, primaryKey: c.isPrimaryKey, foreignKey: c.isForeignKey, allowWrite: c.allowWrite })) })),
    relationships: rels.map(r => ({ from: r.fromColumn.worksheet.title + "." + r.fromColumn.originalName,
      to: r.toColumn.worksheet.title + "." + r.toColumn.originalName, description: r.description })),
  } : null };
}

export async function analyzeSchema(owner: Owner) {
  const file = await selectedFile(owner);
  const { token } = await sheetsAccess(owner);
  const preview = await readSpreadsheet(token, file.spreadsheetId);
  const grids = preview.tabs.filter(t => t.title);
  if (grids.length > 50) throw new SheetError("too_many_tabs", 400);
  const rows = await readGridRows(token, file.spreadsheetId, grids, 50);
  if (!grids.some(t => (rows.get(t.gid) ?? []).some(row => row.some(cell => normalizeHeader(cell)))))
    throw new SheetError("empty", 400);
  const tabs = grids.filter(t => hasHeaderCandidate(rows.get(t.gid) ?? []));
  if (!tabs.length) throw new SheetError("no_header", 400);
  const worksheets = tabs.map(t => ({ sheet_name: t.title, sheet_id: t.gid, headers: [],
    sample_rows: (rows.get(t.gid) ?? []).slice(0, 50), total_rows: (rows.get(t.gid) ?? []).length }));
  const workspace = await db().workspace.findUniqueOrThrow({ where: { id: owner.workspaceId },
    select: { nama: true, kategori: true, kategoriKhusus: true, mataUang: true } });
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) throw new SheetError("ai_config", 503);
  let response: Response;
  try {
    response = await fetch((process.env.AI_SERVICE_URL || "http://127.0.0.1:8001") + "/ai/v1/analyze-spreadsheet", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000),
      headers: { "Content-Type": "application/json", "X-Internal-Service-Key": key },
      body: JSON.stringify({ business_id: owner.workspaceId.toString(), business_name: workspace.nama,
        business_type: workspace.kategoriKhusus || workspace.kategori, currency: workspace.mataUang, language: "id",
        spreadsheet_id: file.spreadsheetId, spreadsheet_name: file.title, worksheets }),
    });
  } catch { throw new SheetError("ai_unavailable", 503); }
  if (response.status === 401) throw new SheetError("ai_auth", 502);
  if (!response.ok) throw new SheetError("ai_failed", 502);
  const result = await response.json() as Analysis;
  if (!/^[a-f0-9]{64}$/.test(result.structure_hash) ||
    !Array.isArray(result.worksheets) || result.worksheets.length !== tabs.length ||
    !Array.isArray(result.relationships) || !Array.isArray(result.warnings)) throw new SheetError("ai_invalid", 502);
  const tabMap = new Map(tabs.map(t => [t.title, t]));
  for (const ws of result.worksheets) {
    const tab = tabMap.get(ws.sheet_name);
    const header = (rows.get(tab?.gid ?? -1) ?? [])[ws.header_row_index] ?? [];
    if (!tab || Number(ws.sheet_id) !== tab.gid || !roles.includes(ws.role) ||
      !Array.isArray(ws.columns) || !ws.columns.length || ws.columns.length !== header.filter(cell => normalizeHeader(cell)).length)
      throw new SheetError("ai_invalid", 502);
    for (const col of ws.columns) if (normalizeHeader(header[col.column_index]) !== col.original_name ||
      !fields.includes(col.canonical_field) || !types.includes(col.data_type)) throw new SheetError("ai_invalid", 502);
  }
  if (result.structure_hash !== structureHash(result.worksheets.map(ws => ({
    title: ws.sheet_name, headers: ws.columns.map(col => col.original_name),
  })))) throw new SheetError("ai_invalid", 502);
  await db().$transaction(async tx => {
    const last = await tx.schemaVersion.findFirst({ where: { workspaceId: owner.workspaceId, spreadsheetId: file.id },
      orderBy: { versionNo: "desc" }, select: { versionNo: true } });
    const version = await tx.schemaVersion.create({ data: { workspaceId: owner.workspaceId, spreadsheetId: file.id,
      versionNo: (last?.versionNo ?? 0) + 1, structureHash: Buffer.from(result.structure_hash, "hex"),
      provider: result.usage?.provider ?? "unknown", model: result.usage?.model ?? null,
      status: "review", warnings: result.warnings } });
    const ids = new Map<string, bigint>();
    for (const ws of result.worksheets) {
      const sheet = await tx.worksheet.create({ data: { workspaceId: owner.workspaceId, schemaVersionId: version.id,
        sheetGid: BigInt(String(ws.sheet_id)), title: ws.sheet_name, role: ws.role,
        headerRowIndex: ws.header_row_index, confidence: ws.confidence,
        needsReview: ws.needs_review, warnings: ws.warnings } });
      for (const col of ws.columns) {
        const saved = await tx.sheetColumn.create({ data: { workspaceId: owner.workspaceId, worksheetId: sheet.id,
          columnIndex: col.column_index, originalName: col.original_name, canonicalField: col.canonical_field,
          dataType: col.data_type, nullable: col.nullable, isPrimaryKey: col.is_primary_key,
          isForeignKey: col.is_foreign_key, isFormula: col.is_formula_suspected, allowWrite: false,
          confidence: col.confidence, needsReview: col.needs_review, notes: col.notes } });
        ids.set(ws.sheet_name + "\u0000" + col.original_name, saved.id);
      }
    }
    for (const rel of result.relationships) {
      const from = ids.get(rel.from_sheet + "\u0000" + rel.from_column);
      const to = ids.get(rel.to_sheet + "\u0000" + rel.to_column);
      if (!from || !to || !["many_to_one", "one_to_one", "one_to_many"].includes(rel.relationship_type))
        throw new SheetError("ai_invalid", 502);
      await tx.sheetRelationship.create({ data: { workspaceId: owner.workspaceId, fromColumnId: from,
        toColumnId: to, cardinality: rel.relationship_type, description: rel.description } });
    }
  });
  return readSchema(owner);
}

export async function reviseSchema(owner: Owner, input: unknown) {
  const state = await readSchema(owner);
  if (!state.version || state.version.status !== "review") throw new SheetError("no_draft", 409);
  const edit = input as { kind?: string; id?: string; value?: string };
  if (!edit || !/^[0-9]+$/.test(edit.id ?? "")) throw new SheetError("invalid", 400);
  if (edit.kind === "role" && roles.includes(edit.value ?? "")) {
    if (!state.version.worksheets.some(w => w.id === edit.id)) throw new SheetError("invalid", 400);
    const saved = await db().worksheet.updateMany({ where: { id: BigInt(edit.id!), workspaceId: owner.workspaceId,
      schemaVersionId: BigInt(state.version.id), schemaVersion: { status: "review" } },
      data: { role: edit.value!, needsReview: false } });
    if (!saved.count) throw new SheetError("no_draft", 409);
  } else if ((edit.kind === "field" && fields.includes(edit.value ?? "")) ||
    (edit.kind === "type" && types.includes(edit.value ?? ""))) {
    if (!state.version.worksheets.some(w => w.columns.some(c => c.id === edit.id))) throw new SheetError("invalid", 400);
    const saved = await db().sheetColumn.updateMany({ where: { id: BigInt(edit.id!), workspaceId: owner.workspaceId,
      worksheet: { schemaVersionId: BigInt(state.version.id), schemaVersion: { status: "review" } } },
      data: edit.kind === "field" ? { canonicalField: edit.value!, needsReview: false } :
        { dataType: edit.value!, needsReview: false } });
    if (!saved.count) throw new SheetError("no_draft", 409);
  } else throw new SheetError("invalid", 400);
  return readSchema(owner);
}

export async function approveSchema(owner: Owner) {
  const state = await readSchema(owner);
  if (!state.version || state.version.status !== "review") throw new SheetError("no_draft", 409);
  const { token } = await sheetsAccess(owner);
  const preview = await readSpreadsheet(token, state.file.id);
  const rows = await readGridRows(token, state.file.id, preview.tabs, 5);
  const eligible = preview.tabs.filter(t => hasHeaderCandidate(rows.get(t.gid) ?? []));
  if (eligible.length !== state.version.worksheets.length) throw new SheetError("schema_changed", 409);
  const snapshots = state.version.worksheets.map(w => {
    const tab = eligible.find(t => t.gid === w.gid && t.title === w.title);
    const saved = rows.get(w.gid) ?? [];
    const header = saved[w.headerRowIndex];
    if (!tab || !header || !w.columns.every(c => normalizeHeader(header[c.index]) === c.name))
      throw new SheetError("schema_changed", 409);
    const actual = header.map(normalizeHeader).filter(Boolean);
    if (actual.length !== w.columns.length) throw new SheetError("schema_changed", 409);
    return { title: w.title, headers: actual };
  });
  const draft = await db().schemaVersion.findUniqueOrThrow({ where: { id: BigInt(state.version.id) },
    select: { structureHash: true } });
  if (structureHash(snapshots) !==
      Buffer.from(draft.structureHash).toString("hex")) throw new SheetError("schema_changed", 409);
  await db().$transaction(async tx => {
    const changed = await tx.schemaVersion.updateMany({ where: { id: BigInt(state.version!.id),
      workspaceId: owner.workspaceId, status: "review" },
      data: { status: "approved", reviewedAt: new Date(), reviewedById: owner.connectedById } });
    if (!changed.count) throw new SheetError("no_draft", 409);
    await tx.schemaVersion.updateMany({ where: { workspaceId: owner.workspaceId,
      spreadsheet: { spreadsheetId: state.file.id }, status: "approved",
      id: { not: BigInt(state.version!.id) } }, data: { status: "retired" } });
  });
  return readSchema(owner);
}
