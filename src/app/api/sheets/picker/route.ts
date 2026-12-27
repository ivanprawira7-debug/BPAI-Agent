import { pickerAccess, sheetsRequest } from "@/lib/server/sheets-api";

export async function POST(request: Request) {
  return sheetsRequest(request, pickerAccess);
}
