import { currentOwner, origin } from "@/lib/server/session";
import { db } from "@/lib/server/db";
import { readTelegramToken, telegramMethod, webhookSecret } from "@/lib/server/telegram-connection";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const owner = await currentOwner();
  if (!owner?.workspace || request.headers.get("origin") !== origin)
    return reply({ error: "session" }, 401);
  if (!origin.startsWith("https://")) return reply({ error: "https_required" }, 409);
  const workspaceId = owner.workspace.id;
  const connection = await db().telegramConnection.findUnique({ where: { workspaceId } });
  if (!connection) return reply({ error: "bot_missing" }, 409);
  const version = await db().agentVersion.findFirst({ where: {
    workspaceId, status: "compiled", agentTools: { some: { enabled: true } },
  }, orderBy: { id: "desc" } });
  if (!version) return reply({ error: "agent_required" }, 409);
  const url = `${origin}/api/telegram/webhook/${connection.telegramBotId}`;
  try {
    const token = await readTelegramToken(connection.tokenRef, workspaceId);
    const secret = await webhookSecret(workspaceId, connection.telegramBotId);
    if (!await telegramMethod(token, "setMyCommands", { commands: [
      { command: "start", description: "Mulai percakapan" },
      { command: "layanan", description: "Lihat layanan" },
      { command: "harga", description: "Tanya harga" },
      { command: "tersedia", description: "Cek ketersediaan" },
      { command: "admin", description: "Mode owner (chat pribadi)" },
      { command: "pending", description: "Booking menunggu konfirmasi (owner)" },
      { command: "keluaradmin", description: "Cabut akses owner" },
    ] })) return reply({ error: "telegram_unavailable" }, 502);
    if (!await telegramMethod(token, "setWebhook", {
      url, secret_token: secret, allowed_updates: ["message", "callback_query"],
    })) return reply({ error: "webhook_failed" }, 502);
    await db().telegramConnection.update({ where: { id: connection.id },
      data: { webhookUrl: url, webhookSetAt: new Date() } });
    return reply({ webhookUrl: url });
  } catch { return reply({ error: "webhook_failed" }, 502); }
}

export async function DELETE(request: Request) {
  const owner = await currentOwner();
  if (!owner?.workspace || request.headers.get("origin") !== origin)
    return reply({ error: "session" }, 401);
  const connection = await db().telegramConnection.findUnique({ where: { workspaceId: owner.workspace.id } });
  if (!connection) return reply({ error: "bot_missing" }, 409);
  try {
    const token = await readTelegramToken(connection.tokenRef, owner.workspace.id);
    if (!await telegramMethod(token, "deleteWebhook", {})) return reply({ error: "webhook_remove_failed" }, 502);
    await db().telegramConnection.update({ where: { id: connection.id },
      data: { webhookUrl: null, webhookSetAt: null } });
    return reply({ webhookUrl: null });
  } catch { return reply({ error: "webhook_remove_failed" }, 502); }
}
