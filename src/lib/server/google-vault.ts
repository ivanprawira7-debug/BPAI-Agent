import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

// refresh_token_ref menunjuk ke berkas privat, bukan isi token Google.
const root = join(process.cwd(), ".bpai-private");
const keyFile = join(root, "sheets.key");

export async function vaultKey() {
  const configured = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim();
  if (configured) {
    const key = Buffer.from(configured, "base64");
    if (key.length !== 32) throw new Error("Invalid vault key");
    return key;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Missing vault key");
  await mkdir(root, { recursive: true, mode: 0o700 });
  try {
    await writeFile(keyFile, randomBytes(32), { mode: 0o600, flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const key = await readFile(keyFile);
  if (key.length !== 32) throw new Error("Invalid local vault");
  return key;
}

function tokenPath(ref: string) {
  if (!/^sheets-[a-f0-9]{48}$/.test(ref)) throw new Error("Invalid token reference");
  return join(root, ref);
}

export async function storeRefreshToken(value: string, binding: string) {
  const key = await vaultKey();
  const ref = "sheets-" + randomBytes(24).toString("hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(binding));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  await mkdir(root, { recursive: true, mode: 0o700 });
  await writeFile(tokenPath(ref), Buffer.concat([iv, cipher.getAuthTag(), ciphertext]), {
    flag: "wx", mode: 0o600,
  });
  return ref;
}

export async function readRefreshToken(ref: string, binding: string) {
  const data = await readFile(tokenPath(ref));
  const decipher = createDecipheriv("aes-256-gcm", await vaultKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(binding));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

export async function removeRefreshToken(ref: string) {
  if (!ref) return;
  try {
    await unlink(tokenPath(ref));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("Pembersihan kredensial Sheets perlu diperiksa.");
    }
  }
}
