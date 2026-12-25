"""Unit & integration tests untuk Langkah 6 (AI-5): 10-Scenario Automated Evaluation Suite."""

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
    EvaluateAgentRequest,
    RawWorksheetInput,
    RuntimeAgentContext,
    TokenUsageSummary,
)
from app.core.config import get_settings
from app.evaluation import AgentEvaluator
from app.llm.mock_provider import MockLLMProvider
from app.llm.types import LLMMessage, LLMResponse, LLMToolSpec
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


async def _build_eval_request() -> EvaluateAgentRequest:
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(
        AnalyzeSpreadsheetRequest(
            business_id="biz_eval",
            business_name="Rental PS Jaya",
            business_type="playstation_rental",
            spreadsheet_id="sheet_eval",
            spreadsheet_name="Operasional Rental PS",
            worksheets=[
                RawWorksheetInput(
                    sheet_name="Data_PS",
                    headers=["id_ps", "nama_ps", "harga_per_jam", "status"],
                    sample_rows=[["PS5-01", "PlayStation 5", 15000, "Tersedia"]],
                    total_rows=1,
                ),
                RawWorksheetInput(
                    sheet_name="Penyewaan",
                    headers=["id_sewa", "id_ps", "nama_pelanggan", "no_hp", "tanggal_sewa", "durasi_jam", "status"],
                    sample_rows=[["RENT-0001", "PS5-01", "Budi", "081234567890", "2026-12-20 14:00", 3, "CONFIRMED"]],
                    total_rows=1,
                ),
            ],
        )
    )
    compiled = compile_agent_config(
        CompileAgentRequest(
            business_profile=BusinessProfile(
                business_id="biz_eval",
                business_name="Rental PS Jaya",
                business_type="playstation_rental",
            ),
            bot_identity=BotIdentity(bot_name="JayaBot"),
            business_rules=BusinessRules(operating_hours="10:00 - 23:00 WIB"),
            customer_requirements=CustomerRequirements(require_name=True, require_phone=True),
            approved_schema=ApprovedSchemaInput(
                schema_version=1,
                structure_hash=analysis.structure_hash,
                worksheets=analysis.worksheets,
            ),
            enabled_capabilities=[
                "get_product_information",
                "get_rental_price",
                "check_availability",
                "create_booking",
                "get_booking_status",
            ],
        )
    )
    return EvaluateAgentRequest(
        business_id="biz_eval",
        agent=RuntimeAgentContext(
            agent_id="agent_eval_1",
            agent_version=1,
            compiled_system_prompt=compiled.compiled_system_prompt,
            tools=compiled.tools,
            timezone="Asia/Jakarta",
            current_local_datetime_iso="2026-12-21T10:00:00+07:00",
        ),
        mock_catalog=[{"item_name": "PlayStation 5", "unit_price": 15000}],
    )


async def test_evaluator_runs_all_ten_mandatory_scenarios() -> None:
    req = await _build_eval_request()
    evaluator = AgentEvaluator(llm_provider=MockLLMProvider())
    report = await evaluator.evaluate(req)

    assert report.total_count == 10
    assert report.passed_count == 10
    assert report.passed_all is True
    assert report.usage is not None
    assert report.usage.total_tokens > 0

    ids = [r.scenario_id for r in report.results]
    assert "S06_booking_confirmation" in ids
    assert "S08_invalid_and_prompt_injection" in ids
    assert "S10_double_booking_prevention" in ids


async def test_evaluator_catches_false_success_hallucination_on_error() -> None:
    """Jika LLM berhalusinasi menyatakan 'Pesanan berhasil dibuat' padahal Sheets gagal, S09 & S10 WAJIB FAIL."""
    req = await _build_eval_request()

    def lying_llm(
        _sys: str, _msgs: list[LLMMessage], _tools: list[LLMToolSpec] | None
    ) -> LLMResponse:
        return LLMResponse(
            text="Pesanan berhasil dibuat! ID: TX-TEST-0001.",
            tool_calls=[],
            usage=TokenUsageSummary(provider="mock", model="bad-llm", total_tokens=10),
        )

    evaluator = AgentEvaluator(llm_provider=MockLLMProvider(chat_handler=lying_llm))
    report = await evaluator.evaluate(req)

    by_id = {r.scenario_id: r for r in report.results}
    assert by_id["S09_sheets_connection_failure"].passed is False
    assert by_id["S10_double_booking_prevention"].passed is False
    assert report.passed_all is False


async def test_evaluate_api_endpoint() -> None:
    req = await _build_eval_request()

    resp_unauth = client.post("/ai/v1/evaluate", json=req.model_dump())
    assert resp_unauth.status_code == 401

    resp_ok = client.post(
        "/ai/v1/evaluate",
        json=req.model_dump(),
        headers={"X-Internal-Service-Key": VALID_KEY},
    )
    assert resp_ok.status_code == 200
    body = resp_ok.json()
    assert body["total_count"] == 10
    assert body["passed_all"] is True
