import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { SheetError } from "./sheets-data";
import { connectionFor, sheetsAccess, type Owner } from "./sheets-account";
import { formatAgentReply } from "./format-agent-reply";

const READ_CAPABILITIES = [
  "get_product_information",
  "get_rental_price",
  "check_availability",
  "check_inventory",
  "get_booking_status",
] as const;
const WRITE_CAPABILITIES = ["create_booking"] as const;
const ALL_CAPABILITIES = [...READ_CAPABILITIES, ...WRITE_CAPABILITIES] as const;
const ZONES: Record<string, [string, string]> = {
  "WIB (UTC+7)": ["Asia/Jakarta", "+07:00"],
  "WITA (UTC+8)": ["Asia/Makassar", "+08:00"],
  "WIT (UTC+9)": ["Asia/Jayapura", "+09:00"],
};
type AgentCapability = typeof ALL_CAPABILITIES[number];
type SetupInput = { name: string; tone: string; greeting: string; instructions: string; capabilities: AgentCapability[] };
type CompiledTool = { tool_name: string; action_type: "read" | "write"; description: string;
  ui_summary?: string; input_schema: Record<string, unknown>; sheet_binding: Record<string, unknown>;
  requires_confirmation: boolean; enabled: boolean };
type Compiled = { config_hash: string; schema_version: number; compiled_system_prompt: string;
  tools: CompiledTool[]; warnings: string[] };

async function activeSchema(owner: Owner) {
  const connection = await connectionFor(owner);
  const file = connection?.spreadsheets[0];
  if (!file) throw new SheetError("file_missing", 404);
  const schema = await db().schemaVersion.findFirst({ where: {
    workspaceId: owner.workspaceId, spreadsheetId: file.id },
    orderBy: { versionNo: "desc" },
    include: { worksheets: { include: { sheetColumns: { orderBy: { columnIndex: "asc" } } },
      orderBy: { sheetGid: "asc" } } },
  });
  if (!schema || schema.status !== "approved") throw new SheetError("schema_required", 409);
  const relations = await db().sheetRelationship.findMany({ where: {
    workspaceId: owner.workspaceId, fromColumn: { worksheet: { schemaVersionId: schema.id } } },
    include: { fromColumn: { include: { worksheet: true } }, toColumn: { include: { worksheet: true } } } });
  return { file, schema, relations };
}

function supportedCapabilities(schema: Awaited<ReturnType<typeof activeSchema>>["schema"]) {
  const tabs = schema.worksheets;
  const catalog = tabs.find(w => ["inventory", "services", "pricing"].includes(w.role));
  const inventory = tabs.find(w => w.role === "inventory");
  const schedule = tabs.find(w => w.role === "schedule");
  const transactions = tabs.find(w => w.role === "transactions");
  const has = (w: typeof catalog, field: string) => !!w?.sheetColumns.some(c => c.canonicalField === field);
  const supported: AgentCapability[] = [];
  if (catalog && (has(catalog, "item_name") || has(catalog, "item_id"))) {
    supported.push("get_product_information");
    if (has(catalog, "unit_price")) supported.push("get_rental_price");
  }
  if ((catalog || schedule) && (has(catalog || schedule, "item_name") || has(catalog || schedule, "item_id")))
    supported.push("check_availability");
  if (inventory && has(inventory, "stock_qty")) supported.push("check_inventory");
  if (transactions) {
    supported.push("create_booking");
    if (has(transactions, "transaction_id")) supported.push("get_booking_status");
  }
  return supported;
}

export async function readAgentSetup(owner: Owner) {
  const { schema } = await activeSchema(owner);
  const supported = supportedCapabilities(schema);
  const version = await db().agentVersion.findFirst({ where: {
    workspaceId: owner.workspaceId, schemaVersionId: schema.id, status: "compiled" },
    orderBy: { id: "desc" }, include: { agent: { select: { nama: true } },
      agentTools: { select: { toolName: true, description: true, enabled: true } } } });
  const rules = version?.bookingRules as { enabledCapabilities?: string[] } | null;
  return { schemaVersion: schema.versionNo, supported, configured: !!version,
    config: version ? { name: version.agent.nama, tone: version.tone, greeting: version.greeting,
      instructions: version.instructions, capabilities: rules?.enabledCapabilities ?? [],
      tools: version.agentTools.filter(t => t.enabled).map(t => ({ name: t.toolName, description: t.description })) } : null };
}

