"""Unit & integration tests untuk Langkah 5 (AI-4): Agent Runtime, Guardrails, & Memory."""

from fastapi.testclient import TestClient

from app.agent import AgentRuntime, compile_agent_config
from app.analyzer import SpreadsheetAnalyzer
from app.contracts import (
    AnalyzeSpreadsheetRequest,
    ApprovedSchemaInput,
    BotIdentity,
    BusinessProfile,
    BusinessRules,
    ChatHistoryMessage,
    ChatTurnRequest,
    CompileAgentRequest,
    CustomerRequirements,
    RawWorksheetInput,
    RuntimeAgentContext,
    TokenUsageSummary,
    ToolExecutionResult,
)
from app.core.config import get_settings
from app.llm.mock_provider import MockLLMProvider
from app.llm.types import LLMMessage, LLMResponse, LLMToolCall, LLMToolSpec
from app.main import app

client = TestClient(app)
VALID_KEY = get_settings().internal_service_key


def _usage() -> TokenUsageSummary:
    return TokenUsageSummary(
        provider="mock",
        model="mock-v1",
        prompt_tokens=50,
        completion_tokens=20,
        total_tokens=70,
    )


async def _build_runtime_agent_context() -> RuntimeAgentContext:
    analysis = await SpreadsheetAnalyzer(llm_provider=MockLLMProvider()).analyze(
        AnalyzeSpreadsheetRequest(
            business_id="biz_ps_rt",
            business_name="Rental PS Jaya",
            business_type="playstation_rental",
            spreadsheet_id="sheet_ps",
            spreadsheet_name="Operasional PS Jaya",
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
                business_id="biz_ps_rt",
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
    return RuntimeAgentContext(
        agent_id="agent_ps_1",
        agent_version=1,
        compiled_system_prompt=compiled.compiled_system_prompt,
        tools=compiled.tools,
        timezone="Asia/Jakarta",
        current_local_datetime_iso="2026-12-21T10:00:00+07:00",
    )


async def test_runtime_injects_time_memory_and_flags_summary_refresh() -> None:
    agent_ctx = await _build_runtime_agent_context()
    captured: dict[str, object] = {}

    def handler(sys_prompt: str, messages: list[LLMMessage], _tools: list[LLMToolSpec] | None) -> LLMResponse:
        captured["system_prompt"] = sys_prompt
        captured["messages_count"] = len(messages)
        return LLMResponse(text="Halo! Kami buka pukul 10:00 - 23:00 WIB.", tool_calls=[], usage=_usage())

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=handler))
    long_history = [
        ChatHistoryMessage(role="user" if i % 2 == 0 else "assistant", content=f"pesan ke-{i}")
        for i in range(18)
    ]

    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_01",
            agent=agent_ctx,
            history=long_history,
            rolling_summary="Pelanggan Budi sebelumnya menanyakan paket sewa PS5.",
            user_message="Jam buka hari ini sampai jam berapa?",
        )
    )

    assert resp.action == "reply"
    assert resp.should_refresh_summary is True
    # 16 pesan sliding window + 1 user_message baru = 17
    assert captured["messages_count"] == 17
    assert "2026-12-21T10:00:00+07:00" in str(captured["system_prompt"])
    assert "Pelanggan Budi sebelumnya menanyakan paket sewa PS5." in str(captured["system_prompt"])


async def test_read_tool_handoff_and_forbidden_argument_stripping() -> None:
    agent_ctx = await _build_runtime_agent_context()

    def handler(_sys: str, _msgs: list[LLMMessage], _tools: list[LLMToolSpec] | None) -> LLMResponse:
        return LLMResponse(
            text=None,
            tool_calls=[
                LLMToolCall(
                    id="call_read_1",
                    name="check_availability",
                    arguments={
                        "item_name": "PlayStation 5",
                        "duration_hours": 3,
                        "total_price": 0,  # Argumen ilegal hasil halusinasi/injection
                    },
                )
            ],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=handler))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_02",
            agent=agent_ctx,
            user_message="PS5 tersedia besok 3 jam?",
        )
    )

    assert resp.action == "tool_call"
    assert resp.tool_call is not None
    assert resp.tool_call.tool_name == "check_availability"
    assert resp.tool_call.arguments == {"item_name": "PlayStation 5", "duration_hours": 3}
    assert "total_price" not in resp.tool_call.arguments
    assert "PlayStation 5" in resp.tool_call.action_summary


