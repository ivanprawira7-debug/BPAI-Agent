"""OpenAICompatibleProvider: adapter universal untuk Groq, OpenRouter, OpenAI, & Ollama."""

import asyncio
import json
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

RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class OpenAICompatibleProvider(BaseLLMProvider):
    """Adapter REST async untuk seluruh API yang kompatibel dengan format `/chat/completions`.

    Contoh base_url:
    - Groq (Free Tier):       https://api.groq.com/openai/v1
    - OpenRouter (Free Tier): https://openrouter.ai/api/v1
    - OpenAI:                 https://api.openai.com/v1
    """

    provider_name = "openai_compatible"

    def __init__(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        timeout_seconds: float = 45.0,
        max_retries: int = 1,
        retry_delay_seconds: float = 1.5,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError("OPENAI_COMPAT_API_KEY belum diisi.")
        if not base_url or not base_url.strip():
            raise LLMConfigurationError(
                "OPENAI_COMPAT_BASE_URL belum diisi (contoh: https://api.groq.com/openai/v1)."
            )
        self.api_key = api_key.strip()
        self.base_url = base_url.strip().rstrip("/")
        self.model = model
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(0, max_retries)
        self.retry_delay_seconds = max(0.0, retry_delay_seconds)
        self._transport = transport

    def _endpoint(self) -> str:
        return f"{self.base_url}/chat/completions"

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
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
                    last_error = LLMProviderAPIError(
                        f"Gagal menghubungi OpenAI-compatible API ({self.base_url}): {exc}"
                    )
                    if attempt < self.max_retries:
                        await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                        continue
                    raise last_error from exc

                if response.status_code < 400:
                    return response.json()

                last_error = LLMProviderAPIError(
                    f"LLM API error (HTTP {response.status_code}): {response.text[:400]}",
                    status_code=response.status_code,
                )
                if response.status_code in RETRYABLE_STATUS_CODES and attempt < self.max_retries:
                    await asyncio.sleep(self.retry_delay_seconds * (2**attempt))
                    continue
                raise last_error

        raise last_error or LLMProviderAPIError("Gagal menghubungi OpenAI-compatible API.")

    def _parse_usage(self, data: dict[str, Any]) -> TokenUsageSummary:
        usage = data.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens", 0))
        completion_tokens = int(usage.get("completion_tokens", 0))
        total_tokens = int(usage.get("total_tokens", prompt_tokens + completion_tokens))
        return TokenUsageSummary(
            provider=self.provider_name,
            model=self.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            estimated_cost_usd=0.0,
        )

    def _to_openai_messages(
        self,
        system_prompt: str,
        messages: list[LLMMessage],
    ) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            if msg.role == "system":
                continue
            if msg.role == "user":
                result.append({"role": "user", "content": msg.content})
            elif msg.role == "assistant":
                item: dict[str, Any] = {"role": "assistant", "content": msg.content or None}
                if msg.tool_calls:
                    item["tool_calls"] = [
                        {
                            "id": call.id,
                            "type": "function",
                            "function": {
                                "name": call.name,
                                "arguments": json.dumps(call.arguments, ensure_ascii=False),
                            },
                        }
                        for call in msg.tool_calls
                    ]
                result.append(item)
            elif msg.role == "tool":
                result.append(
                    {
                        "role": "tool",
                        "tool_call_id": msg.tool_call_id or "call_unknown",
                        "content": msg.content,
                    }
                )
        return result

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[SchemaT],
        temperature: float = 0.1,
    ) -> tuple[SchemaT, TokenUsageSummary]:
        schema_json = json.dumps(response_model.model_json_schema(), ensure_ascii=False)
        enriched_system = (
            f"{system_prompt}\n\n"
            "WAJIB kembalikan HANYA objek JSON valid yang mengikuti JSON Schema berikut:\n"
            f"{schema_json}"
        )

        payload: dict[str, Any] = {
            "model": self.model,
            "temperature": temperature,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": enriched_system},
                {"role": "user", "content": user_prompt},
            ],
        }

        data = await self._post(payload)
        usage = self._parse_usage(data)

        choices = data.get("choices") or []
        if not choices:
            raise LLMStructuredOutputError("Provider tidak mengembalikan choices.")

        raw_text = (choices[0].get("message") or {}).get("content") or ""
        cleaned = strip_markdown_json_fence(raw_text)

        try:
            validated = response_model.model_validate_json(cleaned)
        except Exception as exc:
            raise LLMStructuredOutputError(
                f"Output JSON gagal lolos validasi {response_model.__name__}: {exc}"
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
            "model": self.model,
            "temperature": temperature,
            "messages": self._to_openai_messages(system_prompt, messages),
        }

        if tools:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": tool.name,
                        "description": tool.description,
                        "parameters": tool.parameters,
                    },
                }
                for tool in tools
            ]
            payload["tool_choice"] = "auto"

        data = await self._post(payload)
        usage = self._parse_usage(data)

        choices = data.get("choices") or []
        if not choices:
            raise LLMProviderAPIError("Provider tidak mengembalikan choices.")

        choice = choices[0]
        message = choice.get("message") or {}
        tool_calls: list[LLMToolCall] = []

        for raw_call in message.get("tool_calls") or []:
            fn = raw_call.get("function") or {}
            raw_args = fn.get("arguments") or "{}"
            try:
                parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
            except json.JSONDecodeError as exc:
                raise LLMStructuredOutputError(
                    f"Argumen tool '{fn.get('name')}' bukan JSON valid: {exc}"
                ) from exc

            tool_calls.append(
                LLMToolCall(
                    id=raw_call.get("id") or "call_0",
                    name=fn["name"],
                    arguments=parsed_args if isinstance(parsed_args, dict) else {},
                )
            )

        return LLMResponse(
            text=message.get("content"),
            tool_calls=tool_calls,
            usage=usage,
            raw_finish_reason=choice.get("finish_reason"),
        )
