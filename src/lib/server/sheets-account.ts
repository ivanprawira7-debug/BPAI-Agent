import "server-only";
import type { SheetsSource } from "@/lib/sheets";
import { db } from "./db";
import { googleClient } from "./google";
import { currentOwner, origin } from "./session";
import { SheetError } from "./sheets-data";
import { readRefreshToken, removeRefreshToken, storeRefreshToken } from "./google-vault";

export const fileScope = "https://www.googleapis.com/auth/drive.file";

export async function sheetOwner() {
  const owner = await currentOwner();
  if (!owner) throw new SheetError("session", 401);
  if (!owner.workspace || !owner.googleSubject) throw new SheetError("account", 403);
  return {
    workspaceId: owner.workspace.id,
    connectedById: owner.user.id,
    googleSubject: owner.googleSubject,
    email: owner.user.email,
  };
}
export type Owner = Awaited<ReturnType<typeof sheetOwner>>;

export function verifyOrigin(request: Request) {
  if (request.headers.get("origin") !== origin) throw new SheetError("session", 403);
}

function binding(owner: Owner) {
  return [owner.workspaceId, owner.connectedById, owner.googleSubject].join(":");
}

export function connectionFor(owner: Owner, includeError = false) {
  const { workspaceId, connectedById, googleSubject } = owner;
  return db().googleConnection.findFirst({
    where: { workspaceId, connectedById, googleSubject, status: includeError ? { not: "revoked" } : "active" },
    select: { id: true, refreshTokenRef: true, scopes: true, spreadsheets: {
      where: { workspaceId, status: { not: "disconnected" } },
      orderBy: [{ lastCheckedAt: "desc" }, { id: "desc" }], take: 1,
      select: { id: true, spreadsheetId: true, title: true },
    } },
  });
}

export async function savedSource(owner: Owner): Promise<SheetsSource> {
  const connection = await connectionFor(owner);
  const file = connection?.spreadsheets[0];
  const version = file ? await db().schemaVersion.findFirst({
    where: { workspaceId: owner.workspaceId, spreadsheetId: file.id },
    orderBy: { versionNo: "desc" }, select: { id: true, status: true },
  }) : null;
  const agentVersion = version?.status === "approved" ? await db().agentVersion.findFirst({
    where: { workspaceId: owner.workspaceId, schemaVersionId: version.id, status: "compiled" },
    select: { id: true },
  }) : null;
  const telegram = await db().telegramConnection.findUnique({
    where: { workspaceId: owner.workspaceId }, select: { webhookUrl: true, telegramBotId: true },
  });
  return { email: owner.email, connected: !!connection,
    file: file ? { id: file.spreadsheetId, title: file.title } : null,
    schemaApproved: version?.status === "approved", agentConfigured: !!agentVersion,
    telegramConnected: !!telegram,
    telegramActive: !!telegram && telegram.webhookUrl ===
      `${origin}/api/telegram/webhook/${telegram.telegramBotId}` };
}

export async function connect(owner: Owner, scopes: string[], refreshToken?: string | null) {
  const { workspaceId, connectedById, googleSubject, email } = owner;
  const previous = await connectionFor(owner, true);
  const bindingKey = binding(owner);
  const token = refreshToken || (previous && await readRefreshToken(previous.refreshTokenRef, bindingKey));
  if (!token) throw new SheetError("reconnect");
  const ref = await storeRefreshToken(token, bindingKey);
  try {
    await db().googleConnection.upsert({
      where: { workspaceId_googleSubject: { workspaceId, googleSubject } },
      create: { workspaceId, connectedById, email, googleSubject, scopes, refreshTokenRef: ref, status: "active" },
      update: { email, scopes, refreshTokenRef: ref, status: "active", lastRefreshAt: new Date() },
    });
  } catch (error) {
    await removeRefreshToken(ref);
    throw error;
  }
  if (previous) await removeRefreshToken(previous.refreshTokenRef);
}

export async function disconnect(owner: Owner) {
  const previous = await connectionFor(owner, true);
  if (!previous) return;
  await db().$transaction(async tx => {
    const { count } = await tx.googleConnection.updateMany({
      where: { id: previous.id, workspaceId: owner.workspaceId, connectedById: owner.connectedById,
        refreshTokenRef: previous.refreshTokenRef },
      data: { status: "revoked", refreshTokenRef: "" },
    });
    if (!count) throw new SheetError("expired", 409);
    await tx.spreadsheet.updateMany({
      where: { workspaceId: owner.workspaceId, connectionId: previous.id }, data: { status: "disconnected" },
    });
  });
  // Revoke Google global dapat membatalkan login atau koneksi usaha lain pada proyek yang sama.
  await removeRefreshToken(previous.refreshTokenRef);
}

export async function sheetsAccess(owner: Owner) {
  const connection = await connectionFor(owner);
  if (!connection || !Array.isArray(connection.scopes) || !connection.scopes.includes(fileScope)) {
    throw new SheetError("reconnect", 401);
  }
  const google = googleClient();
  let token: string | null | undefined;
  try {
    google.setCredentials({ refresh_token: await readRefreshToken(connection.refreshTokenRef, binding(owner)) });
    token = (await google.getAccessToken()).token;
  } catch (error) {
    const reason = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
    if (reason === "invalid_grant") {
      await db().googleConnection.updateMany({
        where: { id: connection.id, workspaceId: owner.workspaceId, refreshTokenRef: connection.refreshTokenRef },
        data: { status: "error" },
      });
      throw new SheetError("reconnect", 401);
    }
    if (!reason && !google.credentials.refresh_token) throw new SheetError("reconnect", 401);
    throw new SheetError("network", 502);
  }
  if (!token) throw new SheetError("reconnect", 401);
  const { count } = await db().googleConnection.updateMany({
    where: { id: connection.id, workspaceId: owner.workspaceId, status: "active", refreshTokenRef: connection.refreshTokenRef },
    data: { lastRefreshAt: new Date() },
  });
  if (!count) throw new SheetError("expired", 409);
  return { token, connection };
}
