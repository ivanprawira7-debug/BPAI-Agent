import "server-only";
import { SheetError } from "./sheets-data";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export function quoteSheetName(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

export function colIndexToLetter(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

export function sanitizeSheetCell(value: unknown): string | number {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : "";
  const text = String(value);
  if (text && ["=", "+", "-", "@", "\t", "\r"].includes(text[0])) {
    return `'${text}`;
  }
  return text;
}

async function sheetsRequest<T>(
  token: string,
  url: string,
  options?: { method?: "GET" | "POST" | "PUT"; body?: unknown },
): Promise<T> {
  const response = await fetch(url, {
    method: options?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401) throw new SheetError("reconnect", 401);
  if (response.status === 429) throw new SheetError("quota", 429);
  if (!response.ok) {
    throw new SheetError(`sheets_http_${response.status}`, response.status);
  }
  return response.json() as Promise<T>;
}

export async function readSheetValues(
  token: string,
  spreadsheetId: string,
  sheetName: string,
): Promise<string[][]> {
  const a1 = encodeURIComponent(quoteSheetName(sheetName));
  const data = await sheetsRequest<{ values?: unknown[][] }>(
    token,
    `${SHEETS_API_BASE}/${spreadsheetId}/values/${a1}?valueRenderOption=FORMATTED_VALUE`,
  );
  return (data.values ?? []).map(row => row.map(cell => String(cell ?? "")));
}

export function parseUpdatedRowNumber(updatedRange?: string): number | null {
  if (!updatedRange) return null;
  const match = updatedRange.match(/![A-Z]+(\d+)(?::[A-Z]+\d+)?$/);
  if (!match) return null;
  const row = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(row) && row >= 1 ? row : null;
}

export async function appendSheetRow(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  rowValues: (string | number)[],
): Promise<{ updatedRange: string | null; rowNumber: number | null }> {
  const a1 = encodeURIComponent(`${quoteSheetName(sheetName)}!A1`);
  const url = `${SHEETS_API_BASE}/${spreadsheetId}/values/${a1}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const data = await sheetsRequest<{
    updates?: { updatedRange?: string; updatedRows?: number };
  }>(token, url, {
    method: "POST",
    body: { values: [rowValues] },
  });
  const updatedRows = Number(data.updates?.updatedRows ?? 0);
  if (updatedRows < 1) {
    throw new SheetError("sheet_append_unconfirmed", 502);
  }
  const updatedRange = data.updates?.updatedRange ?? null;
  return {
    updatedRange,
    rowNumber: parseUpdatedRowNumber(updatedRange ?? undefined),
  };
}

export async function updateSheetCell(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  rowNumber1Based: number,
  colIndex0Based: number,
  value: string | number,
): Promise<void> {
  const colLetter = colIndexToLetter(colIndex0Based);
  const a1 = encodeURIComponent(`${quoteSheetName(sheetName)}!${colLetter}${rowNumber1Based}`);
  const url = `${SHEETS_API_BASE}/${spreadsheetId}/values/${a1}?valueInputOption=USER_ENTERED`;
  const data = await sheetsRequest<{ updatedCells?: number }>(token, url, {
    method: "PUT",
    body: { values: [[sanitizeSheetCell(value)]] },
  });
  if (Number(data.updatedCells ?? 0) < 1) {
    throw new SheetError("sheet_update_unconfirmed", 502);
  }
}

export async function findBookingRowNumber(
  token: string,
  spreadsheetId: string,
  sheetName: string,
  headerRowIndex: number,
  bookingIdHeader: string,
  bookingCode: string,
): Promise<{ headers: string[]; rowNumber: number | null }> {
  const raw = await readSheetValues(token, spreadsheetId, sheetName);
  if (raw.length <= headerRowIndex) return { headers: [], rowNumber: null };
  const headers = raw[headerRowIndex].map(h => h.replace(/\s+/g, " ").trim());
  const idIdx = headers.findIndex(h => h.toLowerCase() === bookingIdHeader.trim().toLowerCase());
  if (idIdx < 0) return { headers, rowNumber: null };

  const target = bookingCode.trim().toLowerCase();
  for (let i = headerRowIndex + 1; i < raw.length; i += 1) {
    const cell = String(raw[i][idIdx] ?? "").trim().toLowerCase();
    if (cell === target) {
      return { headers, rowNumber: i + 1 };
    }
  }
  return { headers, rowNumber: null };
}
