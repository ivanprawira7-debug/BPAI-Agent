import { compileAgent, readAgentSetup } from "@/lib/server/agent-setup";
import { schemaRequest } from "@/lib/server/schema-analysis";

export async function GET(request: Request) {
  return schemaRequest(request, readAgentSetup);
}

export async function POST(request: Request) {
  return schemaRequest(request, async owner => compileAgent(owner, await request.json().catch(() => null)));
}
