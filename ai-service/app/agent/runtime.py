"""AI Agent Runtime Engine: memproses percakapan dengan 2 mode fleksibel.

Mode 1 (Auto-Execute Google Sheets — Direkomendasikan, 1x panggil dari Next.js):
  Jika `action_engine` diberikan (via `sheets_context` + `X-Google-Access-Token`),
  `AgentRuntime` menjalankan loop internal hingga maks 4 putaran:
  LLM -> Guardrails -> GoogleSheetsActionEngine (baca/tulis Sheets) -> LLM -> Balasan Final!

Mode 2 (Tool-Call Handoff — Backward Compatible):
  Jika `action_engine` adalah None, `AgentRuntime` mengembalikan `action="tool_call"`
  agar pemanggil mengeksekusi tool secara eksternal.
"""

import json
from typing import Protocol

from app.agent.guardrails import apply_runtime_guardrails
from app.agent.owner_tools import OWNER_ONLY_TOOL_NAMES, build_owner_tools
from app.contracts.chat import (
    ChatTurnRequest,
    ChatTurnResponse,
    ExecutedActionLog,
    ToolExecutionResult,
)
from app.contracts.spreadsheet import TokenUsageSummary
from app.llm.base import BaseLLMProvider
from app.llm.types import LLMMessage, LLMToolCall, LLMToolSpec

MAX_HISTORY_MESSAGES = 16
SUMMARY_REFRESH_THRESHOLD = 16
MAX_AGENT_TOOL_STEPS = 4


class ActionExecutorProtocol(Protocol):
    """Kontrak minimal bagi eksekutor tool agar mudah diuji maupun diganti."""

    dry_run: bool
    defer_write_tools: bool

    async def execute(
        self,
        tool_call_id: str,
        tool_name: str,
        arguments: dict,
    ) -> ToolExecutionResult: ...


def _sum_token_usage(usages: list[TokenUsageSummary | None]) -> TokenUsageSummary | None:
    valid = [u for u in usages if u is not None]
    if not valid:
        return None
    return TokenUsageSummary(
        provider=valid[-1].provider,
        model=valid[-1].model,
        prompt_tokens=sum(u.prompt_tokens for u in valid),
        completion_tokens=sum(u.completion_tokens for u in valid),
        total_tokens=sum(u.total_tokens for u in valid),
        estimated_cost_usd=round(sum(u.estimated_cost_usd for u in valid), 6),
    )


def _build_runtime_system_prompt(request: ChatTurnRequest) -> str:
    """Menyuntikkan konteks waktu lokal, ringkasan memori, dan konfirmasi tertunda ke system prompt."""
    blocks: list[str] = [
        request.agent.compiled_system_prompt.strip(),
        "",
        "=== KONTEKS RUNTIME SAAT INI ===",
        f"- Waktu Lokal Bisnis: {request.agent.current_local_datetime_iso} (Timezone: {request.agent.timezone})",
        "- Gunakan waktu lokal di atas saat menafsirkan kata relatif seperti 'hari ini', 'besok', atau 'jam 2 siang'.",
    ]

    if request.caller_role == "owner":
        blocks.extend(
            [
                "",
                "=== MODE OWNER TERVERIFIKASI (CHAT PRIBADI) ===",
                "- Pengirim pesan ini adalah PEMILIK USAHA yang sudah terverifikasi melalui bot Telegram.",
                "- Kamu BOLEH menjawab pertanyaan tentang semua tab, nama kolom, tipe data, relasi antartabel, "
                "ringkasan operasional, data pelanggan, dan analisis lintas tabel menggunakan tool owner yang tersedia.",
                "- Gunakan `inspect_spreadsheet_structure` untuk struktur/kolom/relasi, `query_worksheet_records` "
                "untuk isi & ringkasan satu tab, dan `query_cross_table_summary` untuk pertanyaan lintas tabel.",
                "- Tetap dilarang mengarang angka di luar hasil tool.",
            ]
        )
    else:
        blocks.extend(
            [
                "",
                "=== BATASAN PRIVASI PELANGGAN ===",
                "- Pengirim pesan adalah PELANGGAN biasa, BUKAN pemilik usaha.",
                "- DILARANG memberikan data pribadi pelanggan lain (nama, nomor telepon, daftar pelanggan, atau omzet bisnis).",
            ]
        )

    if request.rolling_summary and request.rolling_summary.strip():
        blocks.extend(
            [
                "",
                "=== RINGKASAN PERCAKAPAN SEBELUMNYA (MEMORY) ===",
                request.rolling_summary.strip(),
            ]
        )

    if request.pending_confirmation is not None:
        pc = request.pending_confirmation
        blocks.extend(
            [
                "",
                "=== KONFIRMASI TRANSAKSI TERTUNDA ===",
                f"- Tool menunggu persetujuan: {pc.tool_name}",
                f"- Argumen yang menunggu konfirmasi: {json.dumps(pc.arguments, ensure_ascii=False)}",
                "- Jika pelanggan menyatakan SETUJU/YA, panggil tool tersebut dengan `customer_confirmed: true`.",
                "- Jika pelanggan menolak/membatalkan, JANGAN panggil tool dan konfirmasi pembatalannya dengan sopan.",
            ]
        )

    return "\n".join(blocks).strip()


