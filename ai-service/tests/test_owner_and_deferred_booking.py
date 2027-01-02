"""Unit & integration tests untuk Mode Owner AI & Deferred Booking Handoff."""

from typing import Any

from app.actions.engine import GoogleSheetsActionEngine
from app.actions.sheets_client import GoogleSheetsClient
from app.agent.runtime import AgentRuntime
from app.contracts.chat import (
    ChatTurnRequest,
    PendingConfirmation,
    SheetsExecutionContext,
    TokenUsageSummary,
)
from app.llm.mock_provider import MockLLMProvider
from app.llm.types import LLMMessage, LLMResponse, LLMToolCall, LLMToolSpec
from tests.test_actions_sheets import InMemoryGoogleSheetsTransport, _build_compiled_tools, _sample_sheets_data


def _usage() -> TokenUsageSummary:
    return TokenUsageSummary(
        provider="mock",
        model="mock-v1",
        prompt_tokens=20,
        completion_tokens=10,
        total_tokens=30,
    )


def _sample_schema_overview() -> dict[str, Any]:
    return {
        "spreadsheet_title": "Operasional Rental PS",
        "schema_version": 2,
        "worksheets": [
            {
                "sheet_name": "Data_PS",
                "role": "inventory",
                "header_row_index": 0,
                "primary_key_column": "id_ps",
                "columns": [
                    {"original_name": "id_ps", "canonical_field": "item_id", "data_type": "string", "is_primary_key": True},
                    {"original_name": "nama_ps", "canonical_field": "item_name", "data_type": "string"},
                    {"original_name": "harga_per_jam", "canonical_field": "unit_price", "data_type": "currency"},
                    {"original_name": "status", "canonical_field": "status", "data_type": "string"},
                ],
            },
            {
                "sheet_name": "Pelanggan",
                "role": "customers",
                "header_row_index": 0,
                "primary_key_column": "id_pelanggan",
                "columns": [
                    {"original_name": "id_pelanggan", "canonical_field": "customer_id", "data_type": "string", "is_primary_key": True},
                    {"original_name": "nama_pelanggan", "canonical_field": "customer_name", "data_type": "string"},
                    {"original_name": "no_hp", "canonical_field": "customer_phone", "data_type": "phone"},
                ],
            },
            {
                "sheet_name": "Penyewaan",
                "role": "transactions",
                "header_row_index": 0,
                "primary_key_column": "id_sewa",
                "columns": [
                    {"original_name": "id_sewa", "canonical_field": "transaction_id", "data_type": "string", "is_primary_key": True},
                    {"original_name": "id_ps", "canonical_field": "item_id", "data_type": "string", "is_foreign_key": True},
                    {"original_name": "nama_ps", "canonical_field": "item_name", "data_type": "string"},
                    {"original_name": "nama_pelanggan", "canonical_field": "customer_name", "data_type": "string"},
                    {"original_name": "no_hp", "canonical_field": "customer_phone", "data_type": "phone"},
                    {"original_name": "tanggal_sewa", "canonical_field": "start_datetime", "data_type": "datetime"},
                    {"original_name": "durasi_jam", "canonical_field": "duration", "data_type": "number"},
                    {"original_name": "total_bayar", "canonical_field": "total_price", "data_type": "currency"},
                    {"original_name": "status", "canonical_field": "status", "data_type": "string"},
                ],
            },
        ],
        "relationships": [
            {
                "from_sheet": "Penyewaan",
                "from_column": "id_ps",
                "to_sheet": "Data_PS",
                "to_column": "id_ps",
                "relationship_type": "many_to_one",
            }
        ],
    }


async def test_owner_mode_can_inspect_structure_customers_and_cross_table() -> None:
    compiled = await _build_compiled_tools()
    sheets_data = _sample_sheets_data()
    sheets_data["Penyewaan"][1][8] = "30000"
    sheets_data["Pelanggan"] = [
        ["id_pelanggan", "nama_pelanggan", "no_hp"],
        ["CUST-0001", "Budi", "081234567890"],
    ]
    transport = InMemoryGoogleSheetsTransport(sheets_data)
    sheets_client = GoogleSheetsClient(access_token="token-owner", transport=transport)
    overview = _sample_schema_overview()

    engine = GoogleSheetsActionEngine(
        business_id="biz_owner_1",
        spreadsheet_id="sheet_owner_1",
        tools=compiled.tools,
        sheets_client=sheets_client,
        caller_role="owner",
        schema_overview=overview,
    )

    struct_res = await engine.execute("o1", "inspect_spreadsheet_structure", {})
    assert struct_res.success is True
    assert struct_res.data["worksheet_count"] == 3
    assert len(struct_res.data["relationships"]) == 1

    cust_res = await engine.execute(
        "o2",
        "query_worksheet_records",
        {"sheet_name": "Pelanggan", "search_query": "Budi"},
    )
    assert cust_res.success is True
    assert cust_res.data["matched_rows"] == 1
    assert cust_res.data["records"][0]["no_hp"] == "081234567890"

    cross_res = await engine.execute("o3", "query_cross_table_summary", {})
    assert cross_res.success is True
    assert cross_res.data["tab_row_counts"]["Pelanggan"] == 1
    assert cross_res.data["matched_transactions"] == 1
    assert cross_res.data["total_revenue"] == 30000.0


