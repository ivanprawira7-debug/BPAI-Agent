import { analyzeSchema, approveSchema, readSchema, reviseSchema, schemaRequest } from "@/lib/server/schema-analysis";
import { SheetError } from "@/lib/server/sheets-data";

export async function GET(request: Request) {
  return schemaRequest(request, readSchema);
}

export async function POST(request: Request) {
  return schemaRequest(request, async owner => {
    const body = await request.json().catch(() => null);
    if (body?.action === "analyze") return analyzeSchema(owner);
    if (body?.action === "approve") return approveSchema(owner);
    throw new SheetError("invalid", 400);
  });
}

export async function PATCH(request: Request) {
  return schemaRequest(request, async owner => reviseSchema(owner, await request.json().catch(() => null)));
}
