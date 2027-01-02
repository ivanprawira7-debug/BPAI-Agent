"""Unit & integration tests untuk Business Action Engine & Google Sheets API v4 Client."""

import asyncio
import json
from typing import Any
from urllib.parse import unquote

import httpx
import pytest
from fastapi.testclient import TestClient

from app.actions import GoogleSheetsActionEngine, GoogleSheetsClient
from app.actions.engine import clear_runtime_action_state
from app.agent import AgentRuntime, compile_agent_config
from app.analyzer import SpreadsheetAnalyzer
from app.contracts import (
    AnalyzeSpreadsheetRequest,
    ApprovedSchemaInput,
    BotIdentity,
    BusinessProfile,
    BusinessRules,
    ChatTurnRequest,
    CompileAgentRequest,
    CustomerRequirements,
    PendingConfirmation,
    RawWorksheetInput,
    RuntimeAgentContext,
    SheetsExecutionContext,
    TokenUsageSummary,
)
from app.core.config import get_settings
from app.llm.mock_provider import MockLLMProvider
from app.llm.types import LLMMessage, LLMResponse, LLMToolCall, LLMToolSpec
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


class InMemoryGoogleSheetsTransport(httpx.AsyncBaseTransport):
    """Simulasi server Google Sheets REST API v4 di memori (100% offline untuk testing)."""

    def __init__(self, initial_sheets: dict[str, list[list[Any]]]) -> None:
        self.sheets: dict[str, list[list[Any]]] = {
            name: [list(row) for row in rows] for name, rows in initial_sheets.items()
        }
        self.write_calls: list[dict[str, Any]] = []
        self.seen_auth_headers: list[str] = []

    def _extract_sheet_name(self, url_path: str) -> str:
        after_values = url_path.split("/values/", 1)[1]
        range_part = unquote(after_values.split(":", 1)[0])
        sheet_raw = range_part.split("!", 1)[0]
        return sheet_raw.strip("'").replace("''", "'")

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.seen_auth_headers.append(request.headers.get("Authorization", ""))
        if request.method == "POST" and request.url.path.endswith(":batchUpdate"):
            body = json.loads(request.content.decode("utf-8"))
            insert = body["requests"][0]["insertDimension"]["range"]
            paste = body["requests"][1]["pasteData"]
            sheet_name = list(self.sheets)[insert["sheetId"]]
            row_index = insert["startIndex"]
            row = paste["data"].split("\t")
            self.sheets[sheet_name].insert(row_index, row)
            self.write_calls.append({"method": "INSERT", "sheet": sheet_name, "row": row_index + 1})
            return httpx.Response(status_code=200, json={"replies": [{}, {}]})
        sheet_name = self._extract_sheet_name(request.url.path)

        if request.method == "GET":
            return httpx.Response(
                status_code=200,
                json={"values": self.sheets.get(sheet_name, [])},
            )

        body = json.loads(request.content.decode("utf-8"))
        if request.method == "POST" and request.url.path.endswith(":append"):
            rows_to_add = body.get("values") or []
            self.sheets.setdefault(sheet_name, []).extend(rows_to_add)
            self.write_calls.append({"method": "APPEND", "sheet": sheet_name, "rows": rows_to_add})
            return httpx.Response(
                status_code=200,
                json={"updates": {"updatedRows": len(rows_to_add)}},
            )

        if request.method == "PUT":
            after_values = request.url.path.split("/values/", 1)[1]
            a1 = unquote(after_values).split("!", 1)[1]
            # Parse simple cell like G2 -> col=6, row=2
            col_letters = "".join(ch for ch in a1 if ch.isalpha())
            row_num = int("".join(ch for ch in a1 if ch.isdigit()))
            col_idx = 0
            for ch in col_letters:
                col_idx = col_idx * 26 + (ord(ch.upper()) - 64)
            col_idx -= 1
            val = (body.get("values") or [[""]])[0][0]

            rows = self.sheets.setdefault(sheet_name, [])
            while len(rows) < row_num:
                rows.append([])
            while len(rows[row_num - 1]) <= col_idx:
                rows[row_num - 1].append("")
            rows[row_num - 1][col_idx] = val
            self.write_calls.append({"method": "PUT", "sheet": sheet_name, "cell": a1, "value": val})
            return httpx.Response(status_code=200, json={"updatedCells": 1})

        return httpx.Response(status_code=400, text="Unsupported request")


