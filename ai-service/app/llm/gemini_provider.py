"""GeminiProvider: adapter untuk Google Gemini API (Free Tier / Google AI Studio)."""

import asyncio
import json
import uuid
from typing import Any

import httpx

from app.contracts.spreadsheet import TokenUsageSummary
from app.llm.base import BaseLLMProvider, SchemaT, strip_markdown_json_fence
from app.llm.types import (
    LLMConfigurationError,
    LLMMessage,
    LLMProviderAPIError,
    LLMResponse,
    LLMStructuredOutputError,
    LLMToolCall,
    LLMToolSpec,
)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


def _sanitize_schema_for_gemini_params(schema: dict[str, Any]) -> dict[str, Any]:
    """Membersihkan kata kunci JSON Schema yang tidak didukung di `functionDeclarations.parameters`."""
    disallowed = {"$schema", "additionalProperties", "title", "default"}
    cleaned: dict[str, Any] = {}
    for key, value in schema.items():
        if key in disallowed:
            continue
        if isinstance(value, dict):
            cleaned[key] = _sanitize_schema_for_gemini_params(value)
        elif isinstance(value, list):
            cleaned[key] = [
                _sanitize_schema_for_gemini_params(item) if isinstance(item, dict) else item
                for item in value
            ]
        else:
            cleaned[key] = value
    return cleaned