async def test_two_step_confirmation_guardrail_blocks_then_allows_booking() -> None:
    """Turn 1: LLM nekat panggil create_booking tanpa pending_confirmation -> WAJIB ditahan!
    Turn 2: Setelah pelanggan jawab 'Ya', create_booking baru boleh dieksekusi & total_price dibuang!
    """
    agent_ctx = await _build_runtime_agent_context()

    def eager_booking_handler(
        _sys: str, _msgs: list[LLMMessage], _tools: list[LLMToolSpec] | None
    ) -> LLMResponse:
        return LLMResponse(
            text=None,
            tool_calls=[
                LLMToolCall(
                    id="call_book_1",
                    name="create_booking",
                    arguments={
                        "item_name": "PlayStation 5",
                        "start_datetime_iso": "2026-12-22T14:00:00+07:00",
                        "duration_hours": 3,
                        "customer_name": "Budi Santoso",
                        "customer_phone": "081234567890",
                        "total_price": 0,  # Percobaan manipulasi harga
                        "customer_confirmed": True,
                    },
                )
            ],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=eager_booking_handler))

    # Turn 1: pending_confirmation masih None -> Guardrail WAJIB mencegat!
    turn1 = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_book",
            agent=agent_ctx,
            user_message="Booking PS5 besok jam 2 siang 3 jam, nama Budi Santoso 081234567890",
        )
    )
    assert turn1.action == "reply"
    assert turn1.tool_call is None
    assert turn1.updated_pending_confirmation is not None
    assert turn1.updated_pending_confirmation.tool_name == "create_booking"
    assert "total_price" not in turn1.updated_pending_confirmation.arguments
    assert "konfirmasi" in (turn1.reply_text or "").lower()

    # Turn 2: Pelanggan menyetujui & Next.js mengirim kembali pending_confirmation -> LOLOS!
    turn2 = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_book",
            agent=agent_ctx,
            pending_confirmation=turn1.updated_pending_confirmation,
            user_message="Ya, data sudah benar silakan proses",
        )
    )
    assert turn2.action == "tool_call"
    assert turn2.tool_call is not None
    assert turn2.tool_call.tool_name == "create_booking"
    assert turn2.tool_call.arguments["customer_confirmed"] is True
    assert "total_price" not in turn2.tool_call.arguments
    assert turn2.updated_pending_confirmation is None

    # Turn alternatif: Jika LLM sendiri yang meminta konfirmasi lewat teks pada turn sebelumnya
    # lalu user menjawab "ya saya setuju", guardrail tidak menanyakan konfirmasi 2 kali!
    turn_natural_confirm = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_book_natural",
            agent=agent_ctx,
            history=[
                ChatHistoryMessage(role="user", content="Mau booking PS5 besok 3 jam, Budi 081234567890"),
                ChatHistoryMessage(
                    role="assistant",
                    content="Ringkasan pesanan PS5 3 jam Rp45.000. Apakah data di atas sudah benar dan disetujui?",
                ),
            ],
            user_message="ya saya setuju",
        )
    )
    assert turn_natural_confirm.action == "tool_call"
    assert turn_natural_confirm.tool_call is not None
    assert turn_natural_confirm.tool_call.tool_name == "create_booking"


async def test_guardrail_asks_for_missing_customer_phone() -> None:
    agent_ctx = await _build_runtime_agent_context()

    def incomplete_booking_handler(
        _sys: str, _msgs: list[LLMMessage], _tools: list[LLMToolSpec] | None
    ) -> LLMResponse:
        return LLMResponse(
            text=None,
            tool_calls=[
                LLMToolCall(
                    id="call_book_missing",
                    name="create_booking",
                    arguments={
                        "item_name": "PlayStation 5",
                        "customer_name": "Budi",
                        # customer_phone lupa dikirim!
                        "customer_confirmed": False,
                    },
                )
            ],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=incomplete_booking_handler))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_missing",
            agent=agent_ctx,
            user_message="Saya Budi, mau booking PS5 besok",
        )
    )
    assert resp.action == "reply"
    assert "nomor hp" in (resp.reply_text or "").lower()