def _sample_sheets_data() -> dict[str, list[list[Any]]]:
    return {
        "Data_PS": [
            ["id_ps", "nama_ps", "harga_per_jam", "status"],
            ["PS5-01", "PlayStation 5", "15000", "Tersedia"],
            ["PS4-01", "PlayStation 4 Pro", "10000", "Maintenance"],
        ],
        "Pelanggan": [
            ["id", "nama_pelanggan", "no_hp"],
            ["CUST-001", "Andi", "081100001111"],
        ],
        "Penyewaan": [
            ["id_sewa", "id_ps", "nama_ps", "id_pelanggan", "nama_pelanggan", "no_hp", "tanggal_sewa", "durasi_jam", "total_bayar", "status"],
            ["RENT-0001", "PS5-01", "PlayStation 5", "CUST-001", "Andi", "081100001111", "2026-12-25T10:00:00+07:00", "2", "=H2*15000", "CONFIRMED"],
        ],
    }


async def _build_compiled_tools():
    sheets = _sample_sheets_data()
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(
        AnalyzeSpreadsheetRequest(
            business_id="biz_gs_1",
            business_name="Rental PS Nusantara",
            business_type="playstation_rental",
            spreadsheet_id="spreadsheet_abc",
            spreadsheet_name="Rental_PS_DB",
            worksheets=[
                RawWorksheetInput(sheet_name=name, sheet_id=index, headers=rows[0], sample_rows=rows[1:], total_rows=len(rows) - 1)
                for index, (name, rows) in enumerate(sheets.items())
            ],
        )
    )
    compiled = compile_agent_config(
        CompileAgentRequest(
            business_profile=BusinessProfile(
                business_id="biz_gs_1",
                business_name="Rental PS Nusantara",
                business_type="playstation_rental",
            ),
            bot_identity=BotIdentity(bot_name="Asisten PS Nusantara"),
            business_rules=BusinessRules(operating_hours="09:00 - 23:00 WIB"),
            customer_requirements=CustomerRequirements(require_name=True, require_phone=True),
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
                "update_booking",
                "get_booking_status",
                "cancel_booking",
            ],
        )
    )
    return compiled


@pytest.fixture(autouse=True)
def _reset_locks_and_cache():
    clear_runtime_action_state()
    yield
    clear_runtime_action_state()


async def test_create_booking_writes_to_google_sheets_protects_formula_and_sanitizes_injection() -> None:
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    sheets_client = GoogleSheetsClient(access_token="secret-oauth-token-123", transport=transport)
    engine = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=sheets_client,
        dry_run=False,
    )

    res = await engine.execute(
        "call_1",
        "create_booking",
        {
            "item_name": "PlayStation 5",
            "start_datetime_iso": "2026-12-25T14:00:00+07:00",
            "duration_hours": 3,
            "customer_name": "=HYPERLINK(\"http://evil\")",  # Formula injection attempt!
            "customer_phone": "081234567890",
            "customer_confirmed": True,
        },
    )

    assert res.success is True
    assert res.data["transaction_id"] == "RENT-0002"
    assert res.data["total_price"] == 45000  # 3 * 15000 dihitung deterministik dari Data_PS!
    assert "Bearer secret-oauth-token-123" in transport.seen_auth_headers

    # Verifikasi baris benar-benar tertulis ke Penyewaan & Pelanggan
    assert len(transport.sheets["Penyewaan"]) == 3
    assert len(transport.sheets["Pelanggan"]) == 3

    appended_tx = transport.sheets["Penyewaan"][1]
    assert appended_tx[0] == "RENT-0002"
    # Formula injection wajib diawali tanda petik tunggal (')
    assert appended_tx[4].startswith("'=HYPERLINK")
    # Kolom 'total_bayar' (index 8) terdeteksi berisi formula (=H2*15000) -> TIDAK BOLEH ditimpa!
    assert appended_tx[8] == ""
    assert transport.sheets["Penyewaan"][2][0] == "RENT-0001"
    assert transport.write_calls[0]["method"] == "INSERT"


