import { db } from "@/lib/server/db";
import { testAgent } from "@/lib/server/agent-setup";
import { readTelegramToken, telegramMethod, validWebhookSecret } from "@/lib/server/telegram-connection";

type TelegramUpdate = { update_id?: number; message?: {
  text?: string; chat?: { id?: number; type?: string }; from?: { id?: number };
} };

function reply(status = 200) { return new Response(null, { status }); }

export async function POST(request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  if (!/^\d{1,20}$/.test(botId)) return reply(404);
  const connection = await db().telegramConnection.findUnique({
    where: { telegramBotId: BigInt(botId) },
  });
  if (!connection?.webhookUrl) return reply(404);
  if (!await validWebhookSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token"),
    connection.workspaceId, connection.telegramBotId)) return reply(403);
  if (Number(request.headers.get("content-length") || 0) > 16384) return reply(413);
  const update = await request.json().catch(() => null) as TelegramUpdate | null;
  if (!update || !Number.isSafeInteger(update.update_id) || update.update_id! < 0) return reply(400);
  const message = update.message;
  if (!message || message.chat?.type !== "private" || !Number.isSafeInteger(message.chat.id) ||
    typeof message.text !== "string" || !message.text.trim()) return reply();
  const chatId = message.chat.id!;
  const updateId = BigInt(update.update_id!);
  let record;
  try {
    record = await db().telegramConnectionUpdate.create({
      data: { connectionId: connection.id, updateId, status: "processing" },
    });
  } catch {
    const previous = await db().telegramConnectionUpdate.findUnique({
      where: { connectionId_updateId: { connectionId: connection.id, updateId } },
    });
    if (!previous) return reply(503);
    if (previous.status === "done") return reply();
    if (previous.status === "processing" &&
      Date.now() - previous.updatedAt.getTime() < 120000) return reply(503);
    const claimed = await db().telegramConnectionUpdate.updateMany({
      where: { id: previous.id, status: previous.status, updatedAt: previous.updatedAt },
      data: { status: "processing" },
    });
    if (!claimed.count) return reply(503);
    record = previous;
  }

  try {
    const text = message.text.trim().slice(0, 1000);
    let answer: string;
    if (/^\/start(?:\s|$)/i.test(text)) {
      answer = "Halo! Tanyakan layanan, harga, atau ketersediaan yang ingin Anda ketahui.";
    } else if (/^\/help(?:\s|$)/i.test(text)) {
      answer = "Ketik /layanan, /harga, atau /tersedia. Anda juga bisa bertanya dengan kalimat biasa.";
    } else if (/^\/?booking\b/i.test(text) || /\b(mau|ingin)\s+(booking|memesan|pesan|sewa|rental)\b/i.test(text)) {
      answer = "Saya bisa membantu cek layanan, harga, dan ketersediaan. Pencatatan booking otomatis belum aktif; silakan hubungi pemilik usaha untuk memesan.";
    } else {
      const prompt = /^\/layanan$/i.test(text) ? "Sebutkan daftar layanan atau unit yang tersedia."
        : /^\/harga$/i.test(text) ? "Sebutkan daftar layanan dan harganya."
          : /^\/tersedia$/i.test(text) ? "Tanyakan unit dan waktu yang ingin diperiksa ketersediaannya."
            : text;
      const account = await db().googleConnection.findFirst({ where: {
        workspaceId: connection.workspaceId, status: "active",
      }, orderBy: { id: "desc" } });
      if (!account) throw new Error("Sheets connection missing");
      const result = await testAgent({ workspaceId: connection.workspaceId,
        connectedById: account.connectedById, googleSubject: account.googleSubject,
        email: account.email }, { message: prompt });
      answer = result.reply;
    }
    const token = await readTelegramToken(connection.tokenRef, connection.workspaceId);
    if (!await telegramMethod(token, "sendMessage", { chat_id: chatId,
      text: answer.slice(0, 4000) })) throw new Error("Telegram send failed");
    await db().telegramConnectionUpdate.update({ where: { id: record.id },
      data: { status: "done" } });
    return reply();
  } catch {
    await db().telegramConnectionUpdate.update({ where: { id: record.id },
      data: { status: "failed" } }).catch(() => null);
    return reply(503);
  }
}
