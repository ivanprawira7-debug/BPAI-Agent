"""Unit & integration tests untuk Langkah 3 (AI-2): Hybrid Database Analyzer & Schema Drift."""

from fastapi.testclient import TestClient

from app.analyzer import SpreadsheetAnalyzer, detect_schema_drift, profile_spreadsheet
from app.contracts import (
    AnalyzeSpreadsheetRequest,
    CanonicalField,
    ColumnDataType,
    RawWorksheetInput,
    SchemaDriftRequest,
    WorksheetHeaderSnapshot,
    WorksheetRole,
)
from app.core.config import get_settings
from app.llm.mock_provider import MockLLMProvider
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


def _rental_ps_format_a_request() -> AnalyzeSpreadsheetRequest:
    return AnalyzeSpreadsheetRequest(
        business_id="biz_ps_a",
        business_name="Rental PS Jaya",
        business_type="playstation_rental",
        spreadsheet_id="sheet_ps_a",
        spreadsheet_name="Operasional Rental PS Jaya",
        worksheets=[
            RawWorksheetInput(
                sheet_name="Data_PS",
                sheet_id=0,
                headers=["id_ps", "nama_ps", "harga_per_jam", "status"],
                sample_rows=[
                    ["PS5-01", "PlayStation 5 Unit 1", "Rp 15.000", "Tersedia"],
                    ["PS5-02", "PlayStation 5 Unit 2", "Rp 15.000", "Disewa"],
                    ["PS4-01", "PlayStation 4 Pro", "Rp 10.000", "Tersedia"],
                ],
                total_rows=3,
            ),
            RawWorksheetInput(
                sheet_name="Pelanggan",
                sheet_id=1,
                headers=["id", "nama_pelanggan", "no_hp", "email"],
                sample_rows=[
                    ["CUST-01", "Budi Santoso", "081234567890", "budi@gmail.com"],
                    ["CUST-02", "Siti Aminah", "085611223344", "siti@yahoo.com"],
                ],
                total_rows=2,
            ),
            RawWorksheetInput(
                sheet_name="Penyewaan",
                sheet_id=2,
                headers=[
                    "id_sewa",
                    "id_ps",
                    "id_pelanggan",
                    "tanggal_sewa",
                    "durasi_jam",
                    "total_bayar",
                    "status",
                ],
                sample_rows=[
                    ["RENT-0001", "PS5-01", "CUST-01", "2026-12-20 14:00", 3, 45000, "CONFIRMED"],
                    ["RENT-0002", "PS4-01", "CUST-02", "2026-12-20 16:00", 2, 20000, "SELESAI"],
                ],
                total_rows=2,
            ),
        ],
    )


async def test_rental_ps_format_a_pk_fk_pii_and_mapping() -> None:
    req = _rental_ps_format_a_request()
    analyzer = SpreadsheetAnalyzer(llm_provider=MockLLMProvider())
    result = await analyzer.analyze(req)

    assert result.requires_owner_review is True
    assert len(result.structure_hash) == 64
    assert result.overall_confidence >= 0.8

    ws_map = {ws.sheet_name: ws for ws in result.worksheets}
    assert ws_map["Data_PS"].role == WorksheetRole.INVENTORY
    assert ws_map["Data_PS"].primary_key_column == "id_ps"
    assert ws_map["Pelanggan"].role == WorksheetRole.CUSTOMERS
    assert ws_map["Penyewaan"].role == WorksheetRole.TRANSACTIONS

    # Pastikan PII (nomor HP & email) disamarkan sebelum ke LLM
    pelanggan_cols = {c.original_name: c for c in ws_map["Pelanggan"].columns}
    assert pelanggan_cols["nama_pelanggan"].sample_values_redacted[0] == "[disamarkan]"
    assert pelanggan_cols["no_hp"].data_type == ColumnDataType.PHONE
    assert pelanggan_cols["no_hp"].sample_values_redacted[0] == "0812****7890"
    assert pelanggan_cols["email"].data_type == ColumnDataType.EMAIL
    assert pelanggan_cols["email"].sample_values_redacted[0] == "b***@gmail.com"

    # Pastikan relasi FK Penyewaan -> Data_PS dan Penyewaan -> Pelanggan terdeteksi + deskripsi UI
    rel_pairs = {(r.from_sheet, r.from_column, r.to_sheet, r.to_column) for r in result.relationships}
    assert ("Penyewaan", "id_ps", "Data_PS", "id_ps") in rel_pairs
    assert ("Penyewaan", "id_pelanggan", "Pelanggan", "id") in rel_pairs
    assert all(bool(r.description) for r in result.relationships)

    # Pastikan field UI Figma (ui_role_label, is_foreign_key, key_columns) terisi
    tx_cols = {c.original_name: c for c in ws_map["Penyewaan"].columns}
    assert tx_cols["id_sewa"].ui_role_label == "Primary Key"
    assert tx_cols["id_ps"].is_foreign_key is True
    assert tx_cols["id_ps"].ui_role_label == "Foreign Key"
    assert len(ws_map["Data_PS"].key_columns) >= 3

    assert "check_availability" in result.recommended_capabilities
    assert "create_booking" in result.recommended_capabilities
    assert "update_booking" in result.recommended_capabilities
    assert "get_booking_status" in result.recommended_capabilities