async def test_concurrent_bookings_prevent_double_booking_and_idempotency_prevents_duplicates() -> None:
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    sheets_client = GoogleSheetsClient(access_token="tok-1", transport=transport)

    engine_a = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=sheets_client,
        idempotency_key="tg_update_9001",
    )
    engine_b = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=sheets_client,
        idempotency_key="tg_update_9002",
    )

    booking_args = {
        "item_name": "PlayStation 5",
        "start_datetime_iso": "2026-12-26T15:00:00+07:00",
        "duration_hours": 2,
        "customer_name": "Budi",
        "customer_phone": "081234567890",
        "customer_confirmed": True,
    }

    # 1. Dua pelanggan booking slot identik secara paralel -> TEPAT 1 sukses, 1 ditolak!
    r1, r2 = await asyncio.gather(
        engine_a.execute("c_a", "create_booking", booking_args),
        engine_b.execute("c_b", "create_booking", booking_args),
    )
    successes = [r for r in (r1, r2) if r.success]
    failures = [r for r in (r1, r2) if not r.success]
    assert len(successes) == 1
    assert len(failures) == 1
    assert failures[0].error_code == "DOUBLE_BOOKING_CONFLICT"
    assert len(transport.sheets["Penyewaan"]) == 3

    # 2. Retry webhook dengan idempotency_key sama -> kembalikan hasil sama, TANPA menambah baris!
    winning_engine = engine_a if r1.success else engine_b
    retry_res = await winning_engine.execute("c_retry", "create_booking", booking_args)
    assert retry_res.success is True
    assert retry_res.data["transaction_id"] == successes[0].data["transaction_id"]
    assert len(transport.sheets["Penyewaan"]) == 3


async def test_dry_run_mode_reads_real_sheets_but_never_writes() -> None:
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    sheets_client = GoogleSheetsClient(access_token="tok-sim", transport=transport)

    engine = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=sheets_client,
        dry_run=True,
    )

    res = await engine.execute(
        "c_dry",
        "create_booking",
        {
            "item_name": "PlayStation 5",
            "start_datetime_iso": "2026-12-27T14:00:00+07:00",
            "duration_hours": 2,
            "customer_name": "Simulator User",
            "customer_phone": "081299990000",
            "customer_confirmed": True,
        },
    )
    assert res.success is True
    assert res.data["dry_run"] is True
    assert res.data["total_price"] == 30000
    assert transport.write_calls == []  # ZERO write calls ke Google Sheets asli!
    assert len(transport.sheets["Penyewaan"]) == 2


async def test_pre_write_header_check_blocks_schema_drift_and_update_cancel_works() -> None:
    compiled = await _build_compiled_tools()

    # 1. Simulasi pemilik menghapus/mengganti nama kolom 'id_sewa' di Google Sheets
    drifted_data = _sample_sheets_data()
    drifted_data["Penyewaan"][0][0] = "kode_baru_aneh"
    transport_drift = InMemoryGoogleSheetsTransport(drifted_data)
    engine_drift = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=GoogleSheetsClient(access_token="tok", transport=transport_drift),
    )
    drift_res = await engine_drift.execute(
        "c_drift",
        "create_booking",
        {
            "item_name": "PlayStation 5",
            "start_datetime_iso": "2026-12-28T14:00:00+07:00",
            "duration_hours": 1,
            "customer_name": "Budi",
            "customer_phone": "081234567890",
            "customer_confirmed": True,
        },
    )
    assert drift_res.success is False
    assert drift_res.error_code == "SCHEMA_DRIFT_DETECTED"
    assert transport_drift.write_calls == []

    # 2. Uji cancel_booking memperbarui sel status di Google Sheets + verifikasi privasi 4 digit HP
    transport_ok = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    engine_ok = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=GoogleSheetsClient(access_token="tok", transport=transport_ok),
    )
    bad_privacy = await engine_ok.execute(
        "c_priv",
        "cancel_booking",
        {"transaction_id": "RENT-0001", "customer_phone_last4": "9999", "customer_confirmed": True},
    )
    assert bad_privacy.success is False
    assert bad_privacy.error_code == "PRIVACY_MISMATCH"

    cancel_ok = await engine_ok.execute(
        "c_can",
        "cancel_booking",
        {"transaction_id": "RENT-0001", "customer_phone_last4": "1111", "customer_confirmed": True},
    )
    assert cancel_ok.success is True
    assert transport_ok.sheets["Penyewaan"][1][9] == "CANCELLED"