def _format_tool_result_content(result: ToolExecutionResult) -> str:
    """Memformat hasil eksekusi Business Action Engine sebagai JSON terstruktur untuk LLM."""
    payload: dict[str, object] = {
        "tool_name": result.tool_name,
        "success": result.success,
    }
    if result.success:
        payload["data"] = result.data
        payload["instruction"] = (
            "Sampaikan hasil aktual di atas kepada pelanggan secara ramah dan akurat. "
            "Jangan mengarang angka atau ID di luar data ini."
        )
    else:
        payload["error_code"] = result.error_code or "ACTION_FAILED"
        payload["error_message"] = result.error_message or "Terjadi kendala saat memproses permintaan."
        payload["instruction"] = (
            "OPERASI GAGAL. Sampaikan kegagalan ini secara jujur dan sopan kepada pelanggan. "
            "DILARANG menyatakan pesanan atau transaksi berhasil."
        )
    return json.dumps(payload, ensure_ascii=False)


def _build_llm_messages(request: ChatTurnRequest) -> tuple[list[LLMMessage], bool]:
    """Mengubah riwayat + pesan terbaru menjadi daftar `LLMMessage` dengan sliding window."""
    should_refresh_summary = len(request.history) >= SUMMARY_REFRESH_THRESHOLD
    recent_history = request.history[-MAX_HISTORY_MESSAGES:]

    messages: list[LLMMessage] = [
        LLMMessage(
            role=item.role,
            content=item.content,
            tool_name=item.tool_name,
            tool_call_id=item.tool_call_id,
        )
        for item in recent_history
    ]

    if request.user_message and request.user_message.strip():
        messages.append(
            LLMMessage(
                role="user",
                content=request.user_message.strip(),
            )
        )

    if request.latest_tool_result is not None:
        res = request.latest_tool_result
        messages.append(
            LLMMessage(
                role="tool",
                tool_name=res.tool_name,
                tool_call_id=res.tool_call_id,
                content=_format_tool_result_content(res),
            )
        )

    return messages, should_refresh_summary


