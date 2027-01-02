"""Business Action Engine Deterministik di dalam Python AI Service.

Bertanggung jawab mengeksekusi seluruh 9 business tool langsung ke Google Sheets
berdasarkan `sheet_binding` dari Approved Schema dengan pengaman transaksi ketat:
1. Per-business `asyncio.Lock` -> mencegah double booking paralel.
2. Idempotency guard (TTL 10 menit) -> mencegah transaksi ganda akibat retry webhook.
3. Pre-write header check -> fail-closed jika kolom penting berubah/hilang di Google Sheets.
4. Backend-only pricing -> harga 100% dihitung dari Google Sheets, bukan dari LLM.
5. Proteksi `readonly_formula_columns` + sanitasi Formula Injection (`'=`).
6. Mode `dry_run=True` -> untuk Simulasi Chat Figma (baca asli, tidak menulis permanen).
"""

import asyncio
import hashlib
import json
import logging
import math
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from app.actions.sheets_client import GoogleSheetsAPIError, GoogleSheetsClient
from app.agent.owner_tools import OWNER_ONLY_TOOL_NAMES, execute_owner_tool
from app.contracts.agent import ToolDefinition
from app.contracts.chat import ToolExecutionResult

logger = logging.getLogger(__name__)

DEFAULT_WIB = timezone(timedelta(hours=7))
IDEMPOTENCY_TTL_SECONDS = 600  # 10 menit

# Lock per (business_id, spreadsheet_id) untuk mencegah race condition double-booking
_SHEET_LOCKS: dict[tuple[str, str], asyncio.Lock] = {}
# Cache idempotency in-memory: key -> (expires_monotonic, ToolExecutionResult)
_IDEMPOTENCY_CACHE: dict[str, tuple[float, ToolExecutionResult]] = {}


def _get_sheet_lock(business_id: str, spreadsheet_id: str) -> asyncio.Lock:
    key = (business_id, spreadsheet_id)
    lock = _SHEET_LOCKS.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _SHEET_LOCKS[key] = lock
    return lock


def clear_runtime_action_state() -> None:
    """Membersihkan lock & cache idempotency (dipakai oleh unit tests)."""
    _SHEET_LOCKS.clear()
    _IDEMPOTENCY_CACHE.clear()


def sanitize_cell_value(value: Any) -> Any:
    """Mencegah Spreadsheet Formula Injection dari input pelanggan."""
    if value is None:
        return ""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def parse_numeric_price(value: Any) -> float:
    """Mengubah nilai harga ('Rp 15.000', '15000', '15k') menjadi float."""
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value or "").strip().lower()
    if not text:
        return 0.0
    if text.endswith("k"):
        num = re.sub(r"[^\d.]", "", text[:-1])
        return float(num) * 1000 if num else 0.0
    digits = re.sub(r"[^\d]", "", text)
    return float(digits) if digits else 0.0


def _normalize_header(h: Any) -> str:
    return re.sub(r"\s+", " ", str(h or "").strip())


def _next_prefixed_id(
    records: list[tuple[int, dict[str, Any]]], column: str, prefix: str, width: int
) -> str:
    """Cari nomor terbesar agar penghapusan baris tidak membuat ID berikutnya bentrok."""
    existing = {str(row.get(column, "")).strip() for _, row in records} if column else set()
    pattern = re.compile(rf"^{re.escape(prefix)}-(\d+)$", re.IGNORECASE)
    matches = [pattern.fullmatch(value) for value in existing]
    max_number = max((int(match.group(1)) for match in matches if match), default=0)
    number = max_number + 1
    candidate = f"{prefix}-{number:0{width}d}"
    while candidate in existing:
        number += 1
        candidate = f"{prefix}-{number:0{width}d}"
    return candidate


