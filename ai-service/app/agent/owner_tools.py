"""Tool khusus Owner terverifikasi untuk analisis seluruh tab & pertanyaan lintas tabel.

Keamanan:
- Tool di modul ini HANYA boleh diekspos dan dijalankan ketika `caller_role == "owner"`.
- Pelanggan (`caller_role == "customer"`) tidak pernah menerima definisi tool ini dan akan
  ditolak secara deterministik oleh guardrail maupun Action Engine.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import TYPE_CHECKING, Any

from app.contracts.agent import ToolDefinition
from app.contracts.chat import ToolExecutionResult

if TYPE_CHECKING:
    from app.actions.sheets_client import GoogleSheetsClient

OWNER_ONLY_TOOL_NAMES = frozenset(
    {
        "inspect_spreadsheet_structure",
        "query_worksheet_records",
        "query_cross_table_summary",
        "manage_worksheet_record",
    }
)


def _normalize_text(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip()).lower()


def _parse_number(value: Any) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value or "").strip().lower()
    if not text:
        return None
    if text.endswith("k"):
        cleaned = re.sub(r"[^\d.]", "", text[:-1])
        try:
            return float(cleaned) * 1000.0 if cleaned else None
        except ValueError:
            return None
    cleaned = re.sub(r"[^\d.-]", "", text.replace(".", "").replace(",", "."))
    try:
        return float(cleaned) if cleaned and cleaned not in {"-", "."} else None
    except ValueError:
        return None


def build_owner_tools(schema_overview: dict[str, Any] | None) -> list[ToolDefinition]:
    """Menyusun daftar tool baca khusus owner berdasarkan struktur spreadsheet yang disetujui."""
    worksheets = (schema_overview or {}).get("worksheets") or []
    tab_names = [str(ws.get("sheet_name", "")) for ws in worksheets if ws.get("sheet_name")]
    tab_hint = ", ".join(tab_names) if tab_names else "semua tab yang disetujui"

    return [
        ToolDefinition(
            tool_name="manage_worksheet_record",
            action_type="write",
            description=(
                "Khusus owner terverifikasi: siapkan penambahan, perubahan, atau penghapusan satu baris "
                f"pada tab spreadsheet yang disetujui ({tab_hint}). Sebutkan nama kolom persis sesuai struktur. "
                "Untuk ubah/hapus, wajib sertakan kolom dan nilai pencarian yang menunjuk tepat satu baris. "
                "Untuk tambah, jangan tentukan ID: server membuat ID otomatis dan menyisipkan baris tepat di bawah header. "
                "Tool ini hanya mengusulkan perubahan; server menampilkan pratinjau dan meminta konfirmasi owner sebelum menulis."
            ),
            ui_summary="Siapkan perubahan data spreadsheet untuk konfirmasi owner",
            input_schema={
                "type": "object",
                "properties": {
                    "operation": {"type": "string", "enum": ["create", "update", "delete"]},
                    "sheet_name": {"type": "string", "description": "Nama tab persis seperti struktur yang disetujui."},
                    "lookup_column": {"type": "string", "description": "Kolom identitas baris untuk ubah/hapus."},
                    "lookup_value": {"type": "string", "description": "Nilai identitas baris yang unik untuk ubah/hapus."},
                    "changes": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "column": {"type": "string"},
                                "value": {"type": "string"},
                            },
                            "required": ["column", "value"],
                        },
                        "description": "Pasangan kolom dan nilai baru; wajib untuk tambah/ubah, kosong untuk hapus.",
                    },
                },
                "required": ["operation", "sheet_name"],
            },
            requires_confirmation=False,
            sheet_binding={},
        ),
        ToolDefinition(
            tool_name="inspect_spreadsheet_structure",
            action_type="read",
            description=(
                "Menampilkan struktur lengkap spreadsheet bisnis: daftar semua nama tab, peran tab, "
                "nama kolom, tipe data, primary key, foreign key, dan relasi antartabel."
            ),
            ui_summary="Inspeksi struktur semua tab & relasi spreadsheet (Owner)",
            input_schema={
                "type": "object",
                "properties": {
                    "sheet_name": {
                        "type": "string",
                        "description": "Opsional: filter untuk satu nama tab tertentu.",
                    }
                },
                "required": [],
            },
            requires_confirmation=False,
            sheet_binding={},
        ),
        ToolDefinition(
            tool_name="query_worksheet_records",
            action_type="read",
            description=(
                f"Membaca dan meringkas data dari tab mana pun ({tab_hint}), termasuk data pelanggan, "
                "inventaris, jadwal, atau transaksi. Mendukung pencarian kata kunci, filter status, dan agregasi."
            ),
            ui_summary="Baca & ringkas isi tab spreadsheet (Owner)",
            input_schema={
                "type": "object",
                "properties": {
                    "sheet_name": {
                        "type": "string",
                        "description": f"Nama tab yang ingin dibaca. Pilihan tersedia: {tab_hint}.",
                    },
                    "search_query": {
                        "type": "string",
                        "description": "Opsional: kata kunci untuk menyaring baris (nama pelanggan, HP, item, kode, dll).",
                    },
                    "status_filter": {
                        "type": "string",
                        "description": "Opsional: filter nilai status tertentu.",
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Jumlah maksimum baris sampel yang dikembalikan (default 20, maks 50).",
                    },
                },
                "required": ["sheet_name"],
            },
            requires_confirmation=False,
            sheet_binding={},
        ),
        ToolDefinition(
            tool_name="query_cross_table_summary",
            action_type="read",
            description=(
                "Menjawab pertanyaan lintas tabel dengan menggabungkan data transaksi, katalog/layanan, "
                "dan pelanggan berdasarkan relasi yang disetujui (mis. omzet, jumlah pesanan per status/item, "
                "atau riwayat pesanan pelanggan tertentu)."
            ),
            ui_summary="Ringkasan & analisis lintas tabel spreadsheet (Owner)",
            input_schema={
                "type": "object",
                "properties": {
                    "customer_query": {
                        "type": "string",
                        "description": "Opsional: saring berdasarkan nama/ID/nomor HP pelanggan tertentu.",
                    },
                    "item_query": {
                        "type": "string",
                        "description": "Opsional: saring berdasarkan nama/ID produk atau layanan tertentu.",
                    },
                    "status_filter": {
                        "type": "string",
                        "description": "Opsional: saring transaksi berdasarkan status tertentu.",
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Jumlah maksimum baris gabungan yang dikembalikan (default 20, maks 50).",
                    },
                },
                "required": [],
            },
            requires_confirmation=False,
            sheet_binding={},
        ),
    ]


def _find_worksheet_meta(
    schema_overview: dict[str, Any] | None,
    requested_name: str,
) -> dict[str, Any] | None:
    worksheets = (schema_overview or {}).get("worksheets") or []
    target = _normalize_text(requested_name)
    for ws in worksheets:
        if _normalize_text(ws.get("sheet_name")) == target:
            return ws
    for ws in worksheets:
        if target and target in _normalize_text(ws.get("sheet_name")):
            return ws
    return None


def _col_by_canonical(ws_meta: dict[str, Any], canonical: str) -> str | None:
    for col in ws_meta.get("columns") or []:
        if col.get("canonical_field") == canonical:
            return str(col.get("original_name") or "")
    return None


async def _read_tab_rows(
    sheets_client: GoogleSheetsClient,
    spreadsheet_id: str,
    ws_meta: dict[str, Any],
) -> tuple[list[str], list[dict[str, Any]]]:
    sheet_name = str(ws_meta.get("sheet_name") or "")
    header_idx = int(ws_meta.get("header_row_index", 0) or 0)
    raw_rows = await sheets_client.read_sheet_values(spreadsheet_id, sheet_name)
    if len(raw_rows) <= header_idx:
        return [], []
    headers = [re.sub(r"\s+", " ", str(c or "").strip()) for c in raw_rows[header_idx]]
    records: list[dict[str, Any]] = []
    for row in raw_rows[header_idx + 1 :]:
        if any(str(cell or "").strip() for cell in row):
            rec = {
                headers[i]: (row[i] if i < len(row) else "")
                for i in range(len(headers))
                if headers[i]
            }
            records.append(rec)
    return headers, records


async def execute_owner_tool(
    *,
    tool_call_id: str,
    tool_name: str,
    arguments: dict[str, Any],
    spreadsheet_id: str,
    sheets_client: GoogleSheetsClient,
    schema_overview: dict[str, Any] | None,
) -> ToolExecutionResult:
    """Menjalankan tool baca khusus owner secara deterministik terhadap Google Sheets."""
    if not schema_overview or not (schema_overview.get("worksheets") or []):
        return ToolExecutionResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            success=False,
            error_code="SCHEMA_OVERVIEW_MISSING",
            error_message="Struktur spreadsheet belum tersedia untuk sesi owner ini.",
        )

    if tool_name == "inspect_spreadsheet_structure":
        filter_name = _normalize_text(arguments.get("sheet_name"))
        worksheets = schema_overview.get("worksheets") or []
        if filter_name:
            worksheets = [
                ws for ws in worksheets if filter_name in _normalize_text(ws.get("sheet_name"))
            ]
        return ToolExecutionResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            success=True,
            data={
                "spreadsheet_title": schema_overview.get("spreadsheet_title"),
                "schema_version": schema_overview.get("schema_version"),
                "worksheet_count": len(worksheets),
                "worksheets": worksheets,
                "relationships": schema_overview.get("relationships") or [],
            },
        )

    if tool_name == "query_worksheet_records":
        requested_sheet = str(arguments.get("sheet_name") or "").strip()
        ws_meta = _find_worksheet_meta(schema_overview, requested_sheet)
        if ws_meta is None:
            available = [ws.get("sheet_name") for ws in schema_overview.get("worksheets") or []]
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=False,
                error_code="WORKSHEET_NOT_FOUND",
                error_message=f"Tab '{requested_sheet}' tidak ditemukan. Tab tersedia: {', '.join(map(str, available))}.",
            )

        headers, records = await _read_tab_rows(sheets_client, spreadsheet_id, ws_meta)
        search_q = _normalize_text(arguments.get("search_query"))
        status_filter = _normalize_text(arguments.get("status_filter"))
        status_col = _col_by_canonical(ws_meta, "status")
        limit = max(1, min(50, int(arguments.get("limit") or 20)))

        filtered = records
        if search_q:
            filtered = [
                row
                for row in filtered
                if any(search_q in _normalize_text(v) for v in row.values())
            ]
        if status_filter and status_col:
            filtered = [
                row
                for row in filtered
                if status_filter in _normalize_text(row.get(status_col))
            ]

        status_counts: dict[str, int] = {}
        if status_col:
            counter = Counter(
                str(row.get(status_col) or "(kosong)").strip() for row in filtered
            )
            status_counts = dict(counter)

        numeric_totals: dict[str, float] = {}
        for col in ws_meta.get("columns") or []:
            canonical = col.get("canonical_field")
            col_name = str(col.get("original_name") or "")
            if canonical in {"total_price", "unit_price", "stock_qty", "quantity", "duration"} and col_name:
                vals = [_parse_number(row.get(col_name)) for row in filtered]
                nums = [v for v in vals if v is not None]
                if nums:
                    numeric_totals[col_name] = round(sum(nums), 2)

        return ToolExecutionResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            success=True,
            data={
                "sheet_name": ws_meta.get("sheet_name"),
                "role": ws_meta.get("role"),
                "headers": headers,
                "total_rows_in_sheet": len(records),
                "matched_rows": len(filtered),
                "status_breakdown": status_counts,
                "numeric_totals": numeric_totals,
                "records": filtered[:limit],
                "truncated": len(filtered) > limit,
            },
        )

    if tool_name == "query_cross_table_summary":
        worksheets = schema_overview.get("worksheets") or []
        tx_ws = next((w for w in worksheets if w.get("role") == "transactions"), None)
        cust_ws = next((w for w in worksheets if w.get("role") == "customers"), None)
        cat_ws = next(
            (w for w in worksheets if w.get("role") in {"inventory", "services", "pricing"}),
            None,
        )

        tab_counts: dict[str, int] = {}
        tx_rows: list[dict[str, Any]] = []
        cust_rows: list[dict[str, Any]] = []
        cat_rows: list[dict[str, Any]] = []

        for ws in worksheets:
            name = str(ws.get("sheet_name") or "")
            if not name:
                continue
            _, rows = await _read_tab_rows(sheets_client, spreadsheet_id, ws)
            tab_counts[name] = len(rows)
            if ws is tx_ws:
                tx_rows = rows
            elif ws is cust_ws:
                cust_rows = rows
            elif ws is cat_ws:
                cat_rows = rows

        # Indeks pelanggan & katalog untuk join cepat lintas tabel
        cust_by_id: dict[str, dict[str, Any]] = {}
        if cust_ws:
            cust_id_col = _col_by_canonical(cust_ws, "customer_id") or cust_ws.get("primary_key_column")
            if cust_id_col:
                for row in cust_rows:
                    key = _normalize_text(row.get(cust_id_col))
                    if key:
                        cust_by_id[key] = row

        cat_by_id: dict[str, dict[str, Any]] = {}
        if cat_ws:
            cat_id_col = _col_by_canonical(cat_ws, "item_id") or cat_ws.get("primary_key_column")
            if cat_id_col:
                for row in cat_rows:
                    key = _normalize_text(row.get(cat_id_col))
                    if key:
                        cat_by_id[key] = row

        cust_query = _normalize_text(arguments.get("customer_query"))
        item_query = _normalize_text(arguments.get("item_query"))
        status_filter = _normalize_text(arguments.get("status_filter"))
        limit = max(1, min(50, int(arguments.get("limit") or 20)))

        joined_tx: list[dict[str, Any]] = []
        status_counter: Counter[str] = Counter()
        item_counter: Counter[str] = Counter()
        total_revenue = 0.0

        if tx_ws:
            tx_cust_id = _col_by_canonical(tx_ws, "customer_id")
            tx_cust_name = _col_by_canonical(tx_ws, "customer_name")
            tx_cust_phone = _col_by_canonical(tx_ws, "customer_phone")
            tx_item_id = _col_by_canonical(tx_ws, "item_id")
            tx_item_name = _col_by_canonical(tx_ws, "item_name")
            tx_price_col = _col_by_canonical(tx_ws, "total_price")
            tx_status_col = _col_by_canonical(tx_ws, "status")

            for row in tx_rows:
                enriched = dict(row)
                if tx_cust_id:
                    linked_cust = cust_by_id.get(_normalize_text(row.get(tx_cust_id)))
                    if linked_cust:
                        enriched["_linked_customer"] = linked_cust
                if tx_item_id:
                    linked_item = cat_by_id.get(_normalize_text(row.get(tx_item_id)))
                    if linked_item:
                        enriched["_linked_item"] = linked_item

                # Terapkan filter lintas tabel
                if status_filter and tx_status_col:
                    if status_filter not in _normalize_text(row.get(tx_status_col)):
                        continue
                if cust_query:
                    haystack = " ".join(
                        [
                            str(row.get(tx_cust_id, "")) if tx_cust_id else "",
                            str(row.get(tx_cust_name, "")) if tx_cust_name else "",
                            str(row.get(tx_cust_phone, "")) if tx_cust_phone else "",
                            str(enriched.get("_linked_customer", "")),
                        ]
                    ).lower()
                    if cust_query not in haystack:
                        continue
                if item_query:
                    haystack = " ".join(
                        [
                            str(row.get(tx_item_id, "")) if tx_item_id else "",
                            str(row.get(tx_item_name, "")) if tx_item_name else "",
                            str(enriched.get("_linked_item", "")),
                        ]
                    ).lower()
                    if item_query not in haystack:
                        continue

                if tx_status_col:
                    status_counter[str(row.get(tx_status_col) or "(kosong)").strip()] += 1
                item_label = (
                    str(row.get(tx_item_name) or "").strip()
                    if tx_item_name
                    else str(row.get(tx_item_id) or "").strip()
                    if tx_item_id
                    else ""
                )
                if not item_label and isinstance(enriched.get("_linked_item"), dict) and cat_ws:
                    cat_name_col = _col_by_canonical(cat_ws, "item_name")
                    if cat_name_col:
                        item_label = str(enriched["_linked_item"].get(cat_name_col) or "").strip()
                if item_label:
                    item_counter[item_label] += 1

                if tx_price_col:
                    num = _parse_number(row.get(tx_price_col))
                    if num is not None:
                        total_revenue += num

                joined_tx.append(enriched)

        return ToolExecutionResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            success=True,
            data={
                "tab_row_counts": tab_counts,
                "relationships": schema_overview.get("relationships") or [],
                "matched_transactions": len(joined_tx),
                "total_revenue": round(total_revenue, 2),
                "status_breakdown": dict(status_counter),
                "top_items": dict(item_counter.most_common(10)),
                "sample_joined_transactions": joined_tx[:limit],
                "truncated": len(joined_tx) > limit,
            },
        )

    return ToolExecutionResult(
        tool_call_id=tool_call_id,
        tool_name=tool_name,
        success=False,
        error_code="UNKNOWN_OWNER_TOOL",
        error_message=f"Tool owner '{tool_name}' tidak dikenal.",
    )
