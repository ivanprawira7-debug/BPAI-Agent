import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { db } from "./db";
import { vaultKey } from "./google-vault";
import { testAgent } from "./agent-setup";
import { SheetError } from "./sheets-data";
import { connectionFor, type Owner } from "./sheets-account";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; timestamp: string };

async function encryptMessage(content: string, workspaceId: bigint, conversationId: bigint) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await vaultKey(), iv);
  cipher.setAAD(Buffer.from(`simulator:${workspaceId}:${conversationId}`));
  const ciphertext = Buffer.concat([cipher.update(content, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

async function decryptMessage(data: Uint8Array, workspaceId: bigint, conversationId: bigint) {
  const bytes = Buffer.from(data);
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(`simulator:${workspaceId}:${conversationId}`));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

async function currentConversation(owner: Owner) {
  return db().conversation.findFirst({ where: { workspaceId: owner.workspaceId,
    ownerUserId: owner.connectedById, channel: "simulator", status: "open", botId: null },
    orderBy: { id: "desc" } });
}

async function readMessages(owner: Owner, conversationId: bigint, take = 50): Promise<ChatMessage[]> {
  const rows = await db().message.findMany({ where: { workspaceId: owner.workspaceId,
    conversationId, role: { in: ["user", "assistant"] }, contentEncrypted: { not: null } },
    orderBy: { seqNo: "desc" }, take });
  const messages: ChatMessage[] = [];
  for (const row of rows.reverse()) {
    messages.push({ id: row.id.toString(), role: row.role as "user" | "assistant",
      content: await decryptMessage(row.contentEncrypted!, owner.workspaceId, conversationId),
      timestamp: row.createdAt.toISOString() });
  }
  return messages;
}

export async function readSimulatorHistory(owner: Owner, archiveId?: string) {
  const conversation = await currentConversation(owner);
  const archives = await db().conversation.findMany({ where: { workspaceId: owner.workspaceId,
    ownerUserId: owner.connectedById, channel: "simulator", status: "closed" },
    orderBy: { lastMessageAt: "desc" }, take: 10,
    select: { id: true, lastMessageAt: true } });
  const selected = archiveId && /^\d{1,19}$/.test(archiveId)
    ? await db().conversation.findFirst({ where: { id: BigInt(archiveId),
      workspaceId: owner.workspaceId, ownerUserId: owner.connectedById,
      channel: "simulator", status: "closed" } }) : null;
  if (archiveId && !selected) throw new SheetError("history_missing", 404);
  return { messages: selected ? await readMessages(owner, selected.id)
    : conversation ? await readMessages(owner, conversation.id) : [],
    archives: archives.map(item => ({ id: item.id.toString(),
      lastMessageAt: item.lastMessageAt?.toISOString() ?? "" })) };
}

export async function sendSimulatorMessage(owner: Owner, input: unknown) {
  const message = (input as { message?: unknown } | null)?.message;
  if (typeof message !== "string" || !message.trim() || message.length > 1000)
    throw new SheetError("agent_invalid", 400);
  const file = (await connectionFor(owner))?.spreadsheets[0];
  const schema = file ? await db().schemaVersion.findFirst({ where: {
    workspaceId: owner.workspaceId, spreadsheetId: file.id,
  }, orderBy: { versionNo: "desc" }, select: { id: true, status: true } }) : null;
  const version = schema?.status === "approved" ? await db().agentVersion.findFirst({ where: {
    workspaceId: owner.workspaceId, schemaVersionId: schema.id, status: "compiled",
  }, orderBy: { id: "desc" }, select: { id: true } }) : null;
  if (!version) throw new SheetError("agent_required", 409);
  let conversation = await currentConversation(owner);
  if (!conversation || conversation.agentVersionId !== version.id) {
    conversation = await db().conversation.create({ data: {
      workspaceId: owner.workspaceId, agentVersionId: version.id,
      ownerUserId: owner.connectedById, channel: "simulator", status: "open",
      lastMessageAt: new Date(),
    } });
  }
  const history = (await readMessages(owner, conversation.id, 30)).map(({ role, content }) => ({ role, content }));
  const result = await testAgent(owner, { message }, {
    conversationId: conversation.id.toString(), history,
  });
  const now = new Date();
  const userContent = await encryptMessage(message.trim(), owner.workspaceId, conversation.id);
  const assistantContent = await encryptMessage(result.reply, owner.workspaceId, conversation.id);
  const created = await db().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${conversation.id} FOR UPDATE`;
    const last = await tx.message.findFirst({ where: { workspaceId: owner.workspaceId,
      conversationId: conversation.id }, orderBy: { seqNo: "desc" }, select: { seqNo: true } });
    const seq = last?.seqNo ?? BigInt(0);
    const user = await tx.message.create({ data: { workspaceId: owner.workspaceId,
      conversationId: conversation.id, seqNo: seq + BigInt(1), role: "user",
      contentEncrypted: userContent, deliveryStatus: "local", createdAt: now } });
    const assistant = await tx.message.create({ data: { workspaceId: owner.workspaceId,
      conversationId: conversation.id, seqNo: seq + BigInt(2), role: "assistant",
      contentEncrypted: assistantContent, deliveryStatus: "local", createdAt: now } });
    await tx.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: now } });
    return { user, assistant };
  });
  return { reply: result.reply, actions: result.actions,
    messages: [
      { id: created.user.id.toString(), role: "user" as const, content: message.trim(), timestamp: now.toISOString() },
      { id: created.assistant.id.toString(), role: "assistant" as const, content: result.reply, timestamp: now.toISOString() },
    ] };
}

export async function resetSimulatorHistory(owner: Owner) {
  const where = { workspaceId: owner.workspaceId, ownerUserId: owner.connectedById,
    channel: "simulator" as const };
  await db().$transaction(async tx => {
    const conversations = await tx.conversation.findMany({ where, select: { id: true } });
    if (!conversations.length) return;
    const ids = conversations.map(conversation => conversation.id);
    await tx.message.deleteMany({ where: { workspaceId: owner.workspaceId,
      conversationId: { in: ids } } });
    await tx.conversation.deleteMany({ where: { ...where, id: { in: ids } } });
  });
  return { messages: [], archives: [] };
}
