import { schemaRequest } from "@/lib/server/schema-analysis";
import { readSimulatorHistory, resetSimulatorHistory, sendSimulatorMessage } from "@/lib/server/simulator-real";

export async function GET(request: Request) {
  const archiveId = new URL(request.url).searchParams.get("archive") || undefined;
  return schemaRequest(request, owner => readSimulatorHistory(owner, archiveId));
}

export async function POST(request: Request) {
  return schemaRequest(request, async owner => sendSimulatorMessage(owner, await request.json().catch(() => null)));
}

export async function DELETE(request: Request) {
  return schemaRequest(request, resetSimulatorHistory);
}
