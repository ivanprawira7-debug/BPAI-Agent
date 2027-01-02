"""Async Google Sheets REST API v4 Client berbasis httpx (tanpa SDK berat).

Token OAuth (`access_token`) hanya hidup di memori selama 1 request dan dikirim
melalui header `Authorization: Bearer ...` — tidak pernah dicatat di log maupun prompt LLM.
"""

import asyncio
from typing import Any
from urllib.parse import quote

import httpx

SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets"
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class GoogleSheetsAPIError(Exception):
    """Error saat membaca atau menulis ke Google Sheets API v4."""

    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


def col_index_to_letter(index: int) -> str:
    """Mengubah indeks kolom 0-based menjadi huruf kolom Excel/Sheets (0->A, 25->Z, 26->AA)."""
    if index < 0:
        raise ValueError("Indeks kolom tidak boleh negatif.")
    result = ""
    n = index + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        result = chr(65 + rem) + result
    return result


def quote_sheet_name(sheet_name: str) -> str:
    """Membungkus nama tab dengan petik tunggal aman untuk A1 notation Google Sheets."""
    escaped = sheet_name.replace("'", "''")
    return f"'{escaped}'"


class GoogleSheetsClient:
    """Client async ringan untuk membaca, menambah baris, dan memperbarui sel Google Sheets."""

    def __init__(
        self,
        *,
        access_token: str,
        timeout_seconds: float = 20.0,
        max_retries: int = 1,
        retry_delay_seconds: float = 1.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not access_token or not access_token.strip():
            raise GoogleSheetsAPIError("Google access token kosong.", status_code=401)
        self._access_token = access_token.strip()
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(0, max_retries)
        self.retry_delay_seconds = max(0.0, retry_delay_seconds)
        self._transport = transport

    async def _request(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        headers = {
            "Authorization": f"Bearer {self._access_token}",
            "Content-Type": "application/json",
        }
        last_error: GoogleSheetsAPIError | None = None

        async with httpx.AsyncClient(
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            for attempt in range(self.max_retries + 1):
                try:
                    resp = await client.request(
                        method,
                        url,
                        headers=headers,
                        params=params,
                        json=json_body,
                    )
                except httpx.HTTPError as exc:
                    last_error = GoogleSheetsAPIError(
                        f"Koneksi ke Google Sheets API gagal: {exc}"
                    )
                    if attempt < self.max_retries:
                        await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                        continue
                    raise last_error from exc

                if resp.status_code < 400:
                    return resp.json()

                last_error = GoogleSheetsAPIError(
                    f"Google Sheets API error (HTTP {resp.status_code}): {resp.text[:300]}",
                    status_code=resp.status_code,
                )
                if resp.status_code in RETRYABLE_STATUS_CODES and attempt < self.max_retries:
                    await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                    continue
                raise last_error

        raise last_error or GoogleSheetsAPIError("Gagal menghubungi Google Sheets API.")

    async def read_sheet_values(
        self,
        spreadsheet_id: str,
        sheet_name: str,
    ) -> list[list[Any]]:
        """Membaca seluruh baris dari 1 worksheet (tanpa batas kolom keras agar tidak kena grid limits)."""
        a1_range = quote_sheet_name(sheet_name)
        encoded_range = quote(a1_range, safe="")
        url = f"{SHEETS_API_BASE}/{spreadsheet_id}/values/{encoded_range}"
        data = await self._request("GET", url)
        return data.get("values") or []

    async def append_row(
        self,
        spreadsheet_id: str,
        sheet_name: str,
        row_values: list[Any],
    ) -> dict[str, Any]:
        """Menambahkan 1 baris baru di akhir worksheet dan memverifikasi penulisan (post-write check)."""
        a1_range = f"{quote_sheet_name(sheet_name)}!A1"
        encoded_range = quote(a1_range, safe="")
        url = f"{SHEETS_API_BASE}/{spreadsheet_id}/values/{encoded_range}:append"
        data = await self._request(
            "POST",
            url,
            params={
                "valueInputOption": "USER_ENTERED",
                "insertDataOption": "INSERT_ROWS",
            },
            json_body={"values": [row_values]},
        )
        updates = data.get("updates") or {}
        updated_rows = int(updates.get("updatedRows", 0))
        if updated_rows < 1:
            raise GoogleSheetsAPIError(
                "Penulisan ke Google Sheets tidak terkonfirmasi (updatedRows < 1)."
            )
        return updates

    async def insert_row_below_header(
        self,
        spreadsheet_id: str,
        sheet_id: int,
        header_row_index: int,
        row_values: list[Any],
    ) -> dict[str, Any]:
        """Sisipkan satu baris tepat di bawah header dan isi nilainya dalam satu batch."""
        if sheet_id < 0 or header_row_index < 0 or not row_values:
            raise GoogleSheetsAPIError("Posisi baris atau tab tidak valid.")
        cells = [str(value if value is not None else "") for value in row_values]
        if any("\t" in value or "\n" in value or "\r" in value for value in cells):
            raise GoogleSheetsAPIError("Nilai sel tidak boleh memuat tab atau baris baru.")
        row_index = header_row_index + 1
        data = await self._request(
            "POST",
            f"{SHEETS_API_BASE}/{spreadsheet_id}:batchUpdate",
            json_body={"requests": [
                {"insertDimension": {"range": {
                    "sheetId": sheet_id, "dimension": "ROWS",
                    "startIndex": row_index, "endIndex": row_index + 1,
                }, "inheritFromBefore": False}},
                {"pasteData": {"coordinate": {
                    "sheetId": sheet_id, "rowIndex": row_index, "columnIndex": 0,
                }, "data": "\t".join(cells), "type": "PASTE_VALUES", "delimiter": "\t"}},
            ]},
        )
        if len(data.get("replies") or []) != 2:
            raise GoogleSheetsAPIError("Penyisipan baris belum terkonfirmasi.")
        return {"rowNumber": row_index + 1}

    async def update_cell(
        self,
        spreadsheet_id: str,
        sheet_name: str,
        row_number_1based: int,
        col_index_0based: int,
        value: Any,
    ) -> dict[str, Any]:
        """Memperbarui 1 sel spesifik (mis. kolom status) dan memverifikasi updatedCells >= 1."""
        col_letter = col_index_to_letter(col_index_0based)
        a1_range = f"{quote_sheet_name(sheet_name)}!{col_letter}{row_number_1based}"
        encoded_range = quote(a1_range, safe="")
        url = f"{SHEETS_API_BASE}/{spreadsheet_id}/values/{encoded_range}"
        data = await self._request(
            "PUT",
            url,
            params={"valueInputOption": "USER_ENTERED"},
            json_body={"values": [[value]]},
        )
        updated_cells = int(data.get("updatedCells", 0))
        if updated_cells < 1:
            raise GoogleSheetsAPIError(
                "Pembaruan sel di Google Sheets tidak terkonfirmasi (updatedCells < 1)."
            )
        return data