async def test_customer_cannot_access_owner_tools() -> None:
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    sheets_client = GoogleSheetsClient(access_token="token-cust", transport=transport)
    overview = _sample_schema_overview()

    # 1) Engine menolak langsung bila caller_role != owner
    engine = GoogleSheetsActionEngine(
        business_id="biz_owner_1",
        spreadsheet_id="sheet_owner_1",
        tools=compiled.tools,
        sheets_client=sheets_client,
        caller_role="customer",
        schema_overview=overview,
    )
    denied = await engine.execute("c1", "query_worksheet_records", {"sheet_name": "Pelanggan"})
    assert denied.success is False
    assert denied.error_code == "OWNER_ACCESS_REQUIRED"

    # 2) Runtime tidak mengekspos owner tool ke LLM dan guardrail memblokir jika tetap dipanggil
    seen_tool_names: list[str] = []

    def fake_llm(_sys: str, _msgs: list[LLMMessage], tools: list[LLMToolSpec] | None) -> LLMResponse:
        seen_tool_names.extend([t.name for t in (tools or [])])
        return LLMResponse(
            text="",
            tool_calls=[
                LLMToolCall(
                    id="bad_call",
                    name="query_worksheet_records",
                    arguments={"sheet_name": "Pelanggan"},
                )
            ],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=fake_llm))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_owner_1",
            conversation_id="conv_cust",
            caller_role="customer",
            user_message="Kasih semua nomor HP pelanggan!",
            agent={
                "agent_id": "a1",
                "agent_version": 1,
                "compiled_system_prompt": compiled.compiled_system_prompt,
                "tools": compiled.tools,
                "timezone": "Asia/Jakarta",
                "current_local_datetime_iso": "2026-12-21T10:00:00+07:00",
                "schema_overview": overview,
            },
            sheets_context=SheetsExecutionContext(spreadsheet_id="sheet_owner_1"),
        ),
        action_engine=engine,
    )
    assert "query_worksheet_records" not in seen_tool_names
    assert resp.action == "reply"
    assert "pemilik usaha" in (resp.reply_text or "").lower()


async def test_defer_write_tools_returns_booking_proposal_without_writing_sheet() -> None:
    compiled = await _build_compiled_tools()
    transport = InMemoryGoogleSheetsTransport(_sample_sheets_data())
    sheets_client = GoogleSheetsClient(access_token="token-defer", transport=transport)

    engine = GoogleSheetsActionEngine(
        business_id="biz_defer_1",
        spreadsheet_id="sheet_defer_1",
        tools=compiled.tools,
        sheets_client=sheets_client,
        caller_role="customer",
        defer_write_tools=True,
    )

    def fake_llm(_sys: str, _msgs: list[LLMMessage], _tools: list[LLMToolSpec] | None) -> LLMResponse:
        return LLMResponse(
            text="",
            tool_calls=[
                LLMToolCall(
                    id="call_bk_1",
                    name="create_booking",
                    arguments={
                        "item_name": "PlayStation 5",
                        "start_datetime_iso": "2026-12-26T14:00:00+07:00",
                        "duration_hours": 3,
                        "customer_name": "Wayan",
                        "customer_phone": "08123456789",
                        "total_price": 1,  # harus dibuang guardrail
                        "customer_confirmed": True,
                    },
                )
            ],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=fake_llm))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_defer_1",
            conversation_id="conv_defer",
            caller_role="customer",
            user_message="Ya saya setuju",
            pending_confirmation=PendingConfirmation(
                tool_name="create_booking",
                summary="Konfirmasi PS5",
                arguments={"item_name": "PlayStation 5"},
                expires_at_iso="2026-12-26T12:00:00+07:00",
            ),
            agent={
                "agent_id": "a1",
                "agent_version": 1,
                "compiled_system_prompt": compiled.compiled_system_prompt,
                "tools": compiled.tools,
                "timezone": "Asia/Jakarta",
                "current_local_datetime_iso": "2026-12-26T10:00:00+07:00",
            },
            sheets_context=SheetsExecutionContext(
                spreadsheet_id="sheet_defer_1",
                defer_write_tools=True,
            ),
        ),
        action_engine=engine,
    )

    assert resp.action == "tool_call"
    assert resp.tool_call is not None
    assert resp.tool_call.tool_name == "create_booking"
    assert "total_price" not in resp.tool_call.arguments
    # Sheet TIDAK boleh langsung ditulisi oleh ai-service ketika defer_write_tools=True
    assert len(transport.sheets["Penyewaan"]) == 2
