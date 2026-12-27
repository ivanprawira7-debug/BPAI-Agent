import { sheetErrors } from "@/lib/sheets";

export async function requestSheets<T>(method: "GET" | "POST" | "DELETE", path = "", id?: string): Promise<T> {
  const response = await fetch("/api/sheets" + path, {
    method, cache: "no-store", headers: { "Content-Type": "application/json" },
    body: id ? JSON.stringify({ id }) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    if (data?.error === "session") window.location.replace(new URL("/login", window.location.origin).href);
    throw new Error(data?.error ?? "failed");
  }
  return data;
}

export function sheetsMessage(error: unknown) {
  return error instanceof Error && Object.hasOwn(sheetErrors, error.message)
    ? sheetErrors[error.message] : sheetErrors.network;
}
