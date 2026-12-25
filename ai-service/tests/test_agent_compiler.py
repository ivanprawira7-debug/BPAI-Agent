"""Unit & integration tests untuk Langkah 4 (AI-3): Prompt Compiler & Dynamic Tool Registry."""

from fastapi.testclient import TestClient

from app.agent import compile_agent_config
from app.analyzer import SpreadsheetAnalyzer
from app.contracts import (
    AnalyzeSpreadsheetRequest,
    ApprovedSchemaInput,
    BotIdentity,
    BusinessProfile,
    BusinessRules,
    CompileAgentRequest,
    CustomerRequirements,
    RawWorksheetInput,
)
from app.core.config import get_settings
from app.llm.mock_provider import MockLLMProvider
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


async def _make_rental_ps_compile_request() -> CompileAgentRequest:
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(
        AnalyzeSpreadsheetRequest(
            business_id="biz_ps_01",
            business_name="Rental PS Jaya",
            business_type="playstation_rental",
            spreadsheet_id="sheet_ps",
            spreadsheet_name="Operasional PS Jaya",
            worksheets=[
                RawWorksheetInput(
                    sheet_name="Data_PS",
                    headers=["id_ps", "nama_ps", "harga_per_jam", "status"],
                    sample_rows=[
                        ["PS5-01", "PlayStation 5", 15000, "Tersedia"],
                        ["PS4-01", "PlayStation 4 Pro", 10000, "Tersedia"],
                    ],
                    total_rows=2,
                ),
                RawWorksheetInput(
                    sheet_name="Pelanggan",
                    headers=["id", "nama_pelanggan", "no_hp"],
                    sample_rows=[["CUST-01", "Budi", "081234567890"]],
                    total_rows=1,
                ),
                RawWorksheetInput(
                    sheet_name="Penyewaan",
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
                        ["RENT-0001", "PS5-01", "CUST-01", "2026-12-20 14:00", 3, "=E2*15000", "CONFIRMED"]
                    ],
                    total_rows=1,
                ),
            ],
        )
    )

    return CompileAgentRequest(
        business_profile=BusinessProfile(
            business_id="biz_ps_01",
            business_name="Rental PS Jaya",
            business_type="playstation_rental",
            description="Rental PS4 & PS5 nyaman ber-AC dengan stik ori.",
            address="Jl. Sudirman No. 10",
            phone="081200001111",
        ),
        bot_identity=BotIdentity(
            bot_name="JayaBot",
            welcome_message="Halo gamer! Mau cek unit atau booking PS hari ini?",
            personality="friendly",
        ),
        business_rules=BusinessRules(
            operating_hours="10:00 - 23:00 WIB",
            minimum_transaction="Minimal sewa 1 jam",
            cancellation_policy="Gratis batal maksimal 2 jam sebelum jadwal mulai.",
            payment_requirements="DP 50% untuk booking di atas 3 jam.",
            default_booking_status="PENDING_CONFIRMATION",
        ),
        customer_requirements=CustomerRequirements(
            require_name=True,
            require_phone=True,
            additional_required_fields=["Jumlah Stik"],
        ),
        approved_schema=ApprovedSchemaInput(
            schema_version=1,
            structure_hash=analysis.structure_hash,
            worksheets=analysis.worksheets,
            relationships=analysis.relationships,
        ),
        enabled_capabilities=[
            "get_product_information",
            "get_rental_price",
            "check_availability",
            "create_booking",
            "get_booking_status",
            "cancel_booking",
        ],
    )


async def test_compile_rental_ps_agent_tools_bindings_and_guardrails() -> None:
    req = await _make_rental_ps_compile_request()
    compiled = compile_agent_config(req)

    assert len(compiled.config_hash) == 64
    assert compiled.schema_version == 1
    assert compiled.warnings == []

    tool_map = {t.tool_name: t for t in compiled.tools}
    expected_tools = {
        "get_product_information",
        "get_rental_price",
        "check_availability",
        "create_booking",
        "get_booking_status",
        "cancel_booking",
        "escalate_to_human",
    }
    assert set(tool_map.keys()) == expected_tools

    # Verifikasi keamanan tool mutasi: create_booking & cancel_booking wajib konfirmasi
    create_tool = tool_map["create_booking"]
    assert create_tool.action_type == "write"
    assert create_tool.requires_confirmation is True
    assert tool_map["cancel_booking"].requires_confirmation is True

    # Harga TIDAK BOLEH menjadi parameter input LLM (mencegah manipulasi harga Rp0)
    assert "total_price" not in create_tool.input_schema["properties"]
    assert "unit_price" not in create_tool.input_schema["properties"]

    # Data pelanggan wajib & field tambahan ('Jumlah Stik') otomatis masuk input schema
    assert "customer_name" in create_tool.input_schema["required"]
    assert "customer_phone" in create_tool.input_schema["required"]
    assert "jumlah_stik" in create_tool.input_schema["required"]
    assert "customer_confirmed" in create_tool.input_schema["required"]

    # Sheet binding menunjuk ke nama tab & kolom ASLI + melindungi kolom berformula ('total_bayar')
    tx_binding = create_tool.sheet_binding["transactions"]
    assert tx_binding["sheet_name"] == "Penyewaan"
    assert tx_binding["columns"]["transaction_id"] == "id_sewa"
    assert "total_bayar" in tx_binding["readonly_formula_columns"]
    assert create_tool.sheet_binding["catalog"]["sheet_name"] == "Data_PS"
    assert create_tool.sheet_binding["catalog"]["columns"]["unit_price"] == "harga_per_jam"

    # Guardrails keamanan wajib tertanam pada compiled_system_prompt
    prompt = compiled.compiled_system_prompt
    assert "JayaBot" in prompt
    assert "10:00 - 23:00 WIB" in prompt
    assert "PENDING_CONFIRMATION" in prompt
    assert "ANTI PROMPT INJECTION" in prompt
    assert "KONFIRMASI 2-LANGKAH" in prompt
    assert "LARANGAN MENGARANG HARGA" in prompt