async def test_rental_ps_format_b_messy_headers_and_formula_warning() -> None:
    """Menguji universalitas dengan nama kolom berbeda, baris kop di atas header, dan formula."""
    req = AnalyzeSpreadsheetRequest(
        business_id="biz_ps_b",
        business_name="GameZone Corner",
        business_type="playstation_rental",
        spreadsheet_id="sheet_ps_b",
        spreadsheet_name="Catatan Unit",
        worksheets=[
            RawWorksheetInput(
                sheet_name="Unit_Konsol",
                headers=[],  # Header kosong -> profiler wajib deteksi baris header asli
                sample_rows=[
                    ["LAPORAN INVENTARIS GAMEZONE"],
                    [],
                    ["kode_unit", "jenis_konsol", "tarif", "kondisi_unit", "total_paket_3jam"],
                    ["U-01", "PS5 Slim", 18000, "Tersedia", "=C4*3"],
                    ["U-02", "PS4 Slim", 12000, "Tersedia", "=C5*3"],
                ],
                total_rows=5,
            )
        ],
    )

    analyzer = SpreadsheetAnalyzer(llm_provider=MockLLMProvider())
    result = await analyzer.analyze(req)

    ws = result.worksheets[0]
    assert ws.header_row_index == 2
    assert ws.role == WorksheetRole.INVENTORY
    assert ws.primary_key_column == "kode_unit"

    cols = {c.original_name: c for c in ws.columns}
    assert cols["kode_unit"].canonical_field == CanonicalField.ITEM_ID
    assert cols["jenis_konsol"].canonical_field == CanonicalField.ITEM_NAME
    assert cols["tarif"].canonical_field == CanonicalField.UNIT_PRICE
    assert cols["tarif"].data_type == ColumnDataType.CURRENCY
    assert cols["kondisi_unit"].canonical_field == CanonicalField.STATUS

    # Kolom berformula harus ditandai & memicu needs_review + warning
    assert cols["total_paket_3jam"].is_formula_suspected is True
    assert cols["total_paket_3jam"].needs_review is True
    assert any("formula" in w.lower() for w in ws.warnings)


async def test_laundry_business_proves_universal_analysis() -> None:
    """Menguji bisnis non-rental PS (Laundry) dengan struktur layanan per kg."""
    req = AnalyzeSpreadsheetRequest(
        business_id="biz_laundry",
        business_name="Bersih Kilat Laundry",
        business_type="laundry",
        spreadsheet_id="sheet_laundry",
        spreadsheet_name="Operasional Laundry",
        worksheets=[
            RawWorksheetInput(
                sheet_name="Layanan_Laundry",
                headers=["kode_layanan", "nama_layanan", "tarif_per_kg", "status"],
                sample_rows=[
                    ["L-01", "Cuci Kering Setrika", 8000, "Aktif"],
                    ["L-02", "Cuci Express 6 Jam", 15000, "Aktif"],
                ],
                total_rows=2,
            ),
            RawWorksheetInput(
                sheet_name="Order_Laundry",
                headers=["no_order", "kode_layanan", "nama_pelanggan", "no_wa", "berat_kg", "total_harga", "status"],
                sample_rows=[
                    ["ORD-101", "L-01", "Andi", "081399887766", 3.5, 28000, "Diproses"],
                    ["ORD-102", "L-02", "Rina", "087711223344", 2.0, 30000, "Selesai"],
                ],
                total_rows=2,
            ),
        ],
    )

    analyzer = SpreadsheetAnalyzer(llm_provider=MockLLMProvider())
    result = await analyzer.analyze(req)

    ws_map = {ws.sheet_name: ws for ws in result.worksheets}
    assert ws_map["Layanan_Laundry"].role == WorksheetRole.SERVICES
    assert ws_map["Order_Laundry"].role == WorksheetRole.TRANSACTIONS

    layanan_cols = {c.original_name: c for c in ws_map["Layanan_Laundry"].columns}
    assert layanan_cols["tarif_per_kg"].canonical_field == CanonicalField.UNIT_PRICE

    order_cols = {c.original_name: c for c in ws_map["Order_Laundry"].columns}
    assert order_cols["berat_kg"].canonical_field == CanonicalField.QUANTITY
    assert order_cols["no_wa"].canonical_field == CanonicalField.CUSTOMER_PHONE
    assert order_cols["no_wa"].sample_values_redacted[0] == "0813****7766"