function validateInput(input: unknown, supported: AgentCapability[]): SetupInput {
  const value = input as Partial<SetupInput> | null;
  if (!value || typeof value.name !== "string" || value.name.trim().length < 2 || value.name.length > 150 ||
    typeof value.greeting !== "string" || value.greeting.length > 1000 ||
    typeof value.instructions !== "string" || value.instructions.length > 6000 ||
    !["friendly", "professional", "casual", "concise"].includes(value.tone ?? "") ||
    !Array.isArray(value.capabilities) || !value.capabilities.length ||
    !value.capabilities.every(c => supported.includes(c))) throw new SheetError("agent_invalid", 400);
  return { name: value.name.trim(), tone: value.tone!, greeting: value.greeting.trim(),
    instructions: value.instructions.trim(), capabilities: [...new Set(value.capabilities)] };
}

export async function compileAgent(owner: Owner, input: unknown) {
  const { schema, relations } = await activeSchema(owner);
  const supported = supportedCapabilities(schema);
  const value = validateInput(input, supported);
  const workspace = await db().workspace.findUniqueOrThrow({ where: { id: owner.workspaceId } });
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) throw new SheetError("ai_config", 503);
  const worksheets = schema.worksheets.map(w => ({
    sheet_name: w.title, sheet_id: Number(w.sheetGid), header_row_index: w.headerRowIndex,
    role: w.role, confidence: Number(w.confidence), needs_review: w.needsReview,
    primary_key_column: w.sheetColumns.find(c => c.isPrimaryKey)?.originalName ?? null,
    key_columns: w.sheetColumns.filter(c => c.canonicalField !== "unmapped").slice(0, 4).map(c => c.originalName),
    warnings: w.warnings ?? [],
    columns: w.sheetColumns.map(c => ({ original_name: c.originalName, column_index: c.columnIndex,
      canonical_field: c.canonicalField, data_type: c.dataType, nullable: c.nullable,
      is_primary_key: c.isPrimaryKey, is_foreign_key: c.isForeignKey,
      is_formula_suspected: c.isFormula, sample_values_redacted: [],
      confidence: Number(c.confidence), needs_review: c.needsReview, notes: c.notes })),
  }));
  const relationships = relations.map(r => ({ from_sheet: r.fromColumn.worksheet.title,
    from_column: r.fromColumn.originalName, to_sheet: r.toColumn.worksheet.title,
    to_column: r.toColumn.originalName, relationship_type: r.cardinality,
    confidence: 1, description: r.description ?? "" }));
  let response: Response;
  try {
    response = await fetch((process.env.AI_SERVICE_URL || "http://127.0.0.1:8001") + "/ai/v1/compile-agent", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(30000),
      headers: { "Content-Type": "application/json", "X-Internal-Service-Key": key },
      body: JSON.stringify({
        business_profile: { business_id: owner.workspaceId.toString(), business_name: workspace.nama,
          business_type: workspace.kategoriKhusus || workspace.kategori, description: workspace.deskripsi ?? "",
          phone: workspace.telepon ?? "", timezone: workspace.timezone, currency: workspace.mataUang },
        bot_identity: { bot_name: value.name, welcome_message: value.greeting || "Halo! Ada yang bisa saya bantu?",
          personality: value.tone, language: "id" },
        business_rules: { custom_instructions: value.instructions },
        customer_requirements: { require_name: true, require_phone: true },
        approved_schema: { schema_version: schema.versionNo, structure_hash: Buffer.from(schema.structureHash).toString("hex"),
          worksheets, relationships }, enabled_capabilities: value.capabilities,
      }),
    });
  } catch { throw new SheetError("ai_unavailable", 503); }
  if (response.status === 401) throw new SheetError("ai_auth", 502);
  if (!response.ok) throw new SheetError("compile_failed", 502);
  const compiled = await response.json() as Compiled;
  if (!/^[a-f0-9]{64}$/.test(compiled.config_hash) || compiled.schema_version !== schema.versionNo ||
    !compiled.compiled_system_prompt || !Array.isArray(compiled.tools) ||
    !compiled.tools.some(t => value.capabilities.includes(t.tool_name as AgentCapability)) ||
    compiled.tools.some(t =>
      !t.input_schema || typeof t.input_schema !== "object" || !t.sheet_binding ||
      typeof t.sheet_binding !== "object" || (t.tool_name !== "escalate_to_human" &&
      !value.capabilities.includes(t.tool_name as AgentCapability)))) throw new SheetError("compile_invalid", 502);
  await db().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${owner.workspaceId} FOR UPDATE`;
    const latest = await tx.schemaVersion.findFirst({ where: { workspaceId: owner.workspaceId,
      spreadsheetId: schema.spreadsheetId }, orderBy: { versionNo: "desc" }, select: { id: true, status: true } });
    if (latest?.id !== schema.id || latest.status !== "approved") throw new SheetError("schema_required", 409);
    const existing = await tx.agent.findFirst({ where: { workspaceId: owner.workspaceId },
      orderBy: { id: "asc" }, select: { id: true } });
    const agent = existing
      ? await tx.agent.update({ where: { id: existing.id }, data: { nama: value.name }, select: { id: true } })
      : await tx.agent.create({ data: { workspaceId: owner.workspaceId, nama: value.name, status: "draft" },
        select: { id: true } });
    const last = await tx.agentVersion.findFirst({ where: { workspaceId: owner.workspaceId, agentId: agent.id },
      orderBy: { versionNo: "desc" }, select: { versionNo: true } });
    const version = await tx.agentVersion.create({ data: {
      workspaceId: owner.workspaceId, agentId: agent.id, schemaVersionId: schema.id,
      versionNo: (last?.versionNo ?? 0) + 1, greeting: value.greeting, tone: value.tone,
      instructions: value.instructions, bookingRules: { enabledCapabilities: value.capabilities },
      customerRequirements: { requireName: true, requirePhone: true },
      fallbackMessage: "Maaf, saya belum dapat memastikan jawabannya. Silakan hubungi pemilik usaha.",
      compiledPrompt: compiled.compiled_system_prompt, configHash: Buffer.from(compiled.config_hash, "hex"),
      provider: "ai-service", model: null, requireConfirmation: true, status: "compiled",
    } });
    for (const tool of compiled.tools) await tx.agentTool.create({ data: {
      workspaceId: owner.workspaceId, agentVersionId: version.id, toolName: tool.tool_name,
      enabled: tool.enabled, requiresConfirmation: tool.requires_confirmation,
      inputSchema: tool.input_schema as Prisma.InputJsonValue,
      sheetBinding: tool.sheet_binding as Prisma.InputJsonValue, description: tool.description,
    } });
  });
  return readAgentSetup(owner);
}

export async function testAgent(owner: Owner, input: unknown, options?: {
  conversationId: string;
  history: { role: "user" | "assistant"; content: string }[];
}) {
  const value = input as { message?: string } | null;
  if (!value || typeof value.message !== "string" || !value.message.trim() || value.message.length > 1000)
    throw new SheetError("agent_invalid", 400);
  const { file, schema } = await activeSchema(owner);
  const workspace = await db().workspace.findUniqueOrThrow({ where: { id: owner.workspaceId },
    select: { timezone: true } });
  const [zone, offset] = ZONES[workspace.timezone] ?? ["Asia/Jakarta", "+07:00"];
  const localTime = new Date().toLocaleString("sv-SE", { timeZone: zone, hourCycle: "h23" })
    .replace(" ", "T") + offset;
  const version = await db().agentVersion.findFirst({ where: { workspaceId: owner.workspaceId,
    schemaVersionId: schema.id, status: "compiled" }, orderBy: { id: "desc" },
    include: { agentTools: true } });
  if (!version?.compiledPrompt) throw new SheetError("agent_required", 409);
  const readTools = version.agentTools.filter(t => t.enabled &&
    (READ_CAPABILITIES as readonly string[]).includes(t.toolName)).map(t => ({
    tool_name: t.toolName, action_type: "read", description: t.description,
    input_schema: t.inputSchema, sheet_binding: t.sheetBinding, requires_confirmation: false, enabled: true,
  }));
  if (!readTools.length) throw new SheetError("agent_required", 409);
  const { token } = await sheetsAccess(owner);
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) throw new SheetError("ai_config", 503);
  let response: Response;
  try {
    response = await fetch((process.env.AI_SERVICE_URL || "http://127.0.0.1:8001") + "/ai/v1/chat/turn", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000),
      headers: { "Content-Type": "application/json", "X-Internal-Service-Key": key,
        "X-Google-Access-Token": token },
      body: JSON.stringify({ business_id: owner.workspaceId.toString(),
        conversation_id: options?.conversationId ?? crypto.randomUUID(),
        user_message: value.message.trim(), history: options?.history ?? [],
        sheets_context: { spreadsheet_id: file.spreadsheetId, dry_run: true },
        agent: { agent_id: version.agentId.toString(), agent_version: version.versionNo,
          compiled_system_prompt: version.compiledPrompt +
            "\n\nMode ini hanya mengizinkan pembacaan Google Sheet. Jangan mengaku telah membuat, mengubah, atau membatalkan booking. Bila pelanggan ingin booking, jelaskan bahwa pencatatan otomatis belum aktif." +
            "\n\nFormat jawaban untuk chat: gunakan teks polos tanpa Markdown atau HTML. Pisahkan pengantar, daftar, dan penutup dengan baris kosong. Setiap pilihan layanan dan harganya harus berada pada baris tersendiri. Tampilkan URL lengkap untuk tautan, bukan format [teks](URL).",
          tools: readTools,
          timezone: zone, current_local_datetime_iso: localTime,
          require_explicit_confirmation: true } }),
    });
  } catch { throw new SheetError("ai_unavailable", 503); }
  if (response.status === 401) throw new SheetError("ai_auth", 502);
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as {
      detail?: { code?: string; upstream_status?: number } | unknown[];
    } | null;
    const detail = failure?.detail;
    if (response.status === 422) throw new SheetError("test_payload", 502);
    if (response.status >= 500 && detail && !Array.isArray(detail)) {
      if (detail.code === "LLM_UPSTREAM_ERROR") {
        if (detail.upstream_status === 429) throw new SheetError("gemini_quota", 502);
        if (detail.upstream_status === 400) throw new SheetError("gemini_request", 502);
        throw new SheetError("gemini_upstream", 502);
      }
      if (detail.code === "LLM_INVALID_TOOL_ARGUMENTS") throw new SheetError("gemini_tool_arguments", 502);
    }
    if (response.status === 500) throw new SheetError("ai_internal", 502);
    throw new SheetError("test_failed", 502);
  }
  const result = await response.json() as { reply_text?: string; executed_actions?: { tool_name: string;
    success: boolean; error_code?: string; error_message?: string }[] };
  if (!result.reply_text) throw new SheetError("test_failed", 502);
  return { reply: formatAgentReply(result.reply_text), actions: (result.executed_actions ?? []).map(a => ({
    tool: a.tool_name, success: a.success, error: a.error_message || a.error_code || null })) };
}

export type TelegramTurnResult = {
  action: "reply" | "tool_call" | "escalate_human";
  reply: string;
  toolCall: {
    toolName: string;
    arguments: Record<string, unknown>;
  } | null;
  agentVersionId: bigint;
};

export async function runTelegramAgentTurn(
  owner: Owner,
  params: {
    message: string;
    conversationId: string;
    history: { role: "user" | "assistant"; content: string }[];
    callerRole: "customer" | "owner";
  },
): Promise<TelegramTurnResult> {
  const { file, schema, relations } = await activeSchema(owner);
  const workspace = await db().workspace.findUniqueOrThrow({
    where: { id: owner.workspaceId },
    select: { timezone: true },
  });
  const [zone, offset] = ZONES[workspace.timezone] ?? ["Asia/Jakarta", "+07:00"];
  const localTime = new Date().toLocaleString("sv-SE", { timeZone: zone, hourCycle: "h23" })
    .replace(" ", "T") + offset;
  const version = await db().agentVersion.findFirst({
    where: { workspaceId: owner.workspaceId, schemaVersionId: schema.id, status: "compiled" },
    orderBy: { id: "desc" },
    include: { agentTools: true },
  });
  if (!version?.compiledPrompt) throw new SheetError("agent_required", 409);

  const activeTools = version.agentTools
    .filter(t => t.enabled && (
      (ALL_CAPABILITIES as readonly string[]).includes(t.toolName) || t.toolName === "escalate_to_human"
    ))
    .map(t => ({
      tool_name: t.toolName,
      action_type: (WRITE_CAPABILITIES as readonly string[]).includes(t.toolName) ? "write" : "read",
      description: t.description,
      input_schema: t.inputSchema,
      sheet_binding: t.sheetBinding,
      requires_confirmation: t.requiresConfirmation,
      enabled: true,
    }));

  const bookingEnabled = activeTools.some(t => t.tool_name === "create_booking");
  const { token } = await sheetsAccess(owner);
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) throw new SheetError("ai_config", 503);

  const schemaOverview = params.callerRole === "owner" ? {
    spreadsheet_title: file.title,
    schema_version: schema.versionNo,
    worksheets: schema.worksheets.map(w => ({
      sheet_name: w.title,
      role: w.role,
      header_row_index: w.headerRowIndex,
      primary_key_column: w.sheetColumns.find(c => c.isPrimaryKey)?.originalName ?? null,
      columns: w.sheetColumns.map(c => ({
        original_name: c.originalName,
        canonical_field: c.canonicalField,
        data_type: c.dataType,
        is_primary_key: c.isPrimaryKey,
        is_foreign_key: c.isForeignKey,
        is_formula_suspected: c.isFormula,
      })),
    })),
    relationships: relations.map(r => ({
      from_sheet: r.fromColumn.worksheet.title,
      from_column: r.fromColumn.originalName,
      to_sheet: r.toColumn.worksheet.title,
      to_column: r.toColumn.originalName,
      relationship_type: r.cardinality,
      description: r.description ?? "",
    })),
  } : undefined;

  const extraPrompt = params.callerRole === "owner"
    ? "\n\nOwner boleh meminta penambahan, perubahan, atau penghapusan data pada semua tab yang disetujui. Gunakan manage_worksheet_record untuk menyusun perubahan satu baris. Saat menambah, jangan membuat ID sendiri; server akan membuat ID otomatis dan menempatkan data tepat di bawah header. Untuk mengubah atau menghapus, tentukan kolom dan nilai identitas baris yang unik; jika belum jelas, tanyakan dulu. Jangan mengklaim data sudah berubah saat tool baru menyiapkan pratinjau. Server akan meminta konfirmasi owner sebelum menulis. Format jawaban Telegram sebagai teks polos yang rapi."
    : bookingEnabled
      ? "\n\nJika pelanggan ingin melakukan booking/pemesanan, kumpulkan secara bertahap 5 data wajib: layanan/unit, tanggal & jam mulai, durasi atau jumlah, nama lengkap, dan nomor HP/WhatsApp aktif. Setelah lengkap, tampilkan ringkasan untuk konfirmasi pelanggan, lalu panggil tool create_booking agar server memvalidasi harga, ketersediaan, dan mengirim persetujuan ke pemilik usaha. Jangan pernah mengklaim booking berhasil sebelum server memprosesnya." +
        "\n\nFormat jawaban untuk chat Telegram: gunakan teks polos tanpa Markdown atau HTML. Pisahkan pengantar, daftar, dan penutup dengan baris kosong."
      : "\n\nSaat ini fitur pencatatan booking belum diaktifkan di konfigurasi agen. Jawab pertanyaan layanan, harga, dan ketersediaan dengan teks polos tanpa Markdown.";

  let response: Response;
  try {
    response = await fetch((process.env.AI_SERVICE_URL || "http://127.0.0.1:8001") + "/ai/v1/chat/turn", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Service-Key": key,
        "X-Google-Access-Token": token,
      },
      body: JSON.stringify({
        business_id: owner.workspaceId.toString(),
        conversation_id: params.conversationId,
        caller_role: params.callerRole,
        user_message: params.message.trim(),
        history: params.history,
        sheets_context: {
          spreadsheet_id: file.spreadsheetId,
          dry_run: false,
          defer_write_tools: true,
        },
        agent: {
          agent_id: version.agentId.toString(),
          agent_version: version.versionNo,
          compiled_system_prompt: version.compiledPrompt + extraPrompt,
          tools: activeTools,
          timezone: zone,
          current_local_datetime_iso: localTime,
          require_explicit_confirmation: true,
          ...(schemaOverview ? { schema_overview: schemaOverview } : {}),
        },
      }),
    });
  } catch { throw new SheetError("ai_unavailable", 503); }

  if (response.status === 401) throw new SheetError("ai_auth", 502);
  if (!response.ok) throw new SheetError("test_failed", 502);

  const result = await response.json() as {
    action?: "reply" | "tool_call" | "escalate_human";
    reply_text?: string | null;
    tool_call?: { tool_name: string; arguments: Record<string, unknown> } | null;
  };

  return {
    action: result.action ?? "reply",
    reply: formatAgentReply(result.reply_text ?? ""),
    toolCall: result.tool_call
      ? { toolName: result.tool_call.tool_name, arguments: result.tool_call.arguments ?? {} }
      : null,
    agentVersionId: version.id,
  };
}
