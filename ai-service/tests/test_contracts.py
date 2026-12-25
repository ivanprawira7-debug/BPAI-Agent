"""Unit tests untuk memverifikasi fondasi AI-0: konfigurasi, keamanan, kontrak Pydantic, & Swagger."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.contracts import (
    AnalyzeSpreadsheetRequest,
    ChatTurnRequest,
    RawWorksheetInput,
    RuntimeAgentContext,
    ToolExecutionResult,
)
from app.core.config import get_settings
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


def test_health_endpoint_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["llm_provider"] == "mock"


def test_openapi_schema_exposes_all_five_ai_endpoints() -> None:
    response = client.get("/openapi.json")
    assert response.status_code == 200
    paths = response.json()["paths"]
    expected_paths = {
        "/health",
        "/ai/v1/analyze-spreadsheet",
        "/ai/v1/detect-schema-drift",
        "/ai/v1/compile-agent",
        "/ai/v1/chat/turn",
        "/ai/v1/evaluate",
    }
    assert expected_paths.issubset(set(paths.keys()))


def test_internal_service_key_rejects_missing_or_wrong_header() -> None:
    payload = {
        "business_id": "biz_001",
        "business_name": "Rental PS Jaya",
        "business_type": "playstation_rental",
        "spreadsheet_id": "sheet_abc",
        "spreadsheet_name": "Operasional PS",
        "worksheets": [
            {
                "sheet_name": "Data_PS",
                "headers": ["id_ps", "nama_ps", "harga_per_jam", "status"],
                "sample_rows": [["PS5-01", "PlayStation 5", 15000, "Tersedia"]],
                "total_rows": 1,
            }
        ],
    }

    # Tanpa header -> 401
    resp_missing = client.post("/ai/v1/analyze-spreadsheet", json=payload)
    assert resp_missing.status_code == 401

    # Header salah -> 401
    resp_wrong = client.post(
        "/ai/v1/analyze-spreadsheet",
        json=payload,
        headers={"X-Internal-Service-Key": "salah-banget-key-ini"},
    )
    assert resp_wrong.status_code == 401

    # Header benar -> lolos auth, langsung mengembalikan hasil analisis 200 OK
    resp_valid = client.post(
        "/ai/v1/analyze-spreadsheet",
        json=payload,
        headers={"X-Internal-Service-Key": VALID_KEY},
    )
    assert resp_valid.status_code == 200
    assert len(resp_valid.json()["worksheets"]) == 1


def test_analyze_spreadsheet_contract_validation() -> None:
    req = AnalyzeSpreadsheetRequest(
        business_id="biz_001",
        business_name="Rental PS Jaya",
        business_type="playstation_rental",
        spreadsheet_id="sheet_123",
        spreadsheet_name="Data Rental",
        worksheets=[
            RawWorksheetInput(
                sheet_name="Data_PS",
                headers=["kode_unit", "jenis_konsol", "tarif", "kondisi_unit"],
                sample_rows=[["U01", "PS5", 15000, "Bagus"]],
                total_rows=1,
            )
        ],
    )
    assert req.currency == "IDR"
    assert req.language == "id"
    assert len(req.worksheets) == 1


def test_chat_turn_requires_user_message_or_tool_result() -> None:
    agent_ctx = RuntimeAgentContext(
        agent_id="agent_01",
        agent_version=1,
        compiled_system_prompt="Anda adalah asisten rental PS.",
        current_local_datetime_iso="2026-12-20T23:30:00+07:00",
    )

    # Keduanya kosong -> gagal validasi
    with pytest.raises(ValidationError):
        ChatTurnRequest(
            business_id="biz_001",
            conversation_id="conv_001",
            agent=agent_ctx,
        )

    # Dengan user_message -> valid
    req_msg = ChatTurnRequest(
        business_id="biz_001",
        conversation_id="conv_001",
        agent=agent_ctx,
        user_message="Halo, mau sewa PS5 besok 3 jam",
    )
    assert req_msg.user_message is not None

    # Dengan latest_tool_result -> valid
    req_tool = ChatTurnRequest(
        business_id="biz_001",
        conversation_id="conv_001",
        agent=agent_ctx,
        latest_tool_result=ToolExecutionResult(
            tool_call_id="call_1",
            tool_name="check_availability",
            success=True,
            data={"available": True, "unit_price": 15000},
        ),
    )
    assert req_tool.latest_tool_result is not None
