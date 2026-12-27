import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

export const origin = new URL(process.env.APP_URL || "http://localhost:3000").origin;
export const secure = origin.startsWith("https://");
export const cookieOptions = { path: "/", sameSite: "lax", httpOnly: true, secure } as const;
export const sessionName = secure ? "__Host-bpai_session" : "bpai_session";
export const randomToken = () => randomBytes(32).toString("base64url");
const digest = (token: string) => createHash("sha256").update(token).digest();

export async function currentOwner() {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const session = await db().session.findUnique({
    where: { tokenHash: digest(token) },
    select: {
      expiresAt: true, revokedAt: true,
      user: { select: {
        id: true, nama: true, email: true, status: true,
        userIdentities: { where: { provider: "google" }, take: 1, select: { subject: true } },
        workspaces: { where: { status: "active" }, orderBy: { id: "asc" }, take: 1,
          select: { id: true, nama: true, kategori: true, kategoriKhusus: true,
            deskripsi: true, timezone: true, satuan: true, kota: true, telepon: true } },
      } },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== "active") return null;
  const { workspaces, userIdentities, ...user } = session.user;
  return { user, workspace: workspaces[0], googleSubject: userIdentities[0]?.subject };
}

export async function requireOwner() {
  const owner = await currentOwner();
  if (!owner) redirect("/login");
  return owner;
}

export async function endSession() {
  const token = (await cookies()).get(sessionName)?.value;
  if (token) await db().session.updateMany({
    where: { tokenHash: digest(token), revokedAt: null }, data: { revokedAt: new Date() },
  });
}

export async function signInGoogle(profile: { subject: string; email: string; name: string }) {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 86400000);
  const previous = (await cookies()).get(sessionName)?.value;
  const destination = await db().$transaction(async tx => {
    const identity = await tx.userIdentity.findUnique({
      where: { provider_subject: { provider: "google", subject: profile.subject } },
      select: { user: { select: { id: true, status: true } } },
    });
    // Gunakan sub Google yang stabil. Jangan gabungkan akun hanya berdasarkan email.
    if (identity && identity.user.status !== "active") return "blocked";
    const verified = { email: profile.email, emailVerifiedAt: now, lastLoginAt: now };
    const user = identity
      ? await tx.user.update({ where: { id: identity.user.id }, data: verified, select: { id: true } })
      : await tx.user.create({
          data: { ...verified, nama: profile.name, status: "active",
            userIdentities: { create: { provider: "google", subject: profile.subject } } },
          select: { id: true },
        });
    if (previous) await tx.session.updateMany({
      where: { tokenHash: digest(previous), revokedAt: null }, data: { revokedAt: now },
    });
    await tx.session.create({ data: { userId: user.id, tokenHash: digest(token), expiresAt: expires } });
    const business = await tx.workspace.findFirst({
      where: { ownerUserId: user.id, status: "active" }, select: { id: true },
    });
    return business ? "/dashboard" : "/onboarding/business";
  });
  return { destination, token, expires };
}
