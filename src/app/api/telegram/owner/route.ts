import { db } from "@/lib/server/db";
import { currentOwner, origin } from "@/lib/server/session";
import {
  getOwnerLinkStatus,
  issueOwnerPairingCode,
  revokeOwnerAccess,
} from "@/lib/server/telegram-owner";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  const owner = await currentOwner();
  if (!owner?.workspace) return reply({ error: "session" }, 401);
  const status = await getOwnerLinkStatus(owner.workspace.id);
  return reply({ owner: status });
}

export async function POST(request: Request) {
  const owner = await currentOwner();
  if (!owner?.workspace || request.headers.get("origin") !== origin) {
    return reply({ error: "session" }, 401);
  }
  const connection = await db().telegramConnection.findUnique({
    where: { workspaceId: owner.workspace.id },
    select: { username: true },
  });
  if (!connection) return reply({ error: "bot_missing" }, 409);

  const pairing = await issueOwnerPairingCode(
    owner.workspace.id,
    owner.user.id,
    connection.username,
  );
  const status = await getOwnerLinkStatus(owner.workspace.id);
  return reply({ pairing, owner: status });
}

export async function DELETE(request: Request) {
  const owner = await currentOwner();
  if (!owner?.workspace || request.headers.get("origin") !== origin) {
    return reply({ error: "session" }, 401);
  }
  await revokeOwnerAccess(owner.workspace.id);
  const status = await getOwnerLinkStatus(owner.workspace.id);
  return reply({ owner: status });
}
