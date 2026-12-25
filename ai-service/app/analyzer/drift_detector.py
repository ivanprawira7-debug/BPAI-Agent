"""Schema Drift Detector: mendeteksi perubahan struktur Google Sheets vs Approved Schema.

Berjalan 100% deterministik (0 token LLM, < 1ms) sehingga aman dipanggil oleh Next.js
sebelum operasi tulis kritis maupun saat pemilik menekan tombol 'Sync Check'.
"""

from app.analyzer.profiler import compute_structure_hash, normalize_header
from app.contracts.spreadsheet import (
    CanonicalField,
    SchemaDriftRequest,
    SchemaDriftResponse,
    WorksheetRole,
)

CRITICAL_ROLES = {
    WorksheetRole.INVENTORY,
    WorksheetRole.SERVICES,
    WorksheetRole.CUSTOMERS,
    WorksheetRole.TRANSACTIONS,
    WorksheetRole.PRICING,
    WorksheetRole.SCHEDULE,
}

ROLE_TO_TOOLS: dict[WorksheetRole, set[str]] = {
    WorksheetRole.INVENTORY: {
        "get_product_information",
        "get_rental_price",
        "check_availability",
        "check_inventory",
        "create_booking",
    },
    WorksheetRole.SERVICES: {
        "get_product_information",
        "get_rental_price",
        "check_availability",
        "create_booking",
    },
    WorksheetRole.PRICING: {
        "get_rental_price",
        "create_booking",
    },
    WorksheetRole.CUSTOMERS: {
        "register_customer",
        "create_booking",
    },
    WorksheetRole.TRANSACTIONS: {
        "check_availability",
        "create_booking",
        "update_booking",
        "cancel_booking",
        "get_booking_status",
    },
    WorksheetRole.SCHEDULE: {
        "check_availability",
        "create_booking",
    },
}


def detect_schema_drift(request: SchemaDriftRequest) -> SchemaDriftResponse:
    """Membandingkan snapshot header terbaru spreadsheet terhadap schema yang telah disetujui."""
    current_hash = compute_structure_hash(request.current_snapshot)

    if current_hash == request.approved_structure_hash:
        return SchemaDriftResponse(
            has_drift=False,
            current_structure_hash=current_hash,
            breaking_changes=[],
            non_breaking_changes=[],
            affected_tools=[],
            recommended_action="none",
        )

    current_sheets_map = {
        snap.sheet_name.strip(): {
            normalize_header(h).lower(): normalize_header(h)
            for h in snap.headers
            if normalize_header(h)
        }
        for snap in request.current_snapshot
    }
    approved_sheet_names = {ws.sheet_name.strip() for ws in request.approved_worksheets}

    breaking_changes: list[str] = []
    non_breaking_changes: list[str] = []
    impacted_roles: set[WorksheetRole] = set()

    # 1. Periksa worksheet baru yang ditambahkan pemilik
    for current_name in current_sheets_map:
        if current_name not in approved_sheet_names:
            non_breaking_changes.append(f"Worksheet baru ditemukan: '{current_name}'.")

    # 2. Periksa setiap worksheet yang pernah disetujui
    for ws in request.approved_worksheets:
        sheet_key = ws.sheet_name.strip()
        if sheet_key not in current_sheets_map:
            msg = f"Worksheet '{ws.sheet_name}' (peran: {ws.role.value}) hilang atau berganti nama."
            if ws.role in CRITICAL_ROLES:
                breaking_changes.append(msg)
                impacted_roles.add(ws.role)
            else:
                non_breaking_changes.append(msg)
            continue

        current_headers = current_sheets_map[sheet_key]
        approved_headers_lower = {
            normalize_header(col.original_name).lower() for col in ws.columns
        }

        # Cek kolom baru
        for cur_lower, cur_display in current_headers.items():
            if cur_lower not in approved_headers_lower:
                non_breaking_changes.append(
                    f"Kolom baru '{cur_display}' ditambahkan pada worksheet '{ws.sheet_name}'."
                )

        # Cek kolom yang hilang / berubah nama
        for col in ws.columns:
            col_lower = normalize_header(col.original_name).lower()
            if col_lower not in current_headers:
                is_critical_col = (
                    col.is_primary_key or col.canonical_field != CanonicalField.UNMAPPED
                )
                if is_critical_col:
                    breaking_changes.append(
                        f"Kolom penting '{col.original_name}' (mapping: {col.canonical_field.value}) "
                        f"hilang atau berganti nama pada worksheet '{ws.sheet_name}'."
                    )
                    impacted_roles.add(ws.role)
                else:
                    non_breaking_changes.append(
                        f"Kolom non-kritis '{col.original_name}' dihapus dari worksheet '{ws.sheet_name}'."
                    )

    # 3. Petakan tools aktif yang terdampak oleh breaking changes
    potentially_affected: set[str] = set()
    for role in impacted_roles:
        potentially_affected.update(ROLE_TO_TOOLS.get(role, set()))

    if request.active_tools:
        affected_tools = sorted(t for t in request.active_tools if t in potentially_affected)
    else:
        affected_tools = sorted(potentially_affected)

    if breaking_changes:
        recommended_action = "pause_writes_and_reapprove"
    elif non_breaking_changes:
        recommended_action = "reanalyze_optional"
    else:
        recommended_action = "none"

    return SchemaDriftResponse(
        has_drift=True,
        current_structure_hash=current_hash,
        breaking_changes=breaking_changes,
        non_breaking_changes=non_breaking_changes,
        affected_tools=affected_tools,
        recommended_action=recommended_action,
    )