async def test_llm_structured_merge_preserves_columns_and_flags_low_confidence() -> None:
    """Menguji jalur real LLM structured output (disimulasikan lewat structured_handler)."""
    req = AnalyzeSpreadsheetRequest(
        business_id="biz_custom",
        business_name="Rental Motor Bali",
        business_type="motorbike_rental",
        spreadsheet_id="sheet_motor",
        spreadsheet_name="Fleet Motor",
        worksheets=[
            RawWorksheetInput(
                sheet_name="Armada",
                headers=["plat", "model_motor", "sewa_harian", "kolom_aneh"],
                sample_rows=[
                    ["DK 1234 AA", "Honda Vario 160", 90000, "X1"],
                    ["DK 5678 BB", "Yamaha NMAX", 125000, "Y2"],
                ],
                total_rows=2,
            )
        ],
    )

    # Simulasi LLM hanya mengembalikan 3 kolom (melupakan 'kolom_aneh') dan memberi confidence rendah pada 'plat'
    def fake_llm_handler(_sys: str, _usr: str, _cls: object) -> dict:
        return {
            "worksheets": [
                {
                    "sheet_name": "Armada",
                    "role": "inventory",
                    "confidence": 0.92,
                    "primary_key_column": "plat",
                    "columns": [
                        {
                            "original_name": "plat",
                            "canonical_field": "item_id",
                            "is_primary_key": True,
                            "confidence": 0.68,
                            "notes": "Plat nomor digunakan sebagai ID unit.",
                        },
                        {
                            "original_name": "model_motor",
                            "canonical_field": "item_name",
                            "confidence": 0.95,
                        },
                        {
                            "original_name": "sewa_harian",
                            "canonical_field": "unit_price",
                            "confidence": 0.93,
                        },
                    ],
                }
            ],
            "relationships": [],
            "recommended_capabilities": ["get_product_information", "get_rental_price"],
            "warnings": [],
        }

    analyzer = SpreadsheetAnalyzer(llm_provider=MockLLMProvider(structured_handler=fake_llm_handler))
    result = await analyzer.analyze(req)

    cols = {c.original_name: c for c in result.worksheets[0].columns}
    # Pastikan 'kolom_aneh' tidak hilang walau LLM tidak menyebutkannya
    assert set(cols.keys()) == {"plat", "model_motor", "sewa_harian", "kolom_aneh"}
    # Confidence 0.68 (< 0.80) wajib ditandai needs_review=True
    assert cols["plat"].needs_review is True
    assert cols["model_motor"].needs_review is False
    assert cols["kolom_aneh"].canonical_field == CanonicalField.UNMAPPED
    assert cols["kolom_aneh"].needs_review is True


