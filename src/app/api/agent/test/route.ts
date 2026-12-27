import { testAgent } from "@/lib/server/agent-setup";
import { schemaRequest } from "@/lib/server/schema-analysis";

export async function POST(request: Request) {
  return schemaRequest(request, async owner => testAgent(owner, await request.json().catch(() => null)));
}
