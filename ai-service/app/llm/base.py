"""Interface abstrak (colokan universal) yang wajib dipatuhi semua LLM provider."""

from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

from app.contracts.spreadsheet import TokenUsageSummary
from app.llm.types import LLMMessage, LLMResponse, LLMToolSpec

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class BaseLLMProvider(ABC):
    """Kontrak dasar untuk setiap adapter LLM (Mock, Gemini, OpenAI-Compatible).

    Cukup 2 kemampuan inti yang dibutuhkan seluruh BizAgent AI:
    1. `generate_structured` -> memaksa LLM mengembalikan JSON tervalidasi Pydantic
       (dipakai oleh Database Analyzer & Evaluator).
    2. `chat_with_tools` -> percakapan multi-turn dengan native tool calling
       (dipakai oleh AI Agent Runtime).
    """

    provider_name: str = "base"

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[SchemaT],
        temperature: float = 0.1,
    ) -> tuple[SchemaT, TokenUsageSummary]:
        """Menghasilkan objek Pydantic tervalidasi dari output JSON LLM."""

    @abstractmethod
    async def chat_with_tools(
        self,
        *,
        system_prompt: str,
        messages: list[LLMMessage],
        tools: list[LLMToolSpec] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        """Menjalankan 1 turn percakapan yang dapat menghasilkan teks atau tool_calls."""


def strip_markdown_json_fence(raw_text: str) -> str:
    """Membersihkan pembungkus ```json ... ``` jika LLM menyertakan markdown fence."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned
