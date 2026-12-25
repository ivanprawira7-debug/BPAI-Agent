"""MockLLMProvider: adapter 100% gratis & offline untuk unit test dan simulasi lokal."""

from collections.abc import Callable
from typing import Any

from app.contracts.spreadsheet import TokenUsageSummary
from app.llm.base import BaseLLMProvider, SchemaT
from app.llm.types import (
    LLMMessage,
    LLMResponse,
    LLMStructuredOutputError,
    LLMToolCall,
    LLMToolSpec,
)


class MockLLMProvider(BaseLLMProvider):
    """Provider tiruan yang deterministik untuk pengujian otomatis tanpa kuota API.

    Anda dapat menyuntikkan handler kustom (`structured_handler` / `chat_handler`)
    pada unit test, atau memakai perilaku bawaan untuk eksperimen cepat.
    """

    provider_name = "mock"

    def __init__(
        self,
        *,
        model: str = "mock-v1",
        structured_handler: Callable[[str, str, type[Any]], dict[str, Any]] | None = None,
        chat_handler: Callable[[str, list[LLMMessage], list[LLMToolSpec] | None], LLMResponse]
        | None = None,
    ) -> None:
        self.model = model
        self._structured_handler = structured_handler
        self._chat_handler = chat_handler

    def _estimate_usage(self, prompt_text: str, completion_text: str) -> TokenUsageSummary:
        prompt_tokens = max(1, len(prompt_text) // 4)
        completion_tokens = max(1, len(completion_text) // 4)
        return TokenUsageSummary(
            provider=self.provider_name,
            model=self.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
            estimated_cost_usd=0.0,
        )

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[SchemaT],
        temperature: float = 0.1,
    ) -> tuple[SchemaT, TokenUsageSummary]:
        if self._structured_handler is None:
            raise LLMStructuredOutputError(
                "MockLLMProvider membutuhkan `structured_handler` untuk menghasilkan "
                f"schema {response_model.__name__}."
            )

        raw_dict = self._structured_handler(system_prompt, user_prompt, response_model)
        try:
            validated = response_model.model_validate(raw_dict)
        except Exception as exc:
            raise LLMStructuredOutputError(
                f"Output mock gagal validasi {response_model.__name__}: {exc}"
            ) from exc

        usage = self._estimate_usage(
            system_prompt + user_prompt,
            validated.model_dump_json(),
        )
        return validated, usage

    async def chat_with_tools(
        self,
        *,
        system_prompt: str,
        messages: list[LLMMessage],
        tools: list[LLMToolSpec] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        if self._chat_handler is not None:
            return self._chat_handler(system_prompt, messages, tools)

        last_msg = messages[-1] if messages else None
        prompt_summary = system_prompt + " ".join(m.content for m in messages)

        # Jika turn ini membawa hasil tool, rangkai balasan simulasi berdasarkan hasil tersebut
        if last_msg and last_msg.role == "tool":
            reply = f"[Mock AI] Berdasarkan data sistem ({last_msg.tool_name}): {last_msg.content}"
            return LLMResponse(
                text=reply,
                tool_calls=[],
                usage=self._estimate_usage(prompt_summary, reply),
                raw_finish_reason="stop",
            )

        # Jika ada tool check_availability dan pesan menyebut cek/tersedia/sewa, contohkan tool call
        tool_map = {t.name: t for t in (tools or [])}
        user_text = (last_msg.content if last_msg else "").lower()
        if (
            "check_availability" in tool_map
            and any(kw in user_text for kw in ("sewa", "tersedia", "cek", "booking"))
        ):
            props = (tool_map["check_availability"].parameters or {}).get("properties") or {}
            args: dict[str, Any] = {}
            if "item_name" in props:
                args["item_name"] = "PlayStation 5" if "ps5" in user_text else "Unit Utama"
            if "duration_hours" in props:
                args["duration_hours"] = 3
            if "query" in props and not args:
                args["query"] = last_msg.content if last_msg else ""

            call = LLMToolCall(
                id="mock_call_001",
                name="check_availability",
                arguments=args,
            )
            return LLMResponse(
                text=None,
                tool_calls=[call],
                usage=self._estimate_usage(prompt_summary, call.model_dump_json()),
                raw_finish_reason="tool_calls",
            )

        reply = f"[Mock AI] Halo! Pesan Anda sudah diterima: '{last_msg.content if last_msg else ''}'."
        return LLMResponse(
            text=reply,
            tool_calls=[],
            usage=self._estimate_usage(prompt_summary, reply),
            raw_finish_reason="stop",
        )
