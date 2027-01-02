import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { vaultKey } from "./google-vault";

export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000; // 10 menit
export const PAIRING_MAX_ATTEMPTS = 5;

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function normalizePairingCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function generateReadableCode(): { compact: string; display: string } {
  const bytes = randomBytes(8);
  let compact = "";
  for (let i = 0; i < 8; i += 1) {
    compact += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return { compact, display: `${compact.slice(0, 4)}-${compact.slice(4)}` };
}

async function hashPairingCode(workspaceId: bigint, compactCode: string): Promise<Uint8Array<ArrayBuffer>> {
  return Uint8Array.from(
    createHmac("sha256", await vaultKey())
      .update(`telegram-owner-pair:${workspaceId}:${compactCode}`)
      .digest(),
  );
}

export async function getOwnerLinkStatus(workspaceId: bigint) {
  const now = new Date();
  const [owner, activeCode] = await Promise.all([
    db().telegramOwner.findFirst({
      where: { workspaceId, revokedAt: null },
      orderBy: { verifiedAt: "desc" },
    }),
    db().telegramOwnerCode.findFirst({
      where: { workspaceId, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { id: "desc" },
      select: { expiresAt: true, attempts: true, maxAttempts: true },
    }),
  ]);
  return {
    linked: !!owner,
    telegramUserId: owner ? owner.telegramUserId.toString() : null,
    verifiedAt: owner ? owner.verifiedAt.toISOString() : null,
    activeCodeExpiresAt: activeCode ? activeCode.expiresAt.toISOString() : null,
  };
}

export async function issueOwnerPairingCode(
  workspaceId: bigint,
  ownerUserId: bigint,
  botUsername: string,
) {
  const { compact, display } = generateReadableCode();
  const codeHash = await hashPairingCode(workspaceId, compact);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_MS);

  await db().$transaction(async tx => {
    await tx.telegramOwnerCode.updateMany({
      where: { workspaceId, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.telegramOwnerCode.create({
      data: {
        workspaceId,
        ownerUserId,
        codeHash,
        attempts: 0,
        maxAttempts: PAIRING_MAX_ATTEMPTS,
        expiresAt,
      },
    });
  });

  return {
    code: display,
    expiresAt: expiresAt.toISOString(),
    maxAttempts: PAIRING_MAX_ATTEMPTS,
    deepLink: `https://t.me/${botUsername}?start=admin_${compact}`,
  };
}

export type VerifyPairingResult =
  | { ok: true }
  | { ok: false; reason: "missing" | "expired" | "locked" | "invalid"; remainingAttempts?: number };

export async function verifyOwnerPairingCode(
  workspaceId: bigint,
  ownerUserId: bigint,
  telegramUserId: bigint,
  rawCode: string,
): Promise<VerifyPairingResult> {
  const compact = normalizePairingCode(rawCode);
  if (compact.length < 6 || compact.length > 16) {
    return { ok: false, reason: "invalid" };
  }
  const candidateHash = await hashPairingCode(workspaceId, compact);
  const now = new Date();

  return db().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM workspaces WHERE id = ${workspaceId} FOR UPDATE`;
    const active = await tx.telegramOwnerCode.findFirst({
      where: { workspaceId, usedAt: null, revokedAt: null },
      orderBy: { id: "desc" },
    });
    if (!active) return { ok: false, reason: "missing" };
    if (active.expiresAt.getTime() <= now.getTime()) {
      await tx.telegramOwnerCode.update({
        where: { id: active.id },
        data: { revokedAt: now },
      });
      return { ok: false, reason: "expired" };
    }
    if (active.attempts >= active.maxAttempts) {
      await tx.telegramOwnerCode.update({
        where: { id: active.id },
        data: { revokedAt: now },
      });
      return { ok: false, reason: "locked" };
    }

    const storedHash = Buffer.from(active.codeHash);
    const matched =
      storedHash.length === candidateHash.length && timingSafeEqual(storedHash, candidateHash);

    if (!matched) {
      const nextAttempts = active.attempts + 1;
      const locked = nextAttempts >= active.maxAttempts;
      await tx.telegramOwnerCode.update({
        where: { id: active.id },
        data: { attempts: nextAttempts, revokedAt: locked ? now : null },
      });
      return locked
        ? { ok: false, reason: "locked" }
        : { ok: false, reason: "invalid", remainingAttempts: active.maxAttempts - nextAttempts };
    }

    await tx.telegramOwnerCode.update({
      where: { id: active.id },
      data: { usedAt: now },
    });

    const existingByOwner = await tx.telegramOwner.findUnique({
      where: { workspaceId_ownerUserId: { workspaceId, ownerUserId } },
    });
    if (existingByOwner) {
      await tx.telegramOwner.update({
        where: { id: existingByOwner.id },
        data: { telegramUserId, verifiedAt: now, revokedAt: null },
      });
    } else {
      await tx.telegramOwner.create({
        data: { workspaceId, ownerUserId, telegramUserId, verifiedAt: now, revokedAt: null },
      });
    }
    return { ok: true };
  });
}

export async function getVerifiedOwner(workspaceId: bigint) {
  return db().telegramOwner.findFirst({
    where: { workspaceId, revokedAt: null },
    orderBy: { verifiedAt: "desc" },
  });
}

export async function isVerifiedOwner(workspaceId: bigint, telegramUserId: bigint): Promise<boolean> {
  const row = await db().telegramOwner.findFirst({
    where: { workspaceId, telegramUserId, revokedAt: null },
    select: { id: true },
  });
  return !!row;
}

export async function revokeOwnerAccess(workspaceId: bigint, telegramUserId?: bigint): Promise<boolean> {
  const now = new Date();
  const res = await db().telegramOwner.updateMany({
    where: {
      workspaceId,
      revokedAt: null,
      ...(telegramUserId !== undefined ? { telegramUserId } : {}),
    },
    data: { revokedAt: now },
  });
  return res.count > 0;
}