class GeminiProvider(BaseLLMProvider):
    """Adapter REST async untuk Google Gemini API (`v1beta/models/{model}:generateContent`)."""

    provider_name = "gemini"

    def __init__(
        self,
        *,
        api_key: str,
        model: str = "gemini-3.5-flash-lite",
        timeout_seconds: float = 45.0,
        max_retries: int = 1,
        retry_delay_seconds: float = 1.5,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError(
                "GEMINI_API_KEY belum diisi. Dapatkan API key gratis di https://aistudio.google.com"
            )
        self.api_key = api_key.strip()
        self.model = model
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(0, max_retries)
        self.retry_delay_seconds = max(0.0, retry_delay_seconds)
        self._transport = transport

    def _endpoint(self) -> str:
        return f"{GEMINI_API_BASE}/models/{self.model}:generateContent"

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        last_error: LLMProviderAPIError | None = None

        async with httpx.AsyncClient(
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            for attempt in range(self.max_retries + 1):
                try:
                    response = await client.post(self._endpoint(), headers=headers, json=payload)
                except httpx.HTTPError as exc:
                    last_error = LLMProviderAPIError(f"Gagal menghubungi Gemini API: {exc}")
                    if attempt < self.max_retries:
                        await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                        continue
                    raise last_error from exc

                if response.status_code < 400:
                    return response.json()

                last_error = LLMProviderAPIError(
                    f"Gemini API error (HTTP {response.status_code}): {response.text[:400]}",
                    status_code=response.status_code,
                )
                if response.status_code in RETRYABLE_STATUS_CODES and attempt < self.max_retries:
                    await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                    continue
                raise last_error

        raise last_error or LLMProviderAPIError("Gagal menghubungi Gemini API.")

    def _parse_usage(self, data: dict[str, Any]) -> TokenUsageSummary:
        meta = data.get("usageMetadata") or {}
        prompt_tokens = int(meta.get("promptTokenCount", 0))
        completion_tokens = int(meta.get("candidatesTokenCount", 0))
        total_tokens = int(meta.get("totalTokenCount", prompt_tokens + completion_tokens))
        return TokenUsageSummary(
            provider=self.provider_name,
            model=self.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            estimated_cost_usd=0.0,
        )

    def _to_gemini_contents(self, messages: list[LLMMessage]) -> list[dict[str, Any]]:
        """Menerjemahkan LLMMessage universal menjadi format `contents` milik Gemini."""
        contents: list[dict[str, Any]] = []
        for msg in messages:
            if msg.role == "system":
                continue

            if msg.role == "user":
                contents.append({"role": "user", "parts": [{"text": msg.content}]})
            elif msg.role == "assistant":
                parts: list[dict[str, Any]] = []
                if msg.content:
                    parts.append({"text": msg.content})
                for call in msg.tool_calls:
                    part: dict[str, Any] = {
                        "functionCall": {"name": call.name, "args": call.arguments}
                    }
                    if call.thought_signature:
                        part["thoughtSignature"] = call.thought_signature
                    parts.append(part)
                if parts:
                    contents.append({"role": "model", "parts": parts})
            elif msg.role == "tool":
                parsed_response: Any
                try:
                    parsed_response = json.loads(msg.content)
                    if not isinstance(parsed_response, dict):
                        parsed_response = {"result": parsed_response}
                except json.JSONDecodeError:
                    parsed_response = {"result": msg.content}

                contents.append(
                    {
                        "role": "user",
                        "parts": [
                            {
                                "functionResponse": {
                                    "name": msg.tool_name or "tool",
                                    "response": parsed_response,
                                }
                            }
                        ],
                    }
                )
        return contents

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[SchemaT],
        temperature: float = 0.1,
    ) -> tuple[SchemaT, TokenUsageSummary]:
        json_schema = response_model.model_json_schema()
        payload: dict[str, Any] = {
            "systemInstruction": {
                "parts": [
                    {
                        "text": (
                            f"{system_prompt}\n\n"
                            "Kembalikan HANYA objek JSON valid yang sesuai skema berikut "
                            "tanpa teks penjelasan tambahan."
                        )
                    }
                ]
            },
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
                "responseJsonSchema": json_schema,
            },
        }

        data = await self._post(payload)
        usage = self._parse_usage(data)

        candidates = data.get("candidates") or []
        if not candidates:
            raise LLMStructuredOutputError("Gemini tidak mengembalikan kandidat jawaban.")

        parts = (candidates[0].get("content") or {}).get("parts") or []
        raw_text = "".join(part.get("text", "") for part in parts if "text" in part and not part.get("thought"))
        cleaned_json = strip_markdown_json_fence(raw_text)

        try:
            validated = response_model.model_validate_json(cleaned_json)
        except Exception as exc:
            raise LLMStructuredOutputError(
                f"Output JSON Gemini gagal lolos validasi {response_model.__name__}: {exc}"
            ) from exc

        return validated, usage

    async def chat_with_tools(
        self,
        *,
        system_prompt: str,
        messages: list[LLMMessage],
        tools: list[LLMToolSpec] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": self._to_gemini_contents(messages),
            "generationConfig": {"temperature": temperature},
        }

        if tools:
            payload["tools"] = [
                {
                    "functionDeclarations": [
                        {
                            "name": tool.name,
                            "description": tool.description,
                            "parameters": _sanitize_schema_for_gemini_params(tool.parameters),
                        }
                        for tool in tools
                    ]
                }
            ]

        data = await self._post(payload)
        usage = self._parse_usage(data)

        candidates = data.get("candidates") or []
        if not candidates:
            raise LLMProviderAPIError("Gemini tidak mengembalikan kandidat respons.")

        candidate = candidates[0]
        parts = (candidate.get("content") or {}).get("parts") or []

        text_chunks: list[str] = []
        tool_calls: list[LLMToolCall] = []

        for part in parts:
            if "text" in part and part["text"]:
                text_chunks.append(part["text"])
            if "functionCall" in part:
                fn = part["functionCall"]
                tool_calls.append(
                    LLMToolCall(
                        id=f"gemini_call_{uuid.uuid4().hex[:10]}",
                        name=fn["name"],
                        arguments=fn.get("args") or {},
                        thought_signature=part.get("thoughtSignature"),
                    )
                )

        return LLMResponse(
            text="\n".join(text_chunks).strip() if text_chunks else None,
            tool_calls=tool_calls,
            usage=usage,
            raw_finish_reason=candidate.get("finishReason"),
        )
