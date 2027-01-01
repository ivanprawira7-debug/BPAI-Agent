import { currentOwner, origin } from "@/lib/server/session";
import { db } from "@/lib/server/db";
import { readTelegramToken, removeTelegramToken, storeTelegramToken, telegramMethod, validTelegramToken, verifyTelegramToken } from "@/lib/server/telegram-connection";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function ownerId(request: Request, mutation: boolean) {
  const owner = await currentOwner();
  if (!owner?.workspace) return null;
  if (mutation && request.headers.get("origin") !== origin) return null;
  return owner.workspace.id;
}

export async function GET(request: Request) {
  const workspaceId = await ownerId(request, false);
  if (!workspaceId) return reply({ error: "session" }, 401);
  const connection = await db().telegramConnection.findUnique({ where: { workspaceId } });
  return reply({ bot: connection ? { username: connection.username,
    displayName: connection.displayName, id: connection.telegramBotId.toString(),
    connected: true, webhookUrl: connection.webhookUrl } : null });
}

export async function POST(request: Request) {
  const workspaceId = await ownerId(request, true);
  if (!workspaceId) return reply({ error: "session" }, 401);
  const body = await request.json().catch(() => null) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!validTelegramToken(token)) return reply({ error: "token_format" }, 400);
  let bot: Awaited<ReturnType<typeof verifyTelegramToken>>;
  try { bot = await verifyTelegramToken(token); }
  catch { return reply({ error: "telegram_unavailable" }, 502); }
  if (!bot) return reply({ error: "token_invalid" }, 400);
  const existing = await db().telegramConnection.findUnique({ where: { workspaceId } });
  const taken = await db().telegramConnection.findUnique({ where: { telegramBotId: bot.id } });
  if (taken && taken.workspaceId !== workspaceId) return reply({ error: "bot_in_use" }, 409);
  if (existing?.webhookUrl) {
    try {
      const oldToken = await readTelegramToken(existing.tokenRef, workspaceId);
      if (!await telegramMethod(oldToken, "deleteWebhook", {})) return reply({ error: "webhook_remove_failed" }, 502);
    } catch { return reply({ error: "webhook_remove_failed" }, 502); }
  }
  const ref = await storeTelegramToken(token, workspaceId);
  try {
    await db().telegramConnection.upsert({ where: { workspaceId },
      create: { workspaceId, telegramBotId: bot.id, username: bot.username,
        displayName: bot.displayName, tokenRef: ref },
      update: { telegramBotId: bot.id, username: bot.username,
        displayName: bot.displayName, tokenRef: ref, webhookUrl: null, webhookSetAt: null },
    });
  } catch {
    await removeTelegramToken(ref);
    return reply({ error: "save_failed" }, 503);
  }
  if (existing?.tokenRef) await removeTelegramToken(existing.tokenRef);
  return reply({ bot: { id: bot.id.toString(), username: bot.username,
    displayName: bot.displayName, connected: true } });
}

export async function DELETE(request: Request) {
  const workspaceId = await ownerId(request, true);
  if (!workspaceId) return reply({ error: "session" }, 401);
  const existing = await db().telegramConnection.findUnique({ where: { workspaceId } });
  if (existing) {
    if (existing.webhookUrl) {
      try {
        const token = await readTelegramToken(existing.tokenRef, workspaceId);
        if (!await telegramMethod(token, "deleteWebhook", {})) return reply({ error: "webhook_remove_failed" }, 502);
      } catch { return reply({ error: "webhook_remove_failed" }, 502); }
    }
    await db().telegramConnection.delete({ where: { workspaceId } });
    await removeTelegramToken(existing.tokenRef);
  }
  return reply({ bot: null });
}
