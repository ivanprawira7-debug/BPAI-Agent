import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { db } from "./db";
import { vaultKey } from "./google-vault";

export const ADMIN_CODE_PROMPT_MARKER = "Kirim kode pairing 1x pakai dari dashboard";

async function encryptTelegramText(
  content: string,
  workspaceId: bigint,
  connectionId: bigint,
  telegramChatId: bigint,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await vaultKey(), iv);
  cipher.setAAD(Buffer.from(`telegram-chat:${workspaceId}:${connectionId}:${telegramChatId}`));
  const ciphertext = Buffer.concat([cipher.update(content, "utf8"), cipher.final()]);
  return Uint8Array.from(Buffer.concat([iv, cipher.getAuthTag(), ciphertext]));
}

async function decryptTelegramText(
  data: Uint8Array,
  workspaceId: bigint,
  connectionId: bigint,
  telegramChatId: bigint,
) {
  const bytes = Buffer.from(data);
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(`telegram-chat:${workspaceId}:${connectionId}:${telegramChatId}`));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

export async function readTelegramHistory(
  workspaceId: bigint,
  connectionId: bigint,
  telegramChatId: bigint,
  take = 16,
): Promise<{ role: "user" | "assistant"; content: string }[]> {
  const rows = await db().telegramChatMessage.findMany({
    where: { connectionId, workspaceId, telegramChatId, role: { in: ["user", "assistant"] } },
    orderBy: { id: "desc" },
    take,
  });
  const history: { role: "user" | "assistant"; content: string }[] = [];
  for (const row of rows.reverse()) {
    try {
      const content = await decryptTelegramText(
        row.contentEncrypted,
        workspaceId,
        connectionId,
        telegramChatId,
      );
      history.push({ role: row.role as "user" | "assistant", content });
    } catch (err) {
      console.error("[telegram-chat] gagal dekripsi pesan id=", row.id.toString(), err);
    }
  }
  return history;
}

export async function saveTelegramExchange(params: {
  workspaceId: bigint;
  connectionId: bigint;
  telegramChatId: bigint;
  userText: string;
  assistantText: string;
}) {
  const now = new Date();
  const [userEnc, botEnc] = await Promise.all([
    encryptTelegramText(params.userText, params.workspaceId, params.connectionId, params.telegramChatId),
    encryptTelegramText(params.assistantText, params.workspaceId, params.connectionId, params.telegramChatId),
  ]);

  await db().$transaction(async tx => {
    await tx.telegramChatMessage.create({
      data: {
        connectionId: params.connectionId,
        workspaceId: params.workspaceId,
        telegramChatId: params.telegramChatId,
        role: "user",
        contentEncrypted: userEnc,
        createdAt: now,
      },
    });
    await tx.telegramChatMessage.create({
      data: {
        connectionId: params.connectionId,
        workspaceId: params.workspaceId,
        telegramChatId: params.telegramChatId,
        role: "assistant",
        contentEncrypted: botEnc,
        createdAt: new Date(now.getTime() + 1),
      },
    });
  });
}

export function isAwaitingAdminCode(history: { role: "user" | "assistant"; content: string }[]): boolean {
  const lastAssistant = [...history].reverse().find(m => m.role === "assistant");
  return !!lastAssistant && lastAssistant.content.includes(ADMIN_CODE_PROMPT_MARKER);
}
