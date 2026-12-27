import { preview, sheetsRequest, unlink } from "@/lib/server/sheets-api";
import { SheetError } from "@/lib/server/sheets-data";

export async function GET(request: Request) {
  return sheetsRequest(request, owner => preview(owner));
}

export async function POST(request: Request) {
  return sheetsRequest(request, async owner => {
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== "string" || !/^[\w-]{1,180}$/.test(body.id)) {
      throw new SheetError("invalid");
    }
    return preview(owner, body.id);
  });
}

export async function DELETE(request: Request) {
  return sheetsRequest(request, unlink);
}