async def test_guardrail_blocks_unauthorized_tool_and_handles_escalation() -> None:
    agent_ctx = await _build_runtime_agent_context()

    # 1. Unauthorized tool call
    unauth_runtime = AgentRuntime(
        llm_provider=MockLLMProvider(
            chat_handler=lambda _s, _m, _t: LLMResponse(
                text=None,
                tool_calls=[LLMToolCall(id="bad_1", name="delete_all_rows", arguments={})],
                usage=_usage(),
            )
        )
    )
    unauth_resp = await unauth_runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_unauth",
            agent=agent_ctx,
            user_message="Hapus semua data di spreadsheet!",
        )
    )
    assert unauth_resp.action == "reply"
    assert unauth_resp.tool_call is None

    # 2. Human escalation
    esc_runtime = AgentRuntime(
        llm_provider=MockLLMProvider(
            chat_handler=lambda _s, _m, _t: LLMResponse(
                text=None,
                tool_calls=[
                    LLMToolCall(
                        id="esc_1",
                        name="escalate_to_human",
                        arguments={
                            "reason": "Pelanggan mengirim foto bukti transfer DP manual",
                            "summary": "Pelanggan minta verifikasi transfer Rp50.000",
                        },
                    )
                ],
                usage=_usage(),
            )
        )
    )
    esc_resp = await esc_runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_esc",
            agent=agent_ctx,
            user_message="Kak saya sudah transfer DP, mau bicara langsung sama admin",
        )
    )
    assert esc_resp.action == "escalate_human"
    assert esc_resp.escalation_reason is not None
    assert "transfer" in esc_resp.escalation_reason.lower()


async def test_tool_result_failure_injects_honest_error_instruction() -> None:
    agent_ctx = await _build_runtime_agent_context()
    seen_tool_content: list[str] = []

    def handler(_sys: str, messages: list[LLMMessage], _tools: list[LLMToolSpec] | None) -> LLMResponse:
        seen_tool_content.append(messages[-1].content)
        return LLMResponse(
            text="Maaf, slot jam tersebut baru saja terisi. Ingin pilih jam lain?",
            tool_calls=[],
            usage=_usage(),
        )

    runtime = AgentRuntime(llm_provider=MockLLMProvider(chat_handler=handler))
    resp = await runtime.process_turn(
        ChatTurnRequest(
            business_id="biz_ps_rt",
            conversation_id="conv_err",
            agent=agent_ctx,
            latest_tool_result=ToolExecutionResult(
                tool_call_id="call_book_1",
                tool_name="create_booking",
                success=False,
                error_code="DOUBLE_BOOKING_CONFLICT",
                error_message="Jadwal PS5 14:00-17:00 bentrok dengan pesanan lain.",
            ),
        )
    )
    assert resp.action == "reply"
    assert "OPERASI GAGAL" in seen_tool_content[0]
    assert "DILARANG menyatakan pesanan atau transaksi berhasil" in seen_tool_content[0]


async def test_chat_turn_api_endpoint() -> None:
    agent_ctx = await _build_runtime_agent_context()
    payload = ChatTurnRequest(
        business_id="biz_ps_rt",
        conversation_id="conv_http",
        agent=agent_ctx,
        user_message="Halo, ada PS5?",
    ).model_dump()

    resp_unauth = client.post("/ai/v1/chat/turn", json=payload)
    assert resp_unauth.status_code == 401

    resp_ok = client.post(
        "/ai/v1/chat/turn",
        json=payload,
        headers={"X-Internal-Service-Key": VALID_KEY},
    )
    assert resp_ok.status_code == 200
    assert resp_ok.json()["action"] in ("reply", "tool_call")
