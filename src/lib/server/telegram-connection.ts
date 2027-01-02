import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { vaultKey } from "./google-vault";

const root = join(process.cwd(), ".bpai-private");
const tokenPattern = /^\d{5,20}:[A-Za-z0-9_-]{25,}$/;

function tokenPath(ref: string) {
  if (!/^telegram-[a-f0-9]{48}$/.test(ref)) throw new Error("Invalid token reference");
  return join(root, ref);
}

export function validTelegramToken(token: string) {
  return tokenPattern.test(token);
}

export async function storeTelegramToken(token: string, workspaceId: bigint) {
  const ref = `telegram-${randomBytes(24).toString("hex")}`;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await vaultKey(), iv);
  cipher.setAAD(Buffer.from(`telegram:${workspaceId}`));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  await mkdir(root, { recursive: true, mode: 0o700 });
  await writeFile(tokenPath(ref), Buffer.concat([iv, cipher.getAuthTag(), encrypted]), {
    flag: "wx", mode: 0o600,
  });
  return ref;
}

export async function readTelegramToken(ref: string, workspaceId: bigint) {
  const data = await readFile(tokenPath(ref));
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(`telegram:${workspaceId}`));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

export async function removeTelegramToken(ref: string) {
  try { await unlink(tokenPath(ref)); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      console.warn("Token Telegram lama perlu dibersihkan.");
  }
}

type TelegramMe = { ok: boolean; result?: { id: number; is_bot: boolean; username?: string; first_name?: string } };

export async function verifyTelegramToken(token: string) {
  // Token hanya pernah dikirim ke host resmi Telegram, bukan ke browser atau log.
  const response = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const data = await response.json() as TelegramMe;
  if (!data.ok || !data.result?.is_bot || !data.result.username ||
    !Number.isSafeInteger(data.result.id)) return null;
  return { id: BigInt(data.result.id), username: data.result.username,
    displayName: (data.result.first_name || data.result.username).slice(0, 64) };
}

export async function webhookSecret(workspaceId: bigint, botId: bigint) {
  return createHmac("sha256", await vaultKey())
    .update(`telegram-webhook:${workspaceId}:${botId}`).digest("hex");
}

export async function validWebhookSecret(value: string | null, workspaceId: bigint, botId: bigint) {
  if (!value || !/^[a-f0-9]{64}$/.test(value)) return false;
  const expected = await webhookSecret(workspaceId, botId);
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export async function telegramCall<T = unknown>(
  token: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; result?: T }> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (!response.ok) return { ok: false };
  const data = await response.json().catch(() => null) as { ok?: boolean; result?: T } | null;
  if (!data?.ok) return { ok: false };
  return { ok: true, result: data.result };
}

export async function telegramMethod(token: string, method: string, payload: Record<string, unknown>) {
  const res = await telegramCall(token, method, payload);
  return res.ok;
}