async def test_compile_agent_skips_unsupported_capabilities_with_warnings() -> None:
    """Jika tidak ada worksheet transactions, create_booking tidak boleh diaktifkan."""
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(
        AnalyzeSpreadsheetRequest(
            business_id="biz_catalog_only",
            business_name="Toko Kue Mawar",
            business_type="bakery",
            spreadsheet_id="sheet_kue",
            spreadsheet_name="Daftar Menu Kue",
            worksheets=[
                RawWorksheetInput(
                    sheet_name="Menu_Kue",
                    headers=["kode_kue", "nama_kue", "harga"],
                    sample_rows=[["K01", "Brownies", 45000]],
                    total_rows=1,
                )
            ],
        )
    )

    req = CompileAgentRequest(
        business_profile=BusinessProfile(
            business_id="biz_catalog_only",
            business_name="Toko Kue Mawar",
            business_type="bakery",
        ),
        bot_identity=BotIdentity(bot_name="MawarBot"),
        business_rules=BusinessRules(),
        customer_requirements=CustomerRequirements(),
        approved_schema=ApprovedSchemaInput(
            schema_version=1,
            structure_hash=analysis.structure_hash,
            worksheets=analysis.worksheets,
        ),
        enabled_capabilities=["get_product_information", "create_booking", "tool_khayalan"],
    )

    compiled = compile_agent_config(req)
    tool_names = {t.tool_name for t in compiled.tools}
    assert "get_product_information" in tool_names
    assert "escalate_to_human" in tool_names
    assert "create_booking" not in tool_names
    assert len(compiled.warnings) == 2
    assert any("create_booking" in w for w in compiled.warnings)
    assert any("tool_khayalan" in w for w in compiled.warnings)


async def test_config_hash_is_deterministic_and_sensitive_to_rule_changes() -> None:
    req1 = await _make_rental_ps_compile_request()
    req2 = req1.model_copy(deep=True)

    c1 = compile_agent_config(req1)
    c2 = compile_agent_config(req2)
    assert c1.config_hash == c2.config_hash

    req2.business_rules.operating_hours = "08:00 - 20:00 WIB"
    c3 = compile_agent_config(req2)
    assert c3.config_hash != c1.config_hash


async def test_compile_agent_api_endpoint() -> None:
    req = await _make_rental_ps_compile_request()

    resp_unauth = client.post("/ai/v1/compile-agent", json=req.model_dump())
    assert resp_unauth.status_code == 401

    resp_ok = client.post(
        "/ai/v1/compile-agent",
        json=req.model_dump(),
        headers={"X-Internal-Service-Key": VALID_KEY},
    )
    assert resp_ok.status_code == 200
    body = resp_ok.json()
    assert len(body["config_hash"]) == 64
    assert len(body["tools"]) == 7
    assert len(body["suggested_quick_prompts"]) == 3


async def test_compile_agent_supports_figma_ui_fields_and_update_booking() -> None:
    """Memverifikasi input khas Figma UI: open_time/close_time, WIB, Ramah, custom_instructions, update_booking."""
    req = await _make_rental_ps_compile_request()
    req.business_profile = BusinessProfile(
        business_id="biz_figma",
        business_name="Rental PS Nusantara",
        business_type="Rental PlayStation",
        open_time="09:00",
        close_time="23:00",
        timezone="WIB (UTC+7)",
    )
    req.bot_identity = BotIdentity(
        bot_name="Asisten Rental PS Nusantara",
        personality="Ramah",  # Alias Bahasa Indonesia langsung dari tombol UI Figma
    )
    req.business_rules = BusinessRules(
        operating_hours="",
        custom_instructions="- Selalu cek ketersediaan PS sebelum konfirmasi booking.\n- Wajib tanya nomor WhatsApp.",
    )
    req.enabled_capabilities = ["check_availability", "create_booking", "update_booking"]

    compiled = compile_agent_config(req)
    assert req.business_profile.timezone == "Asia/Jakarta"
    assert req.bot_identity.personality == "friendly"
    assert "09:00 - 23:00 (Asia/Jakarta)" in compiled.compiled_system_prompt
    assert "Selalu cek ketersediaan PS" in compiled.compiled_system_prompt

    tool_map = {t.tool_name: t for t in compiled.tools}
    assert "update_booking" in tool_map
    assert tool_map["update_booking"].requires_confirmation is True
    assert "Penyewaan" in tool_map["update_booking"].ui_summary
    assert "Data_PS" in tool_map["check_availability"].ui_summary
    assert len(compiled.suggested_quick_prompts) == 3