async def test_agent_runtime_auto_executes_booking_to_sheets_in_single_call_without_token_leak() -> None:
    """1 panggilan process_turn dengan action_engine langsung menulis booking ke Sheets & balas final."""
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    secret_token = "SUPER-SECRET-GOOGLE-OAUTH-TOKEN-999"
    engine = GoogleSheetsActionEngine(
        business_id="biz_gs_1",
        spreadsheet_id="spreadsheet_abc",
        tools=compiled.tools,
        sheets_client=GoogleSheetsClient(access_token=secret_token, transport=transport),
    )

    seen_prompts: list[str] = []

    def llm_handler(sys_prompt: str, messages: list[LLMMessage], _tools: list[LLMToolSpec] | None) -> LLMResponse:
        seen_prompts.append(sys_prompt + " ".join(m.content for m in messages))
        usage = TokenUsageSummary(provider="mock", model="mock-v1", prompt_tokens=30, completion_tokens=15, total_tokens=45)
        if messages[-1].role == "tool":
            parsed = json.loads(messages[-1].content)
            tx_id = parsed["data"]["transaction_id"]
            total = parsed["data"]["total_price"]
            return LLMResponse(
                text=f"Siap! Pesanan PS5 Anda tercatat dengan kode {tx_id}, total Rp{total}.",
                tool_calls=[],
                usage=usage,
            )
        return LLMResponse(
            text=None,
            tool_calls=[
                LLMToolCall(
                    id="call_auto_book",
                    name="create_booking",
                    arguments={
                        "item_name": "PlayStation 5",
                        "start_datetime_iso": "2026-12-29T14:00:00+07:00",
                        "duration_hours": 3,
                        "customer_name": "Dino",
                        "customer_phone": "081988887777",
                        "customer_confirmed": True,
                    },
                )
            ],
            usage=usage,
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=llm_handler))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_gs_1",
            conversation_id="conv_auto_1",
            agent=RuntimeAgentContext(
                agent_id="agent_1",
                agent_version=1,
                compiled_system_prompt=compiled.compiled_system_prompt,
                tools=compiled.tools,
                current_local_datetime_iso="2026-12-25T18:00:00+07:00",
            ),
            pending_confirmation=PendingConfirmation(
                tool_name="create_booking",
                summary="Konfirmasi PS5 3 jam",
                arguments={"item_name": "PlayStation 5"},
                expires_at_iso="2026-12-25T18:15:00+07:00",
            ),
            user_message="Ya, setuju lanjutkan bookingnya!",
            sheets_context=SheetsExecutionContext(spreadsheet_id="spreadsheet_abc", dry_run=False),
        ),
        action_engine=engine,
    )

    assert resp.action == "reply"
    assert "RENT-0002" in (resp.reply_text or "")
    assert "45000" in (resp.reply_text or "")
    assert len(resp.executed_actions) == 1
    assert resp.executed_actions[0].tool_name == "create_booking"
    assert resp.executed_actions[0].success is True
    assert resp.updated_pending_confirmation is None
    assert len(transport.sheets["Penyewaan"]) == 3
    # Pastikan token Google OAuth TIDAK PERNAH bocor ke LLM prompt!
    assert all(secret_token not in text for text in seen_prompts)


async def test_chat_turn_api_requires_google_token_header_when_sheets_context_sent() -> None:
    compiled = await _build_compiled_tools()
    payload = ChatTurnRequest(
        business_id="biz_gs_1",
        conversation_id="conv_api_err",
        agent=RuntimeAgentContext(
            agent_id="agent_1",
            agent_version=1,
            compiled_system_prompt=compiled.compiled_system_prompt,
            tools=compiled.tools,
            current_local_datetime_iso="2026-12-25T18:00:00+07:00",
        ),
        user_message="Halo",
        sheets_context=SheetsExecutionContext(spreadsheet_id="spreadsheet_abc", dry_run=True),
    ).model_dump()

    resp = client.post(
        "/ai/v1/chat/turn",
        json=payload,
        headers={"X-Internal-Service-Key": VALID_KEY},
    )
    assert resp.status_code == 400
    assert resp.json()["detail"]["code"] == "MISSING_GOOGLE_ACCESS_TOKEN"
