"""Dynamic Tool Registry: mengubah Approved Schema + Capabilities menjadi ToolDefinition.

Prinsip keamanan & universalitas:
1. Tool hanya diaktifkan jika didukung oleh worksheet & kolom pada Approved Schema.
2. Setiap tool menyertakan `sheet_binding` ke nama tab & nama kolom ASLI bisnis tersebut
   (serta daftar `readonly_formula_columns` agar kolom rumus tidak pernah tertimpa).
3. Tool mutasi data (`create_booking`, `cancel_booking`) wajib `requires_confirmation=True`.
4. `create_booking` SENGAJA tidak menerima input `total_price` dari LLM agar harga 100%
   dihitung dan divalidasi secara deterministik oleh backend dari Google Sheets.
"""

from typing import Any

from app.contracts.agent import (
    ApprovedSchemaInput,
    CompileAgentRequest,
    CustomerRequirements,
    ToolDefinition,
)
from app.contracts.spreadsheet import CanonicalField, WorksheetMapping, WorksheetRole

CATALOG_ROLES = (WorksheetRole.INVENTORY, WorksheetRole.SERVICES, WorksheetRole.PRICING)

SUPPORTED_CAPABILITIES = {
    "get_product_information",
    "get_rental_price",
    "check_availability",
    "check_inventory",
    "register_customer",
    "create_booking",
    "update_booking",
    "get_booking_status",
    "cancel_booking",
}


def _find_worksheet(
    schema: ApprovedSchemaInput,
    roles: tuple[WorksheetRole, ...],
) -> WorksheetMapping | None:
    for role in roles:
        for ws in schema.worksheets:
            if ws.role == role:
                return ws
    return None


def _extract_sheet_binding(
    ws: WorksheetMapping,
    wanted_fields: list[CanonicalField],
) -> dict[str, Any]:
    """Memetakan CanonicalField -> nama kolom asli pada worksheet yang telah disetujui."""
    field_map: dict[str, str] = {}
    formula_cols: list[str] = []

    for col in ws.columns:
        if col.is_formula_suspected:
            formula_cols.append(col.original_name)
        if col.canonical_field in wanted_fields and col.canonical_field.value not in field_map:
            field_map[col.canonical_field.value] = col.original_name

    return {
        "sheet_name": ws.sheet_name,
        "sheet_id": ws.sheet_id,
        "header_row_index": ws.header_row_index,
        "primary_key_column": ws.primary_key_column,
        "columns": field_map,
        "readonly_formula_columns": formula_cols,
    }


def _customer_properties(req: CustomerRequirements) -> tuple[dict[str, Any], list[str]]:
    """Menyusun properti JSON Schema untuk data pelanggan berdasarkan aturan pemilik bisnis."""
    props: dict[str, Any] = {}
    required: list[str] = []

    if req.require_name:
        props["customer_name"] = {
            "type": "string",
            "description": "Nama lengkap pelanggan.",
        }
        required.append("customer_name")
    else:
        props["customer_name"] = {
            "type": "string",
            "description": "Nama pelanggan (opsional).",
        }

    if req.require_phone:
        props["customer_phone"] = {
            "type": "string",
            "description": "Nomor telepon atau WhatsApp pelanggan yang aktif.",
        }
        required.append("customer_phone")
    else:
        props["customer_phone"] = {
            "type": "string",
            "description": "Nomor telepon pelanggan (opsional).",
        }

    for extra_field in req.additional_required_fields:
        clean_key = extra_field.strip().lower().replace(" ", "_")
        if clean_key and clean_key not in props:
            props[clean_key] = {
                "type": "string",
                "description": f"Informasi wajib tambahan dari pelanggan: {extra_field}.",
            }
            required.append(clean_key)

    return props, required