class AgentRuntime:
    """Mesin eksekusi percakapan AI Agent (mendukung Auto-Execute Google Sheets & Handoff)."""

    def __init__(self, llm_provider: BaseLLMProvider) -> None:
        self.llm_provider = llm_provider

    async def process_turn(
        self,
        request: ChatTurnRequest,
        *,
        action_engine: ActionExecutorProtocol | None = None,
    ) -> ChatTurnResponse:
        """Memproses percakapan & mengembalikan keputusan aman (`ChatTurnResponse`)."""
        base_tools = [
            t
            for t in request.agent.tools
            if t.enabled and (request.caller_role == "owner" or t.tool_name not in OWNER_ONLY_TOOL_NAMES)
        ]
        if request.caller_role == "owner":
            existing_names = {t.tool_name for t in base_tools}
            for owner_tool in build_owner_tools(request.agent.schema_overview):
                if owner_tool.tool_name not in existing_names:
                    base_tools.append(owner_tool)

        effective_request = request.model_copy(
            update={"agent": request.agent.model_copy(update={"tools": base_tools})}
        )
        tools_by_name = {t.tool_name: t for t in base_tools}

        messages, should_refresh_summary = _build_llm_messages(effective_request)
        tool_specs = [
            LLMToolSpec(
                name=t.tool_name,
                description=t.description,
                parameters=t.input_schema,
            )
            for t in base_tools
        ]

        # Mode Handoff (tanpa action_engine): 1 giliran LLM -> Guardrails -> kembalikan ke pemanggil
        if action_engine is None:
            runtime_system_prompt = _build_runtime_system_prompt(effective_request)
            llm_response = await self.llm_provider.chat_with_tools(
                system_prompt=runtime_system_prompt,
                messages=messages,
                tools=tool_specs,
                temperature=0.2,
            )
            return apply_runtime_guardrails(
                request=effective_request,
                llm_response=llm_response,
                should_refresh_summary=should_refresh_summary,
            )

        # Mode Auto-Execute Google Sheets: loop internal hingga maks 4 langkah
        executed_actions: list[ExecutedActionLog] = []
        usages: list[TokenUsageSummary | None] = []
        working_request = effective_request
        last_response: ChatTurnResponse | None = None

        for _ in range(MAX_AGENT_TOOL_STEPS):
            runtime_system_prompt = _build_runtime_system_prompt(working_request)
            llm_response = await self.llm_provider.chat_with_tools(
                system_prompt=runtime_system_prompt,
                messages=messages,
                tools=tool_specs,
                temperature=0.2,
            )
            usages.append(llm_response.usage)

            step_resp = apply_runtime_guardrails(
                request=working_request,
                llm_response=llm_response,
                should_refresh_summary=should_refresh_summary,
            )
            last_response = step_resp

            if step_resp.action != "tool_call" or step_resp.tool_call is None:
                return step_resp.model_copy(
                    update={
                        "executed_actions": executed_actions,
                        "usage": _sum_token_usage(usages),
                    }
                )

            tc = step_resp.tool_call
            tc_def = tools_by_name.get(tc.tool_name)
            if getattr(action_engine, "defer_write_tools", False) and tc_def and tc_def.action_type == "write":
                return step_resp.model_copy(
                    update={
                        "executed_actions": executed_actions,
                        "usage": _sum_token_usage(usages),
                    }
                )

            tool_res = await action_engine.execute(tc.tool_call_id, tc.tool_name, tc.arguments)
            executed_actions.append(
                ExecutedActionLog(
                    tool_call_id=tc.tool_call_id,
                    tool_name=tc.tool_name,
                    action_summary=tc.action_summary,
                    success=tool_res.success,
                    dry_run=action_engine.dry_run,
                    data=tool_res.data,
                    error_code=tool_res.error_code,
                    error_message=tool_res.error_message,
                )
            )

            # Masukkan jejak tool call + hasil faktualnya agar LLM menyusun balasan final
            original_call = next(
                (call for call in llm_response.tool_calls if call.id == tc.tool_call_id),
                None,
            )
            messages.append(
                LLMMessage(
                    role="assistant",
                    content="",
                    tool_calls=[
                        LLMToolCall(
                            id=tc.tool_call_id,
                            name=tc.tool_name,
                            arguments=tc.arguments,
                            thought_signature=(
                                original_call.thought_signature if original_call else None
                            ),
                        )
                    ],
                )
            )
            messages.append(
                LLMMessage(
                    role="tool",
                    tool_name=tc.tool_name,
                    tool_call_id=tc.tool_call_id,
                    content=_format_tool_result_content(tool_res),
                )
            )
            working_request = working_request.model_copy(
                update={"pending_confirmation": step_resp.updated_pending_confirmation}
            )

        # Fallback aman bila mencapai batas 4 langkah tool call tanpa teks final
        return ChatTurnResponse(
            action="reply",
            reply_text=(
                "Permintaan Anda sudah diproses oleh sistem, tetapi saya membutuhkan klarifikasi "
                "singkat untuk langkah selanjutnya. Ada yang bisa saya bantu lagi?"
            ),
            updated_pending_confirmation=(
                last_response.updated_pending_confirmation if last_response else None
            ),
            executed_actions=executed_actions,
            should_refresh_summary=should_refresh_summary,
            usage=_sum_token_usage(usages),
        )
