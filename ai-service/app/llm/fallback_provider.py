"""FallbackLLMProvider: otomatis berpindah ke provider/API key cadangan saat primary gagal.

Menerapkan Composite / Failover Pattern di atas `BaseLLMProvider`:
- Mencoba provider utama (mis. Google Gemini) terlebih dahulu.
- Jika gagal akibat `LLMProviderAPIError` (mis. HTTP 503 high demand, HTTP 429 kuota habis,
  timeout jaringan) atau `LLMStructuredOutputError`, langsung beralih ke provider cadangan
  (mis. Groq / OpenRouter / Gemini API Key ke-2) tanpa mengubah kode Analyzer maupun Agent!
"""

import logging

from app.contracts.spreadsheet import TokenUsageSummary
from app.llm.base import BaseLLMProvider, SchemaT
from app.llm.types import (
    LLMError,
    LLMMessage,
    LLMProviderAPIError,
    LLMResponse,
    LLMStructuredOutputError,
    LLMToolSpec,
)

logger = logging.getLogger(__name__)


class FallbackLLMProvider(BaseLLMProvider):
    """Pembungkus multi-provider berurutan: `[primary, fallback_1, ...]`."""

    def __init__(self, providers: list[BaseLLMProvider]) -> None:
        if not providers:
            raise ValueError("FallbackLLMProvider membutuhkan minimal 1 provider.")
        self.providers = providers
        self.provider_name = "->".join(p.provider_name for p in providers)
        self.last_failover_reason: str | None = None

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[SchemaT],
        temperature: float = 0.1,
    ) -> tuple[SchemaT, TokenUsageSummary]:
        errors: list[str] = []
        self.last_failover_reason = None

        for idx, provider in enumerate(self.providers):
            try:
                result, usage = await provider.generate_structured(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    response_model=response_model,
                    temperature=temperature,
                )
                return result, usage
            except (LLMProviderAPIError, LLMStructuredOutputError) as exc:
                err_msg = f"[{provider.provider_name}] {exc}"
                errors.append(err_msg)
                if idx < len(self.providers) - 1:
                    next_name = self.providers[idx + 1].provider_name
                    self.last_failover_reason = (
                        f"Primary '{provider.provider_name}' gagal ({exc}); "
                        f"otomatis beralih ke '{next_name}'."
                    )
                    logger.warning(self.last_failover_reason)

        raise LLMProviderAPIError(
            "Seluruh LLM provider (utama & cadangan) gagal merespons: " + " | ".join(errors)
        )

    async def chat_with_tools(
        self,
        *,
        system_prompt: str,
        messages: list[LLMMessage],
        tools: list[LLMToolSpec] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        errors: list[str] = []
        self.last_failover_reason = None

        for idx, provider in enumerate(self.providers):
            try:
                resp = await provider.chat_with_tools(
                    system_prompt=system_prompt,
                    messages=messages,
                    tools=tools,
                    temperature=temperature,
                )
                return resp
            except (LLMProviderAPIError, LLMStructuredOutputError, LLMError) as exc:
                err_msg = f"[{provider.provider_name}] {exc}"
                errors.append(err_msg)
                if idx < len(self.providers) - 1:
                    next_name = self.providers[idx + 1].provider_name
                    self.last_failover_reason = (
                        f"Primary '{provider.provider_name}' gagal ({exc}); "
                        f"otomatis beralih ke '{next_name}'."
                    )
                    logger.warning(self.last_failover_reason)

        raise LLMProviderAPIError(
            "Seluruh LLM provider (utama & cadangan) gagal merespons: " + " | ".join(errors)
        )