def build_agent_tools(
    request: CompileAgentRequest,
) -> tuple[list[ToolDefinition], list[str]]:
    """Membangun daftar ToolDefinition tervalidasi beserta daftar warning jika ada kendala."""
    schema = request.approved_schema
    cust_req = request.customer_requirements

    catalog_ws = _find_worksheet(schema, CATALOG_ROLES)
    inventory_ws = _find_worksheet(schema, (WorksheetRole.INVENTORY,))
    customers_ws = _find_worksheet(schema, (WorksheetRole.CUSTOMERS,))
    tx_ws = _find_worksheet(schema, (WorksheetRole.TRANSACTIONS,))
    schedule_ws = _find_worksheet(schema, (WorksheetRole.SCHEDULE,))

    tools: list[ToolDefinition] = []
    warnings: list[str] = []

    for capability in dict.fromkeys(request.enabled_capabilities):
        if capability not in SUPPORTED_CAPABILITIES:
            warnings.append(
                f"Capability '{capability}' tidak dikenali oleh sistem dan dilewati."
            )
            continue

        if capability == "get_product_information":
            if catalog_ws is None:
                warnings.append(
                    "Capability 'get_product_information' tidak diaktifkan karena belum ada "
                    "worksheet katalog (inventory/services/pricing) pada Approved Schema."
                )
                continue
            tools.append(
                ToolDefinition(
                    tool_name="get_product_information",
                    action_type="read",
                    description=(
                        "Mengambil daftar atau informasi produk, unit, maupun layanan yang tersedia "
                        "dari database bisnis."
                    ),
                    ui_summary=f"Baca katalog dari sheet {catalog_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "query": {
                                "type": "string",
                                "description": "Kata kunci nama produk/unit/layanan (kosongkan untuk daftar semua).",
                            },
                            "category": {
                                "type": "string",
                                "description": "Filter kategori (opsional).",
                            },
                        },
                        "required": [],
                    },
                    requires_confirmation=False,
                    sheet_binding={
                        "catalog": _extract_sheet_binding(
                            catalog_ws,
                            [
                                CanonicalField.ITEM_ID,
                                CanonicalField.ITEM_NAME,
                                CanonicalField.CATEGORY,
                                CanonicalField.UNIT_PRICE,
                                CanonicalField.PRICING_UNIT,
                                CanonicalField.STOCK_QTY,
                                CanonicalField.STATUS,
                                CanonicalField.NOTES,
                            ],
                        )
                    },
                )
            )

        elif capability == "get_rental_price":
            if catalog_ws is None:
                warnings.append(
                    "Capability 'get_rental_price' tidak diaktifkan karena worksheet katalog belum ada."
                )
                continue
            binding = _extract_sheet_binding(
                catalog_ws,
                [
                    CanonicalField.ITEM_ID,
                    CanonicalField.ITEM_NAME,
                    CanonicalField.UNIT_PRICE,
                    CanonicalField.PRICING_UNIT,
                ],
            )
            if CanonicalField.UNIT_PRICE.value not in binding["columns"]:
                warnings.append(
                    "Capability 'get_rental_price' tidak diaktifkan karena belum ada kolom "
                    "yang dipetakan sebagai 'unit_price' (harga/tarif)."
                )
                continue
            tools.append(
                ToolDefinition(
                    tool_name="get_rental_price",
                    action_type="read",
                    description=(
                        "Menghitung dan mengambil harga resmi produk/layanan/sewa dari database bisnis. "
                        "Gunakan tool ini sebelum menyebutkan estimasi harga ke pelanggan."
                    ),
                    ui_summary=f"Cek tarif resmi dari sheet {catalog_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "item_name": {
                                "type": "string",
                                "description": "Nama produk, unit, atau layanan yang ditanyakan.",
                            },
                            "duration_hours": {
                                "type": "number",
                                "description": "Durasi sewa dalam jam (untuk bisnis sewa per jam seperti rental PS).",
                            },
                            "duration_days": {
                                "type": "number",
                                "description": "Durasi sewa dalam hari (untuk bisnis sewa per hari seperti rental motor).",
                            },
                            "quantity": {
                                "type": "number",
                                "description": "Jumlah unit atau berat (kg/pcs), default 1.",
                            },
                        },
                        "required": ["item_name"],
                    },
                    requires_confirmation=False,
                    sheet_binding={"catalog": binding},
                )
            )

        elif capability == "check_availability":
            target_ws = catalog_ws or schedule_ws
            if target_ws is None:
                warnings.append(
                    "Capability 'check_availability' tidak diaktifkan karena belum ada "
                    "worksheet inventaris, layanan, atau jadwal."
                )
                continue
            sheet_binding: dict[str, Any] = {
                "catalog": _extract_sheet_binding(
                    target_ws,
                    [
                        CanonicalField.ITEM_ID,
                        CanonicalField.ITEM_NAME,
                        CanonicalField.UNIT_PRICE,
                        CanonicalField.STOCK_QTY,
                        CanonicalField.STATUS,
                    ],
                )
            }
            if tx_ws is not None:
                sheet_binding["transactions"] = _extract_sheet_binding(
                    tx_ws,
                    [
                        CanonicalField.TRANSACTION_ID,
                        CanonicalField.ITEM_ID,
                        CanonicalField.ITEM_NAME,
                        CanonicalField.START_DATETIME,
                        CanonicalField.END_DATETIME,
                        CanonicalField.DURATION,
                        CanonicalField.STATUS,
                    ],
                )
            avail_summary = (
                f"Baca dari sheet {target_ws.sheet_name} dan {tx_ws.sheet_name}"
                if tx_ws is not None
                else f"Baca dari sheet {target_ws.sheet_name}"
            )
            tools.append(
                ToolDefinition(
                    tool_name="check_availability",
                    action_type="read",
                    description=(
                        "Mengecek ketersediaan unit, stok, atau slot jadwal secara akurat "
                        "(termasuk cek bentrok jadwal jika tersedia)."
                    ),
                    ui_summary=avail_summary,
                    input_schema={
                        "type": "object",
                        "properties": {
                            "item_name": {
                                "type": "string",
                                "description": "Nama unit/produk/layanan yang ingin dicek.",
                            },
                            "start_datetime_iso": {
                                "type": "string",
                                "description": "Tanggal & jam mulai dalam format ISO-8601 (mis. 2026-12-22T14:00:00+07:00).",
                            },
                            "duration_hours": {
                                "type": "number",
                                "description": "Lama durasi dalam jam (untuk sewa per jam).",
                            },
                            "duration_days": {
                                "type": "number",
                                "description": "Lama durasi dalam hari (untuk sewa harian seperti rental motor).",
                            },
                            "quantity": {
                                "type": "number",
                                "description": "Jumlah unit/kg yang dibutuhkan (default 1).",
                            },
                        },
                        "required": ["item_name"],
                    },
                    requires_confirmation=False,
                    sheet_binding=sheet_binding,
                )
            )

        elif capability == "check_inventory":
            if inventory_ws is None:
                warnings.append(
                    "Capability 'check_inventory' tidak diaktifkan karena belum ada worksheet 'inventory'."
                )
                continue
            tools.append(
                ToolDefinition(
                    tool_name="check_inventory",
                    action_type="read",
                    description="Mengecek daftar dan jumlah stok barang/unit yang tersedia saat ini.",
                    ui_summary=f"Cek stok dari sheet {inventory_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "item_name": {
                                "type": "string",
                                "description": "Nama barang/unit spesifik (kosongkan untuk melihat ringkasan stok).",
                            }
                        },
                        "required": [],
                    },
                    requires_confirmation=False,
                    sheet_binding={
                        "inventory": _extract_sheet_binding(
                            inventory_ws,
                            [
                                CanonicalField.ITEM_ID,
                                CanonicalField.ITEM_NAME,
                                CanonicalField.STOCK_QTY,
                                CanonicalField.STATUS,
                            ],
                        )
                    },
                )
            )

        elif capability == "register_customer":
            if customers_ws is None:
                warnings.append(
                    "Capability 'register_customer' tidak diaktifkan karena belum ada worksheet 'customers'."
                )
                continue
            cust_props, cust_required = _customer_properties(cust_req)
            tools.append(
                ToolDefinition(
                    tool_name="register_customer",
                    action_type="write",
                    description="Mendaftarkan data pelanggan baru ke database pelanggan bisnis.",
                    ui_summary=f"Tambah data member ke sheet {customers_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": cust_props,
                        "required": cust_required,
                    },
                    requires_confirmation=False,
                    sheet_binding={
                        "customers": _extract_sheet_binding(
                            customers_ws,
                            [
                                CanonicalField.CUSTOMER_ID,
                                CanonicalField.CUSTOMER_NAME,
                                CanonicalField.CUSTOMER_PHONE,
                                CanonicalField.NOTES,
                                CanonicalField.CREATED_AT,
                            ],
                        )
                    },
                )
            )

        elif capability == "create_booking":
            if tx_ws is None:
                warnings.append(
                    "Capability 'create_booking' tidak diaktifkan karena belum ada worksheet "
                    "dengan peran 'transactions' pada Approved Schema."
                )
                continue

            cust_props, cust_required = _customer_properties(cust_req)
            booking_props: dict[str, Any] = {
                "item_name": {
                    "type": "string",
                    "description": "Nama produk, unit, atau layanan yang dipesan.",
                },
                "start_datetime_iso": {
                    "type": "string",
                    "description": "Waktu mulai booking/pesanan dalam ISO-8601 sesuai timezone bisnis.",
                },
                "duration_hours": {
                    "type": "number",
                    "description": "Durasi sewa dalam jam (jika bisnis berbasis per jam).",
                },
                "duration_days": {
                    "type": "number",
                    "description": "Durasi sewa dalam hari (jika bisnis berbasis harian seperti rental motor).",
                },
                "quantity": {
                    "type": "number",
                    "description": "Jumlah unit/pesanan/berat (default 1).",
                },
                **cust_props,
                "notes": {
                    "type": "string",
                    "description": "Catatan tambahan dari pelanggan (opsional).",
                },
                "customer_confirmed": {
                    "type": "boolean",
                    "description": (
                        "Wajib true HANYA setelah pelanggan menyetujui ringkasan pesanan secara eksplisit."
                    ),
                },
            }
            booking_required = list(
                dict.fromkeys(["item_name", *cust_required, "customer_confirmed"])
            )

            tx_binding: dict[str, Any] = {
                "transactions": _extract_sheet_binding(
                    tx_ws,
                    [
                        CanonicalField.TRANSACTION_ID,
                        CanonicalField.ITEM_ID,
                        CanonicalField.ITEM_NAME,
                        CanonicalField.CUSTOMER_ID,
                        CanonicalField.CUSTOMER_NAME,
                        CanonicalField.CUSTOMER_PHONE,
                        CanonicalField.START_DATETIME,
                        CanonicalField.END_DATETIME,
                        CanonicalField.DURATION,
                        CanonicalField.QUANTITY,
                        CanonicalField.TOTAL_PRICE,
                        CanonicalField.STATUS,
                        CanonicalField.NOTES,
                        CanonicalField.CREATED_AT,
                    ],
                )
            }
            if catalog_ws is not None:
                tx_binding["catalog"] = _extract_sheet_binding(
                    catalog_ws,
                    [
                        CanonicalField.ITEM_ID,
                        CanonicalField.ITEM_NAME,
                        CanonicalField.UNIT_PRICE,
                        CanonicalField.PRICING_UNIT,
                        CanonicalField.STOCK_QTY,
                        CanonicalField.STATUS,
                    ],
                )
            else:
                warnings.append(
                    "Worksheet katalog tidak ditemukan; pastikan backend tetap memvalidasi harga "
                    "sebelum menyimpan transaksi 'create_booking'."
                )
            if customers_ws is not None:
                tx_binding["customers"] = _extract_sheet_binding(
                    customers_ws,
                    [
                        CanonicalField.CUSTOMER_ID,
                        CanonicalField.CUSTOMER_NAME,
                        CanonicalField.CUSTOMER_PHONE,
                    ],
                )

            create_summary = (
                f"Tambah baris ke sheet {tx_ws.sheet_name} dan {customers_ws.sheet_name}"
                if customers_ws is not None
                else f"Tambah baris ke sheet {tx_ws.sheet_name}"
            )
            tools.append(
                ToolDefinition(
                    tool_name="create_booking",
                    action_type="write",
                    description=(
                        "Membuat pesanan atau booking resmi di database bisnis. "
                        "HANYA boleh dipanggil setelah semua data pelanggan lengkap DAN pelanggan "
                        "sudah mengonfirmasi detail pesanan. Harga dihitung otomatis oleh backend."
                    ),
                    ui_summary=create_summary,
                    input_schema={
                        "type": "object",
                        "properties": booking_props,
                        "required": booking_required,
                    },
                    requires_confirmation=True,
                    sheet_binding=tx_binding,
                )
            )

        elif capability == "update_booking":
            if tx_ws is None:
                warnings.append(
                    "Capability 'update_booking' tidak diaktifkan karena belum ada worksheet 'transactions'."
                )
                continue
            tx_update_binding = _extract_sheet_binding(
                tx_ws,
                [
                    CanonicalField.TRANSACTION_ID,
                    CanonicalField.CUSTOMER_PHONE,
                    CanonicalField.START_DATETIME,
                    CanonicalField.DURATION,
                    CanonicalField.STATUS,
                    CanonicalField.NOTES,
                ],
            )
            status_col_name = tx_update_binding["columns"].get("status", "status")
            tools.append(
                ToolDefinition(
                    tool_name="update_booking",
                    action_type="write",
                    description=(
                        "Memperbarui status, jadwal, atau catatan pesanan yang sudah ada "
                        "setelah pelanggan mengonfirmasi perubahan."
                    ),
                    ui_summary=f"Perbarui kolom {status_col_name} di sheet {tx_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "transaction_id": {
                                "type": "string",
                                "description": "ID transaksi yang ingin diperbarui.",
                            },
                            "customer_phone_last4": {
                                "type": "string",
                                "description": "4 digit terakhir nomor HP pelanggan untuk verifikasi.",
                            },
                            "new_status": {
                                "type": "string",
                                "description": "Status baru pesanan jika ingin diubah (opsional).",
                            },
                            "new_start_datetime_iso": {
                                "type": "string",
                                "description": "Jadwal mulai baru dalam ISO-8601 (opsional).",
                            },
                            "new_duration_hours": {
                                "type": "number",
                                "description": "Durasi baru (opsional).",
                            },
                            "notes": {
                                "type": "string",
                                "description": "Catatan pembaruan (opsional).",
                            },
                            "customer_confirmed": {
                                "type": "boolean",
                                "description": "Wajib true setelah pelanggan menyetujui perubahan.",
                            },
                        },
                        "required": ["transaction_id", "customer_confirmed"],
                    },
                    requires_confirmation=True,
                    sheet_binding={"transactions": tx_update_binding},
                )
            )

        elif capability == "get_booking_status":
            if tx_ws is None:
                warnings.append(
                    "Capability 'get_booking_status' tidak diaktifkan karena belum ada worksheet 'transactions'."
                )
                continue
            tools.append(
                ToolDefinition(
                    tool_name="get_booking_status",
                    action_type="read",
                    description=(
                        "Mengecek status pesanan/penyewaan berdasarkan kode transaksi. "
                        "Sertakan 4 digit terakhir nomor HP pelanggan untuk verifikasi privasi."
                    ),
                    ui_summary=f"Cek status transaksi di sheet {tx_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "transaction_id": {
                                "type": "string",
                                "description": "ID transaksi atau kode booking (mis. RENT-0001).",
                            },
                            "customer_phone_last4": {
                                "type": "string",
                                "description": "4 digit terakhir nomor HP pelanggan untuk verifikasi kepemilikan.",
                            },
                        },
                        "required": ["transaction_id", "customer_phone_last4"],
                    },
                    requires_confirmation=False,
                    sheet_binding={
                        "transactions": _extract_sheet_binding(
                            tx_ws,
                            [
                                CanonicalField.TRANSACTION_ID,
                                CanonicalField.ITEM_NAME,
                                CanonicalField.CUSTOMER_PHONE,
                                CanonicalField.START_DATETIME,
                                CanonicalField.TOTAL_PRICE,
                                CanonicalField.STATUS,
                            ],
                        )
                    },
                )
            )

        elif capability == "cancel_booking":
            if tx_ws is None:
                warnings.append(
                    "Capability 'cancel_booking' tidak diaktifkan karena belum ada worksheet 'transactions'."
                )
                continue
            tx_cancel_binding = _extract_sheet_binding(
                tx_ws,
                [
                    CanonicalField.TRANSACTION_ID,
                    CanonicalField.CUSTOMER_PHONE,
                    CanonicalField.STATUS,
                    CanonicalField.NOTES,
                ],
            )
            status_col_name = tx_cancel_binding["columns"].get("status", "status")
            tools.append(
                ToolDefinition(
                    tool_name="cancel_booking",
                    action_type="write",
                    description=(
                        "Membatalkan pesanan berdasarkan ID transaksi setelah pelanggan mengonfirmasi pembatalan."
                    ),
                    ui_summary=f"Perbarui kolom {status_col_name} di sheet {tx_ws.sheet_name}",
                    input_schema={
                        "type": "object",
                        "properties": {
                            "transaction_id": {
                                "type": "string",
                                "description": "ID transaksi yang ingin dibatalkan.",
                            },
                            "customer_phone_last4": {
                                "type": "string",
                                "description": "4 digit terakhir nomor HP pelanggan untuk verifikasi.",
                            },
                            "reason": {
                                "type": "string",
                                "description": "Alasan pembatalan dari pelanggan.",
                            },
                            "customer_confirmed": {
                                "type": "boolean",
                                "description": "Wajib true setelah pelanggan menyetujui pembatalan.",
                            },
                        },
                        "required": ["transaction_id", "customer_confirmed"],
                    },
                    requires_confirmation=True,
                    sheet_binding={"transactions": tx_cancel_binding},
                )
            )

    # Tool eskalasi manusia selalu disertakan agar AI bisa menyerahkan chat ke admin saat dibutuhkan
    tools.append(
        ToolDefinition(
            tool_name="escalate_to_human",
            action_type="read",
            description=(
                "Meneruskan percakapan ke admin manusia/pemilik usaha saat pelanggan komplain, "
                "meminta negosiasi di luar aturan, mengirim bukti transfer manual, atau meminta bicara ke admin."
            ),
            ui_summary="Teruskan percakapan ke admin manusia",
            input_schema={
                "type": "object",
                "properties": {
                    "reason": {
                        "type": "string",
                        "description": "Alasan singkat mengapa percakapan perlu ditangani admin.",
                    },
                    "summary": {
                        "type": "string",
                        "description": "Ringkasan kebutuhan pelanggan untuk admin.",
                    },
                },
                "required": ["reason", "summary"],
            },
            requires_confirmation=False,
            sheet_binding={},
        )
    )

    return tools, warnings
