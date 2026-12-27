import "server-only";
import type { SpreadsheetPreview } from "@/lib/sheets";

export class SheetError extends Error {
  constructor(public readonly kind: string, public readonly status = 400) {
    super(kind);
  }
}

async function readGoogle(token: string, resource: string, body?: object) {
  const response = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + resource, {
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401) throw new SheetError("reconnect", 401);
  if (response.status === 429) throw new SheetError("quota", 429);
  if (!response.ok) throw new SheetError("access", 403);
  return response.json();
}

type Grid = { properties: { sheetId: number; title: string; sheetType: string } };
type Range = { dataFilters: { gridRange: { sheetId: number } }[]; valueRange: { values?: string[][] } };

export async function readSpreadsheet(token: string, id: string): Promise<SpreadsheetPreview> {
  if (!/^[A-Za-z0-9_-]{1,180}$/.test(id)) throw new SheetError("invalid");
  const file: {
    spreadsheetId: string; properties: { title: string; timeZone?: string; locale?: string }; sheets: Grid[];
  } = await readGoogle(token, id + "?fields=spreadsheetId,properties(title,timeZone,locale),sheets(properties(sheetId,title,sheetType))");
  if (file.spreadsheetId !== id || !file.sheets?.length) throw new SheetError("invalid");

  // Gunakan gid agar nama tab dengan petik, spasi dan tanda seru tetap valid.
  const grids = file.sheets.filter(s => s.properties.sheetType === "GRID");
  const headers = new Map<number, string[]>();
  for (let i = 0; i < grids.length; i += 50) {
    const dataFilters = grids.slice(i, i + 50).map(({ properties }) => ({
      gridRange: { sheetId: properties.sheetId ?? 0, startRowIndex: 0, endRowIndex: 1 },
    }));
    const result: { valueRanges: Range[] } = await readGoogle(token, id + "/values:batchGetByDataFilter", {
      dataFilters, majorDimension: "ROWS", valueRenderOption: "FORMATTED_VALUE",
    });
    for (const range of result.valueRanges ?? []) {
      const row = range.valueRange.values?.[0] ?? [];
      for (const filter of range.dataFilters) {
        headers.set(filter.gridRange.sheetId ?? 0, row.map(cell => String(cell ?? "").trim()));
      }
    }
  }
  return {
    id, title: file.properties.title, timezone: file.properties.timeZone ?? "UTC",
    locale: file.properties.locale ?? "",
    tabs: file.sheets.map(({ properties: tab }) => ({
      gid: tab.sheetId ?? 0, title: tab.title, headers: headers.get(tab.sheetId ?? 0) ?? [],
    })),
  };
}