class GoogleSheetsActionEngine:
    """Eksekutor deterministik seluruh tool bisnis terhadap Google Sheets API v4."""

    def __init__(
        self,
        *,
        business_id: str,
        spreadsheet_id: str,
        tools: list[ToolDefinition],
        sheets_client: GoogleSheetsClient,
        dry_run: bool = False,
        default_booking_status: str = "CONFIRMED",
        idempotency_key: str | None = None,
        current_local_datetime_iso: str | None = None,
        caller_role: str = "customer",
        schema_overview: dict[str, Any] | None = None,
        defer_write_tools: bool = False,
    ) -> None:
        self.business_id = business_id
        self.spreadsheet_id = spreadsheet_id
        self.tools_by_name = {t.tool_name: t for t in tools if t.enabled}
        self.sheets_client = sheets_client
        self.dry_run = dry_run
        self.default_booking_status = default_booking_status
        self.idempotency_key = idempotency_key
        self.current_local_datetime_iso = current_local_datetime_iso
        self.caller_role = caller_role
        self.schema_overview = schema_overview
        self.defer_write_tools = defer_write_tools

    async def _read_records(
        self,
        binding: dict[str, Any],
    ) -> tuple[list[str], list[tuple[int, dict[str, Any]]]]:
        """Membaca header & seluruh baris data beserta nomor baris 1-based Google Sheets."""
        sheet_name = binding["sheet_name"]
        header_idx = int(binding.get("header_row_index", 0))
        raw_rows = await self.sheets_client.read_sheet_values(self.spreadsheet_id, sheet_name)
        if len(raw_rows) <= header_idx:
            return [], []

        headers = [_normalize_header(c) for c in raw_rows[header_idx]]
        records: list[tuple[int, dict[str, Any]]] = []
        for offset, row in enumerate(raw_rows[header_idx + 1 :], start=header_idx + 2):
            if any(str(cell or "").strip() for cell in row):
                rec = {
                    headers[i]: (row[i] if i < len(row) else "")
                    for i in range(len(headers))
                    if headers[i]
                }
                records.append((offset, rec))
        return headers, records

    def _verify_required_headers(
        self,
        actual_headers: list[str],
        binding: dict[str, Any],
        required_canonical: list[str],
    ) -> str | None:
        """Pre-write header check: memastikan kolom penting masih ada sebelum operasi tulis."""
        actual_lower = {h.lower() for h in actual_headers if h}
        cols_map: dict[str, str] = binding.get("columns") or {}
        missing: list[str] = []
        for key in required_canonical:
            col_name = cols_map.get(key)
            if col_name and col_name.strip().lower() not in actual_lower:
                missing.append(col_name)
        if missing:
            return (
                f"Struktur sheet '{binding['sheet_name']}' berubah: kolom penting "
                f"{', '.join(missing)} tidak ditemukan. Mohon lakukan Sinkronkan Ulang di dashboard."
            )
        return None

    def _find_catalog_item(
        self,
        records: list[tuple[int, dict[str, Any]]],
        catalog_binding: dict[str, Any],
        query: str,
    ) -> dict[str, Any] | None:
        cols = catalog_binding.get("columns") or {}
        name_col = cols.get("item_name")
        id_col = cols.get("item_id")
        q = query.strip().lower()
        if not q:
            return None

        for _, rec in records:
            name_val = str(rec.get(name_col, "") if name_col else "").lower()
            id_val = str(rec.get(id_col, "") if id_col else "").lower()
            if q == id_val or q in name_val or any(
                tok in name_val for tok in q.split() if len(tok) >= 3
            ):
                return rec
        return None

    def _is_daily_pricing(self, catalog_binding: dict[str, Any], item: dict[str, Any]) -> bool:
        cols = catalog_binding.get("columns") or {}
        price_col_name = str(cols.get("unit_price", "")).lower()
        unit_val = str(item.get(cols.get("pricing_unit", ""), "")).lower()
        return "hari" in price_col_name or "hari" in unit_val or "day" in unit_val

    def _resolve_duration_and_multiplier(
        self,
        arguments: dict[str, Any],
        *,
        is_daily: bool,
    ) -> tuple[float, float]:
        """Menghitung (durasi_untuk_jadwal, pengali_harga) secara akurat untuk harian, per jam, & per kg."""
        qty = max(1.0, float(arguments["quantity"])) if arguments.get("quantity") not in (None, "") else 1.0
        dur_days = arguments.get("duration_days")
        dur_hours = arguments.get("duration_hours")

        if is_daily:
            if dur_days not in (None, ""):
                days = max(1.0, float(dur_days))
            elif dur_hours not in (None, ""):
                hours = float(dur_hours)
                days = max(1.0, float(math.ceil(hours / 24.0))) if hours >= 24 else 1.0
            else:
                days = 1.0
            return days, days * qty

        if dur_hours not in (None, ""):
            hours = max(1.0, float(dur_hours))
            return hours, hours * qty
        if dur_days not in (None, ""):
            days = max(1.0, float(dur_days))
            return days * 24.0, days * qty
        return qty, qty

    def _parse_interval(
        self,
        start_val: Any,
        duration_val: Any,
        is_daily: bool,
    ) -> tuple[datetime, datetime] | None:
        if not start_val:
            return None
        text = str(start_val).strip().replace(" ", "T")
        try:
            start_dt = datetime.fromisoformat(text)
            if start_dt.tzinfo is None:
                start_dt = start_dt.replace(tzinfo=DEFAULT_WIB)
        except ValueError:
            return None

        try:
            dur = max(1.0, float(duration_val) if duration_val not in (None, "") else 1.0)
        except (TypeError, ValueError):
            dur = 1.0
        delta = timedelta(days=dur) if is_daily else timedelta(hours=dur)
        return start_dt, start_dt + delta

    def _find_schedule_conflict(
        self,
        tx_records: list[tuple[int, dict[str, Any]]],
        tx_binding: dict[str, Any],
        item_id: str,
        item_name: str,
        req_start: str | None,
        req_duration: float,
        is_daily: bool,
    ) -> dict[str, Any] | None:
        req_interval = self._parse_interval(req_start, req_duration, is_daily)
        if req_interval is None:
            return None
        req_s, req_e = req_interval

        cols = tx_binding.get("columns") or {}
        id_col = cols.get("item_id")
        name_col = cols.get("item_name")
        start_col = cols.get("start_datetime")
        dur_col = cols.get("duration") or cols.get("quantity")
        status_col = cols.get("status")
        tx_id_col = cols.get("transaction_id")

        for _, row in tx_records:
            status_val = str(row.get(status_col, "") if status_col else "").strip().lower()
            if status_val in ("cancelled", "canceled", "dibatalkan", "selesai", "completed"):
                continue

            row_id = str(row.get(id_col, "") if id_col else "").strip().lower()
            row_name = str(row.get(name_col, "") if name_col else "").strip().lower()
            same_item = (item_id and row_id == item_id.lower()) or (
                item_name and row_name == item_name.lower()
            )
            if not same_item:
                continue

            ex_interval = self._parse_interval(
                row.get(start_col) if start_col else None,
                row.get(dur_col) if dur_col else 1,
                is_daily,
            )
            if ex_interval is None:
                continue
            ex_s, ex_e = ex_interval

            if req_s < ex_e and ex_s < req_e:
                return {
                    "conflicting_transaction_id": row.get(tx_id_col) if tx_id_col else "UNKNOWN",
                    "existing_start": ex_s.isoformat(),
                    "existing_end": ex_e.isoformat(),
                }
        return None

    def _build_idempotency_cache_key(self, tool_name: str, arguments: dict[str, Any]) -> str | None:
        if not self.idempotency_key:
            return None
        fingerprint = hashlib.sha256(
            json.dumps(
                {
                    "business_id": self.business_id,
                    "spreadsheet_id": self.spreadsheet_id,
                    "idempotency_key": self.idempotency_key,
                    "tool_name": tool_name,
                    "arguments": arguments,
                },
                sort_keys=True,
                ensure_ascii=False,
            ).encode("utf-8")
        ).hexdigest()
        return fingerprint

    def _get_cached_idempotent_result(self, cache_key: str | None) -> ToolExecutionResult | None:
        if not cache_key:
            return None
        entry = _IDEMPOTENCY_CACHE.get(cache_key)
        if entry is None:
            return None
        expires_at, result = entry
        if time.monotonic() > expires_at:
            _IDEMPOTENCY_CACHE.pop(cache_key, None)
            return None
        return result

    def _store_idempotent_result(self, cache_key: str | None, result: ToolExecutionResult) -> None:
        if cache_key and result.success and not self.dry_run:
            _IDEMPOTENCY_CACHE[cache_key] = (
                time.monotonic() + IDEMPOTENCY_TTL_SECONDS,
                result,
            )

    def _assemble_row_values(
        self,
        headers: list[str],
        row_dict: dict[str, Any],
        readonly_formula_cols: list[str],
    ) -> list[Any]:
        readonly_lower = {c.lower() for c in readonly_formula_cols}
        return [
            "" if h.lower() in readonly_lower else sanitize_cell_value(row_dict.get(h, ""))
            for h in headers
        ]

    async def execute(
        self,
        tool_call_id: str,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> ToolExecutionResult:
        """Menjalankan 1 business tool dengan error handling & transaksi terproteksi."""
        if tool_name in OWNER_ONLY_TOOL_NAMES:
            if self.caller_role != "owner":
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="OWNER_ACCESS_REQUIRED",
                    error_message="Akses data seluruh tab hanya tersedia untuk pemilik usaha terverifikasi.",
                )
            try:
                return await execute_owner_tool(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    arguments=arguments,
                    spreadsheet_id=self.spreadsheet_id,
                    sheets_client=self.sheets_client,
                    schema_overview=self.schema_overview,
                )
            except GoogleSheetsAPIError as exc:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="SHEETS_API_ERROR",
                    error_message=str(exc),
                )

        tool_def = self.tools_by_name.get(tool_name)
        if tool_def is None:
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=False,
                error_code="UNKNOWN_TOOL",
                error_message=f"Tool '{tool_name}' tidak aktif pada konfigurasi agent.",
            )

        try:
            if tool_def.action_type == "write":
                lock = _get_sheet_lock(self.business_id, self.spreadsheet_id)
                async with lock:
                    cache_key = self._build_idempotency_cache_key(tool_name, arguments)
                    cached = self._get_cached_idempotent_result(cache_key)
                    if cached is not None:
                        return cached.model_copy(update={"tool_call_id": tool_call_id})

                    result = await self._dispatch_tool(tool_call_id, tool_def, arguments)
                    self._store_idempotent_result(cache_key, result)
                    return result

            return await self._dispatch_tool(tool_call_id, tool_def, arguments)

        except GoogleSheetsAPIError as exc:
            logger.warning(
                "GoogleSheetsAPIError pada tool '%s' (spreadsheet=%s): %s",
                tool_name,
                self.spreadsheet_id,
                exc,
            )
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=False,
                error_code="SHEETS_UNAVAILABLE",
                error_message=str(exc),
            )

    async def _dispatch_tool(
        self,
        tool_call_id: str,
        tool_def: ToolDefinition,
        arguments: dict[str, Any],
    ) -> ToolExecutionResult:
        tool_name = tool_def.tool_name
        binding = tool_def.sheet_binding

        if tool_name == "get_product_information":
            cat = binding["catalog"]
            _, records = await self._read_records(cat)
            items = [r for _, r in records]
            query = str(arguments.get("query") or "").strip().lower()
            category_filter = str(arguments.get("category") or "").strip().lower()
            cat_col = (cat.get("columns") or {}).get("category")
            if query:
                items = [r for r in items if query in str(r).lower()]
            if category_filter and cat_col:
                items = [r for r in items if category_filter in str(r.get(cat_col, "")).lower()]
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={"items": items, "total": len(items)},
            )

        if tool_name == "get_rental_price":
            cat = binding["catalog"]
            _, records = await self._read_records(cat)
            item = self._find_catalog_item(records, cat, str(arguments.get("item_name") or ""))
            if not item:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="ITEM_NOT_FOUND",
                    error_message=f"Produk/unit '{arguments.get('item_name')}' tidak ditemukan.",
                )
            cols = cat.get("columns") or {}
            unit_price = parse_numeric_price(item.get(cols.get("unit_price", "")))
            pricing_unit = str(item.get(cols.get("pricing_unit", ""), "") or "")
            is_daily = self._is_daily_pricing(cat, item)
            _, multiplier = self._resolve_duration_and_multiplier(arguments, is_daily=is_daily)
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={
                    "item_name": item.get(cols.get("item_name", "")),
                    "unit_price": int(unit_price),
                    "pricing_unit": pricing_unit,
                    "multiplier": multiplier,
                    "estimated_total_price": int(unit_price * multiplier),
                    "currency": "IDR",
                },
            )

        if tool_name == "check_inventory":
            inv = binding["inventory"]
            _, records = await self._read_records(inv)
            items = [r for _, r in records]
            query = str(arguments.get("item_name") or "").strip().lower()
            if query:
                items = [r for r in items if query in str(r).lower()]
            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={"items": items, "total": len(items)},
            )

        if tool_name == "check_availability":
            cat = binding["catalog"]
            _, cat_records = await self._read_records(cat)
            item = self._find_catalog_item(cat_records, cat, str(arguments.get("item_name") or ""))
            if not item:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="ITEM_NOT_FOUND",
                    error_message=f"Unit '{arguments.get('item_name')}' tidak ditemukan di katalog.",
                )
            cols = cat.get("columns") or {}
            item_id = str(item.get(cols.get("item_id", ""), ""))
            item_name = str(item.get(cols.get("item_name", ""), ""))
            status_val = str(item.get(cols.get("status", ""), "Tersedia"))
            unit_price = int(parse_numeric_price(item.get(cols.get("unit_price", ""))))

            if status_val.strip().lower() in ("maintenance", "rusak", "tidak tersedia", "nonaktif"):
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=True,
                    data={
                        "available": False,
                        "item_name": item_name,
                        "status": status_val,
                        "reason": f"Unit sedang berstatus '{status_val}'.",
                    },
                )

            if "transactions" in binding:
                _, tx_records = await self._read_records(binding["transactions"])
                is_daily = self._is_daily_pricing(cat, item)
                dur, _ = self._resolve_duration_and_multiplier(arguments, is_daily=is_daily)
                conflict = self._find_schedule_conflict(
                    tx_records,
                    binding["transactions"],
                    item_id,
                    item_name,
                    arguments.get("start_datetime_iso"),
                    dur,
                    is_daily,
                )
                if conflict:
                    return ToolExecutionResult(
                        tool_call_id=tool_call_id,
                        tool_name=tool_name,
                        success=True,
                        data={
                            "available": False,
                            "item_name": item_name,
                            "reason": "Jadwal bentrok dengan pesanan lain yang sudah tercatat.",
                            "conflict": conflict,
                        },
                    )

            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={
                    "available": True,
                    "item_id": item_id,
                    "item_name": item_name,
                    "unit_price": unit_price,
                    "status": status_val,
                },
            )

        if tool_name == "register_customer":
            cust_b = binding["customers"]
            headers, existing = await self._read_records(cust_b)
            drift_err = self._verify_required_headers(
                headers, cust_b, ["customer_name", "customer_phone"]
            )
            if drift_err:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="SCHEMA_DRIFT_DETECTED",
                    error_message=drift_err,
                )

            cust_cols = cust_b.get("columns") or {}
            new_cust_id = _next_prefixed_id(existing, cust_cols.get("customer_id", ""), "CUST", 3)
            row_dict: dict[str, Any] = {}
            if cust_cols.get("customer_id"):
                row_dict[cust_cols["customer_id"]] = new_cust_id
            if cust_cols.get("customer_name"):
                row_dict[cust_cols["customer_name"]] = arguments.get("customer_name", "")
            if cust_cols.get("customer_phone"):
                row_dict[cust_cols["customer_phone"]] = arguments.get("customer_phone", "")
            if cust_cols.get("notes"):
                row_dict[cust_cols["notes"]] = "Terdaftar otomatis via BPAI Agent"

            if not self.dry_run:
                row_values = self._assemble_row_values(
                    headers, row_dict, cust_b.get("readonly_formula_columns") or []
                )
                await self.sheets_client.insert_row_below_header(
                    self.spreadsheet_id, int(cust_b["sheet_id"]),
                    int(cust_b.get("header_row_index", 0)), row_values,
                )

            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={
                    "customer_id": new_cust_id,
                    "customer_name": arguments.get("customer_name"),
                    "dry_run": self.dry_run,
                    "preview_row": row_dict,
                },
            )

        if tool_name == "create_booking":
            tx_b = binding["transactions"]
            cat_b = binding.get("catalog")
            if not cat_b:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="MISSING_CATALOG",
                    error_message="Worksheet katalog dibutuhkan untuk memvalidasi harga resmi.",
                )

            _, cat_records = await self._read_records(cat_b)
            item = self._find_catalog_item(cat_records, cat_b, str(arguments.get("item_name") or ""))
            if not item:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="ITEM_NOT_FOUND",
                    error_message=f"Produk/unit '{arguments.get('item_name')}' tidak ditemukan.",
                )

            cat_cols = cat_b.get("columns") or {}
            item_id = str(item.get(cat_cols.get("item_id", ""), ""))
            item_name = str(item.get(cat_cols.get("item_name", ""), ""))
            status_val = str(item.get(cat_cols.get("status", ""), "Tersedia"))
            unit_price = parse_numeric_price(item.get(cat_cols.get("unit_price", "")))

            if status_val.strip().lower() in ("maintenance", "rusak", "tidak tersedia", "nonaktif"):
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="UNIT_UNAVAILABLE",
                    error_message=f"Unit '{item_name}' sedang berstatus '{status_val}'.",
                )

            tx_headers, tx_records = await self._read_records(tx_b)
            drift_err = self._verify_required_headers(
                tx_headers, tx_b, ["transaction_id", "item_id", "status"]
            )
            if drift_err:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="SCHEMA_DRIFT_DETECTED",
                    error_message=drift_err,
                )

            is_daily = self._is_daily_pricing(cat_b, item)
            dur, billing_multiplier = self._resolve_duration_and_multiplier(arguments, is_daily=is_daily)
            start_iso = (
                arguments.get("start_datetime_iso")
                or self.current_local_datetime_iso
                or datetime.now(DEFAULT_WIB).isoformat(timespec="seconds")
            )

            conflict = self._find_schedule_conflict(
                tx_records, tx_b, item_id, item_name, start_iso, dur, is_daily
            )
            if conflict:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="DOUBLE_BOOKING_CONFLICT",
                    error_message=(
                        f"Jadwal {item_name} bentrok dengan transaksi "
                        f"{conflict['conflicting_transaction_id']} "
                        f"({conflict['existing_start']} s/d {conflict['existing_end']})."
                    ),
                )

            # Harga 100% dihitung secara deterministik dari Google Sheets!
            total_price = int(unit_price * billing_multiplier)
            new_tx_id = _next_prefixed_id(tx_records, (tx_b.get("columns") or {}).get("transaction_id", ""), "RENT", 4)

            # Daftarkan pelanggan otomatis ke tab Pelanggan jika belum ada
            customer_id = ""
            if "customers" in binding:
                cust_b = binding["customers"]
                cust_headers, cust_records = await self._read_records(cust_b)
                cust_cols = cust_b.get("columns") or {}
                phone_col = cust_cols.get("customer_phone", "")
                id_c_col = cust_cols.get("customer_id", "")
                req_phone = str(arguments.get("customer_phone") or "").strip()

                existing_cust = next(
                    (
                        rec
                        for _, rec in cust_records
                        if phone_col and str(rec.get(phone_col, "")).strip() == req_phone and req_phone
                    ),
                    None,
                )
                if existing_cust and id_c_col:
                    customer_id = str(existing_cust.get(id_c_col, ""))
                else:
                    customer_id = _next_prefixed_id(cust_records, id_c_col, "CUST", 3)
                    cust_row: dict[str, Any] = {}
                    if id_c_col:
                        cust_row[id_c_col] = customer_id
                    if cust_cols.get("customer_name"):
                        cust_row[cust_cols["customer_name"]] = arguments.get("customer_name", "")
                    if phone_col:
                        cust_row[phone_col] = req_phone
                    if not self.dry_run and cust_headers:
                        await self.sheets_client.insert_row_below_header(
                            self.spreadsheet_id, int(cust_b["sheet_id"]),
                            int(cust_b.get("header_row_index", 0)),
                            self._assemble_row_values(
                                cust_headers,
                                cust_row,
                                cust_b.get("readonly_formula_columns") or [],
                            ),
                        )

            tx_cols = tx_b.get("columns") or {}
            clean_dur: int | float = int(dur) if dur.is_integer() else dur
            tx_row: dict[str, Any] = {}
            canonical_values = {
                "transaction_id": new_tx_id,
                "item_id": item_id,
                "item_name": item_name,
                "customer_id": customer_id,
                "customer_name": arguments.get("customer_name", ""),
                "customer_phone": arguments.get("customer_phone", ""),
                "start_datetime": start_iso,
                "duration": clean_dur,
                "quantity": clean_dur,
                "total_price": total_price,
                "status": self.default_booking_status,
                "notes": arguments.get("notes") or "Booking via BPAI Agent",
                "created_at": self.current_local_datetime_iso or start_iso,
            }
            for canonical_key, val in canonical_values.items():
                actual_col = tx_cols.get(canonical_key)
                if actual_col:
                    tx_row[actual_col] = val

            if not self.dry_run:
                row_values = self._assemble_row_values(
                    tx_headers, tx_row, tx_b.get("readonly_formula_columns") or []
                )
                await self.sheets_client.insert_row_below_header(
                    self.spreadsheet_id, int(tx_b["sheet_id"]),
                    int(tx_b.get("header_row_index", 0)), row_values,
                )

            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={
                    "transaction_id": new_tx_id,
                    "item_id": item_id,
                    "item_name": item_name,
                    "customer_name": arguments.get("customer_name"),
                    "start_datetime": start_iso,
                    "duration": clean_dur,
                    "total_price": total_price,
                    "currency": "IDR",
                    "status": self.default_booking_status,
                    "dry_run": self.dry_run,
                    "preview_row": tx_row,
                },
            )

        if tool_name == "get_booking_status":
            tx_b = binding["transactions"]
            tx_cols = tx_b.get("columns") or {}
            _, records = await self._read_records(tx_b)
            tx_id = str(arguments.get("transaction_id") or "").strip().lower()
            phone_last4 = str(arguments.get("customer_phone_last4") or "").strip()
            id_col = tx_cols.get("transaction_id", "")
            phone_col = tx_cols.get("customer_phone", "")

            if self.caller_role == "customer" and (
                not re.fullmatch(r"\d{4}", phone_last4) or not phone_col
            ):
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="OWNERSHIP_VERIFICATION_REQUIRED",
                    error_message="Sebutkan 4 digit terakhir nomor HP pesanan untuk memeriksa status.",
                )

            for _, row in records:
                if str(row.get(id_col, "")).strip().lower() == tx_id:
                    stored_phone = re.sub(r"\D", "", str(row.get(phone_col, "")))
                    if self.caller_role == "customer" and (not stored_phone or not stored_phone.endswith(phone_last4)):
                        return ToolExecutionResult(
                            tool_call_id=tool_call_id,
                            tool_name=tool_name,
                            success=False,
                            error_code="PRIVACY_MISMATCH",
                            error_message="4 digit terakhir nomor HP tidak cocok dengan pemilik transaksi.",
                        )
                    safe_row = row if self.caller_role == "owner" else {
                        label: row.get(column, "") for label, column in {
                            "transaction_id": id_col,
                            "item_name": tx_cols.get("item_name", ""),
                            "start_datetime": tx_cols.get("start_datetime", ""),
                            "status": tx_cols.get("status", ""),
                        }.items() if column
                    }
                    return ToolExecutionResult(
                        tool_call_id=tool_call_id,
                        tool_name=tool_name,
                        success=True,
                        data={"transaction": safe_row},
                    )

            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=False,
                error_code="TRANSACTION_NOT_FOUND",
                error_message=f"Transaksi '{arguments.get('transaction_id')}' tidak ditemukan.",
            )

        if tool_name in ("cancel_booking", "update_booking"):
            tx_b = binding["transactions"]
            tx_cols = tx_b.get("columns") or {}
            headers, records = await self._read_records(tx_b)
            drift_err = self._verify_required_headers(
                headers, tx_b, ["transaction_id", "status"]
            )
            if drift_err:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="SCHEMA_DRIFT_DETECTED",
                    error_message=drift_err,
                )

            id_col = tx_cols.get("transaction_id", "")
            status_col = tx_cols.get("status", "")
            phone_col = tx_cols.get("customer_phone", "")
            tx_id = str(arguments.get("transaction_id") or "").strip()
            phone_last4 = str(arguments.get("customer_phone_last4") or "").strip()

            target_row_num: int | None = None
            target_row: dict[str, Any] | None = None
            for row_num, row in records:
                if str(row.get(id_col, "")).strip().lower() == tx_id.lower():
                    target_row_num = row_num
                    target_row = row
                    break

            if target_row_num is None or target_row is None:
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="TRANSACTION_NOT_FOUND",
                    error_message=f"Transaksi '{tx_id}' tidak ditemukan.",
                )

            stored_phone = re.sub(r"\D", "", str(target_row.get(phone_col, "")))
            if phone_last4 and stored_phone and not stored_phone.endswith(phone_last4):
                return ToolExecutionResult(
                    tool_call_id=tool_call_id,
                    tool_name=tool_name,
                    success=False,
                    error_code="PRIVACY_MISMATCH",
                    error_message="4 digit terakhir nomor HP tidak cocok dengan pemilik transaksi.",
                )

            new_status = (
                "CANCELLED"
                if tool_name == "cancel_booking"
                else str(arguments.get("new_status") or target_row.get(status_col) or "UPDATED")
            )

            updates_applied: dict[str, Any] = {}
            readonly_lower = {c.lower() for c in (tx_b.get("readonly_formula_columns") or [])}

            async def _update_field(col_name: str, new_val: Any) -> None:
                if not col_name or col_name.lower() in readonly_lower:
                    return
                if col_name in headers:
                    col_idx = headers.index(col_name)
                    if not self.dry_run:
                        await self.sheets_client.update_cell(
                            self.spreadsheet_id,
                            tx_b["sheet_name"],
                            target_row_num,
                            col_idx,
                            sanitize_cell_value(new_val),
                        )
                    updates_applied[col_name] = new_val

            await _update_field(status_col, new_status)
            if tool_name == "update_booking":
                if arguments.get("new_start_datetime_iso") and tx_cols.get("start_datetime"):
                    await _update_field(tx_cols["start_datetime"], arguments["new_start_datetime_iso"])
                if arguments.get("new_duration_hours") and tx_cols.get("duration"):
                    await _update_field(tx_cols["duration"], arguments["new_duration_hours"])
                if arguments.get("notes") and tx_cols.get("notes"):
                    await _update_field(tx_cols["notes"], arguments["notes"])

            return ToolExecutionResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                success=True,
                data={
                    "transaction_id": tx_id,
                    "status": new_status,
                    "updated_fields": updates_applied,
                    "dry_run": self.dry_run,
                },
            )

        return ToolExecutionResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            success=False,
            error_code="UNSUPPORTED_TOOL",
            error_message=f"Tool '{tool_name}' belum didukung oleh Action Engine.",
        )
