import "server-only";
import { db } from "./db";
import { disconnect, sheetOwner, sheetsAccess, verifyOrigin } from "./sheets-account";
import { SheetError, readSpreadsheet } from "./sheets-data";
import type { Owner } from "./sheets-account";

export async function sheetsRequest(request: Request, operation: (owner: Owner) => Promise<unknown>) {
  const reply = (body: unknown, status = 200) => Response.json(body, {
    status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
  try {
    if (request.method !== "GET") verifyOrigin(request);
    return reply(await operation(await sheetOwner()));
  } catch (error) {
    if (error instanceof SheetError) return reply({ error: error.kind }, error.status);
    if (error instanceof Error && ["TimeoutError", "AbortError", "TypeError"].includes(error.name)) {
      return reply({ error: "network" }, 502);
    }
    return reply({ error: "failed" }, 503);
  }
}

export async function pickerAccess(owner: Owner) {
  const appId = process.env.NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER?.trim() ||
    process.env.GOOGLE_CLIENT_ID?.trim().match(/^(\d+)-/)?.[1];
  if (!appId || !/^\d+$/.test(appId)) throw new SheetError("config", 503);
  const { token } = await sheetsAccess(owner);
  return { token, appId, apiKey: process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY?.trim() || undefined };
}

export async function preview(owner: Owner, selected?: string) {
  const { token, connection } = await sheetsAccess(owner);
  const id = selected ?? connection.spreadsheets[0]?.spreadsheetId;
  if (!id) throw new SheetError("invalid");
  const file = await readSpreadsheet(token, id);
  const { workspaceId, connectedById } = owner;
  const metadata = {
    title: file.title, timezone: file.timezone, locale: file.locale, lastCheckedAt: new Date(),
  };
  await db().$transaction(async tx => {
    // Kunci koneksi sebelum mengganti pilihan, termasuk jika ada dua tab dashboard terbuka.
    const locked = await tx.googleConnection.updateMany({
      where: { workspaceId, id: connection.id, connectedById, status: "active",
        refreshTokenRef: connection.refreshTokenRef }, data: { lastRefreshAt: new Date() },
    });
    if (!locked.count) throw new SheetError("expired", 409);
    const where = { workspaceId, connectionId: connection.id };
    if (selected) {
      await tx.spreadsheet.updateMany({
        where: { ...where, spreadsheetId: { not: id }, status: { not: "disconnected" } },
        data: { status: "disconnected" },
      });
      await tx.spreadsheet.upsert({
        where: { workspaceId_spreadsheetId: { workspaceId, spreadsheetId: id } },
        create: { ...where, spreadsheetId: id, ...metadata, status: "connected" },
        update: { ...metadata, connectionId: connection.id, status: "connected" },
      });
    } else {
      const result = await tx.spreadsheet.updateMany({
        where: { ...where, spreadsheetId: id, status: { not: "disconnected" } }, data: metadata,
      });
      if (!result.count) throw new SheetError("expired", 409);
    }
  });
  return file;
}

export async function unlink(owner: Owner) {
  await disconnect(owner);
  return { ok: true };
}