async def test_schema_drift_detector_no_drift_non_breaking_and_breaking() -> None:
    req = _rental_ps_format_a_request()
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(req)

    # 1. Struktur identik -> tidak ada drift
    same_snapshot = [
        WorksheetHeaderSnapshot(sheet_name=ws.sheet_name, headers=ws.headers)
        for ws in req.worksheets
    ]
    no_drift = detect_schema_drift(
        SchemaDriftRequest(
            business_id="biz_ps_a",
            approved_structure_hash=analysis.structure_hash,
            approved_worksheets=analysis.worksheets,
            active_tools=["check_availability", "get_rental_price", "create_booking"],
            current_snapshot=same_snapshot,
        )
    )
    assert no_drift.has_drift is False
    assert no_drift.recommended_action == "none"

    # 2. Pemilik menambah 1 kolom catatan baru -> non-breaking (reanalyze_optional)
    added_col_snapshot = [
        WorksheetHeaderSnapshot(
            sheet_name="Data_PS",
            headers=["id_ps", "nama_ps", "harga_per_jam", "status", "catatan_stik"],
        ),
        WorksheetHeaderSnapshot(
            sheet_name="Pelanggan",
            headers=["id", "nama_pelanggan", "no_hp", "email"],
        ),
        WorksheetHeaderSnapshot(
            sheet_name="Penyewaan",
            headers=["id_sewa", "id_ps", "id_pelanggan", "tanggal_sewa", "durasi_jam", "total_bayar", "status"],
        ),
    ]
    non_breaking = detect_schema_drift(
        SchemaDriftRequest(
            business_id="biz_ps_a",
            approved_structure_hash=analysis.structure_hash,
            approved_worksheets=analysis.worksheets,
            active_tools=["check_availability", "get_rental_price", "create_booking"],
            current_snapshot=added_col_snapshot,
        )
    )
    assert non_breaking.has_drift is True
    assert non_breaking.breaking_changes == []
    assert len(non_breaking.non_breaking_changes) == 1
    assert non_breaking.recommended_action == "reanalyze_optional"

    # 3. Pemilik mengganti nama kolom 'harga_per_jam' -> 'tarif_baru' -> breaking!
    breaking_snapshot = [
        WorksheetHeaderSnapshot(
            sheet_name="Data_PS",
            headers=["id_ps", "nama_ps", "tarif_baru", "status"],
        ),
        WorksheetHeaderSnapshot(
            sheet_name="Pelanggan",
            headers=["id", "nama_pelanggan", "no_hp", "email"],
        ),
        WorksheetHeaderSnapshot(
            sheet_name="Penyewaan",
            headers=["id_sewa", "id_ps", "id_pelanggan", "tanggal_sewa", "durasi_jam", "total_bayar", "status"],
        ),
    ]
    breaking = detect_schema_drift(
        SchemaDriftRequest(
            business_id="biz_ps_a",
            approved_structure_hash=analysis.structure_hash,
            approved_worksheets=analysis.worksheets,
            active_tools=["check_availability", "get_rental_price", "create_booking"],
            current_snapshot=breaking_snapshot,
        )
    )
    assert breaking.has_drift is True
    assert len(breaking.breaking_changes) == 1
    assert "harga_per_jam" in breaking.breaking_changes[0]
    assert "get_rental_price" in breaking.affected_tools
    assert "create_booking" in breaking.affected_tools
    assert breaking.recommended_action == "pause_writes_and_reapprove"


def test_api_endpoints_analyze_and_drift() -> None:
    req = _rental_ps_format_a_request()
    headers = {"X-Internal-Service-Key": VALID_KEY}

    resp = client.post(
        "/ai/v1/analyze-spreadsheet",
        json=req.model_dump(),
        headers=headers,
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["worksheets"]) == 3
    assert body["requires_owner_review"] is True

    # Cek endpoint detect-schema-drift lewat HTTP
    drift_payload = {
        "business_id": "biz_ps_a",
        "approved_structure_hash": body["structure_hash"],
        "approved_worksheets": body["worksheets"],
        "active_tools": ["get_rental_price", "create_booking"],
        "current_snapshot": [
            {"sheet_name": "Data_PS", "headers": ["id_ps", "nama_ps", "status"]},
            {"sheet_name": "Pelanggan", "headers": ["id", "nama_pelanggan", "no_hp", "email"]},
            {
                "sheet_name": "Penyewaan",
                "headers": ["id_sewa", "id_ps", "id_pelanggan", "tanggal_sewa", "durasi_jam", "total_bayar", "status"],
            },
        ],
    }
    drift_resp = client.post(
        "/ai/v1/detect-schema-drift",
        json=drift_payload,
        headers=headers,
    )
    assert drift_resp.status_code == 200
    drift_body = drift_resp.json()
    assert drift_body["has_drift"] is True
    assert drift_body["recommended_action"] == "pause_writes_and_reapprove"


def test_profiler_does_not_leak_raw_phone_in_profile() -> None:
    profile = profile_spreadsheet(_rental_ps_format_a_request())
    dumped = profile.model_dump_json()
    assert "081234567890" not in dumped
    assert "budi@gmail.com" not in dumped
    assert "0812****7890" in dumped
