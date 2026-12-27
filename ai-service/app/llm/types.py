"""Tipe data universal dan exception khusus untuk lapisan abstraksi LLM.

Semua adapter (Mock, Gemini, Groq/OpenRouter/OpenAI) menerjemahkan format vendor
masing-masing ke tipe-tipe di file ini agar modul AI lain tetap netral terhadap vendor.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.contracts.spreadsheet import TokenUsageSummary


class LLMError(Exception):
    """Base exception untuk semua kesalahan terkait pemanggilan LLM."""


class LLMConfigurationError(LLMError):
    """Konfigurasi provider tidak lengkap (mis. API key atau base URL kosong)."""


class LLMProviderAPIError(LLMError):
    """Error HTTP / jaringan / rate-limit dari server provider LLM."""

    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class LLMStructuredOutputError(LLMError):
    """Output LLM bukan JSON valid atau gagal lolos validasi Pydantic."""


class LLMToolCall(BaseModel):
    """Satu permintaan pemanggilan tool/function yang dihasilkan LLM."""

    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    arguments: dict[str, Any] = Field(default_factory=dict)
    thought_signature: str | None = None


class LLMMessage(BaseModel):
    """Representasi pesan universal yang kompatibel lintas provider LLM."""

    role: Literal["system", "user", "assistant", "tool"]
    content: str = ""
    tool_calls: list[LLMToolCall] = Field(default_factory=list)
    tool_call_id: str | None = None
    tool_name: str | None = None


class LLMToolSpec(BaseModel):
    """Definisi tool/function yang dikirim ke LLM saat mode tool calling."""

    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    parameters: dict[str, Any] = Field(
        default_factory=lambda: {"type": "object", "properties": {}},
        description="JSON Schema parameter input untuk tool.",
    )


class LLMResponse(BaseModel):
    """Respons seragam dari seluruh LLM provider (teks biasa dan/atau tool calls)."""

    text: str | None = None
    tool_calls: list[LLMToolCall] = Field(default_factory=list)
    usage: TokenUsageSummary
    raw_finish_reason: str | None = None

    @property
    def has_tool_calls(self) -> bool:
        """True jika LLM memutuskan untuk memanggil minimal 1 tool."""
        return len(self.tool_calls) > 0
