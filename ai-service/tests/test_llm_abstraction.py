"""Unit tests offline untuk Langkah 2 (AI-1): LLM Provider Abstraction Layer."""

import json
from typing import Any

import httpx
import pytest
from pydantic import BaseModel

from app.core.config import Settings
from app.llm import (
    FallbackLLMProvider,
    LLMConfigurationError,
    LLMMessage,
    LLMProviderAPIError,
    LLMStructuredOutputError,
    LLMToolSpec,
    create_llm_provider,
)
from app.llm.gemini_provider import GeminiProvider
from app.llm.mock_provider import MockLLMProvider
from app.llm.openai_compat import OpenAICompatibleProvider


class SamplePriceInfo(BaseModel):
    item: str
    unit_price: int


async def test_mock_provider_structured_and_tool_calling() -> None:
    provider = MockLLMProvider(
        structured_handler=lambda _sys, _usr, _cls: {
            "item": "PlayStation 5",
            "unit_price": 15000,
        }
    )

    result, usage = await provider.generate_structured(
        system_prompt="Analis",
        user_prompt="Ambil harga PS5",
        response_model=SamplePriceInfo,
    )
    assert result.item == "PlayStation 5"
    assert result.unit_price == 15000
    assert usage.provider == "mock"
    assert usage.total_tokens > 0

    tools = [
        LLMToolSpec(
            name="check_availability",
            description="Cek ketersediaan unit",
            parameters={"type": "object", "properties": {"query": {"type": "string"}}},
        )
    ]
    call_resp = await provider.chat_with_tools(
        system_prompt="Asisten rental",
        messages=[LLMMessage(role="user", content="Mau sewa PS5 besok")],
        tools=tools,
    )
    assert call_resp.has_tool_calls is True
    assert call_resp.tool_calls[0].name == "check_availability"

    final_resp = await provider.chat_with_tools(
        system_prompt="Asisten rental",
        messages=[
            LLMMessage(role="user", content="Mau sewa PS5 besok"),
            LLMMessage(
                role="tool",
                tool_name="check_availability",
                tool_call_id="mock_call_001",
                content='{"available": true}',
            ),
        ],
        tools=tools,
    )
    assert final_resp.has_tool_calls is False
    assert final_resp.text is not None
    assert "check_availability" in final_resp.text


async def test_gemini_provider_structured_output_and_headers() -> None:
    captured_request: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured_request["url"] = str(request.url)
        captured_request["api_key_header"] = request.headers.get("x-goog-api-key")
        captured_request["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            status_code=200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": '```json\n{"item": "PS5", "unit_price": 15000}\n```'}
                            ]
                        },
                        "finishReason": "STOP",
                    }
                ],
                "usageMetadata": {
                    "promptTokenCount": 42,
                    "candidatesTokenCount": 12,
                    "totalTokenCount": 54,
                },
            },
        )

    provider = GeminiProvider(
        api_key="test-gemini-key",
        model="gemini-2.5-flash",
        transport=httpx.MockTransport(handler),
    )

    result, usage = await provider.generate_structured(
        system_prompt="Analis",
        user_prompt="PS5 15000",
        response_model=SamplePriceInfo,
    )

    assert result == SamplePriceInfo(item="PS5", unit_price=15000)
    assert usage.total_tokens == 54
    assert captured_request["api_key_header"] == "test-gemini-key"
    assert "gemini-2.5-flash:generateContent" in captured_request["url"]
    assert captured_request["body"]["generationConfig"]["responseMimeType"] == "application/json"


async def test_gemini_provider_tool_calling_and_error_handling() -> None:
    captured_body: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured_body.update(json.loads(request.content.decode("utf-8")))
        return httpx.Response(
            status_code=200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "functionCall": {
                                        "name": "check_availability",
                                        "args": {"item_name": "PS5", "duration_hours": 3},
                                    },
                                    "thoughtSignature": "opaque-test-signature",
                                }
                            ]
                        },
                        "finishReason": "STOP",
                    }
                ],
                "usageMetadata": {"promptTokenCount": 30, "candidatesTokenCount": 10},
            },
        )

    provider = GeminiProvider(
        api_key="test-gemini-key",
        transport=httpx.MockTransport(handler),
    )

    tools = [
        LLMToolSpec(
            name="check_availability",
            description="Cek ketersediaan PS",
            parameters={
                "$schema": "https://json-schema.org/draft/2020-12/schema",
                "type": "object",
                "additionalProperties": False,
                "properties": {
                    "item_name": {"type": "string", "title": "Nama Unit"},
                    "duration_hours": {"type": "integer", "default": 1},
                },
                "required": ["item_name"],
            },
        )
    ]

    resp = await provider.chat_with_tools(
        system_prompt="Asisten PS",
        messages=[LLMMessage(role="user", content="Sewa PS5 3 jam")],
        tools=tools,
    )

    assert resp.has_tool_calls is True
    assert resp.tool_calls[0].name == "check_availability"
    assert resp.tool_calls[0].arguments == {"item_name": "PS5", "duration_hours": 3}
    assert resp.tool_calls[0].thought_signature == "opaque-test-signature"
    followup_contents = provider._to_gemini_contents(
        [
            LLMMessage(role="user", content="Sewa PS5 3 jam"),
            LLMMessage(role="assistant", tool_calls=resp.tool_calls),
            LLMMessage(role="tool", tool_name="check_availability", content='{"available": true}'),
        ]
    )
    assert followup_contents[1]["parts"][0]["thoughtSignature"] == "opaque-test-signature"

    # Pastikan keyword yang tidak didukung Gemini sudah dibersihkan
    sent_params = captured_body["tools"][0]["functionDeclarations"][0]["parameters"]
    assert "$schema" not in sent_params
    assert "additionalProperties" not in sent_params

    # Uji error HTTP 429 (rate limit) tanpa delay tidur
    rate_limit_provider = GeminiProvider(
        api_key="test-gemini-key",
        max_retries=1,
        retry_delay_seconds=0.0,
        transport=httpx.MockTransport(
            lambda _req: httpx.Response(status_code=429, text="Quota exceeded")
        ),
    )
    with pytest.raises(LLMProviderAPIError) as exc_info:
        await rate_limit_provider.chat_with_tools(
            system_prompt="Asisten",
            messages=[LLMMessage(role="user", content="Halo")],
        )
    assert exc_info.value.status_code == 429


async def test_openai_compatible_provider_structured_and_tools() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        assert request.headers.get("Authorization") == "Bearer test-groq-key"

        if body.get("response_format", {}).get("type") == "json_object":
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": '{"item": "PS4 Pro", "unit_price": 10000}',
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {"prompt_tokens": 20, "completion_tokens": 10, "total_tokens": 30},
                },
            )

        return httpx.Response(
            status_code=200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "call_abc",
                                    "type": "function",
                                    "function": {
                                        "name": "get_rental_price",
                                        "arguments": '{"item_name": "PS4 Pro"}',
                                    },
                                }
                            ],
                        },
                        "finish_reason": "tool_calls",
                    }
                ],
                "usage": {"prompt_tokens": 25, "completion_tokens": 15, "total_tokens": 40},
            },
        )

    provider = OpenAICompatibleProvider(
        api_key="test-groq-key",
        base_url="https://api.groq.com/openai/v1",
        model="llama-3.3-70b-versatile",
        transport=httpx.MockTransport(handler),
    )

    structured, usage = await provider.generate_structured(
        system_prompt="Analis",
        user_prompt="PS4 Pro 10000",
        response_model=SamplePriceInfo,
    )
    assert structured == SamplePriceInfo(item="PS4 Pro", unit_price=10000)
    assert usage.total_tokens == 30

    resp = await provider.chat_with_tools(
        system_prompt="Asisten",
        messages=[LLMMessage(role="user", content="Harga PS4 Pro berapa?")],
        tools=[
            LLMToolSpec(
                name="get_rental_price",
                description="Ambil harga sewa",
                parameters={"type": "object", "properties": {"item_name": {"type": "string"}}},
            )
        ],
    )
    assert resp.has_tool_calls is True
    assert resp.tool_calls[0].id == "call_abc"
    assert resp.tool_calls[0].arguments == {"item_name": "PS4 Pro"}


async def test_structured_output_rejects_invalid_json() -> None:
    provider = GeminiProvider(
        api_key="test-key",
        transport=httpx.MockTransport(
            lambda _req: httpx.Response(
                status_code=200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": '{"item": "PS5", "unit_price": "bukan_angka"}'}]}}
                    ]
                },
            )
        ),
    )
    with pytest.raises(LLMStructuredOutputError):
        await provider.generate_structured(
            system_prompt="Analis",
            user_prompt="test",
            response_model=SamplePriceInfo,
        )


def test_factory_and_configuration_validation() -> None:
    mock_p = create_llm_provider(Settings(llm_provider="mock"))
    assert isinstance(mock_p, MockLLMProvider)

    gemini_p = create_llm_provider(Settings(llm_provider="gemini", gemini_api_key="abc123"))
    assert isinstance(gemini_p, GeminiProvider)

    with pytest.raises(LLMConfigurationError):
        create_llm_provider(Settings(llm_provider="gemini", gemini_api_key=""))

    with pytest.raises(LLMConfigurationError):
        create_llm_provider(
            Settings(llm_provider="openai_compatible", openai_compat_api_key="abc", openai_compat_base_url="")
        )


async def test_gemini_provider_retries_once_on_503_then_succeeds() -> None:
    attempts = {"count": 0}

    def flaky_handler(_req: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        if attempts["count"] == 1:
            return httpx.Response(status_code=503, text="High demand")
        return httpx.Response(
            status_code=200,
            json={
                "candidates": [{"content": {"parts": [{"text": "Berhasil setelah retry!"}]}}],
                "usageMetadata": {"promptTokenCount": 10, "candidatesTokenCount": 5},
            },
        )

    provider = GeminiProvider(
        api_key="test-key",
        max_retries=1,
        retry_delay_seconds=0.0,
        transport=httpx.MockTransport(flaky_handler),
    )
    resp = await provider.chat_with_tools(
        system_prompt="Asisten",
        messages=[LLMMessage(role="user", content="Halo")],
    )
    assert attempts["count"] == 2
    assert resp.text == "Berhasil setelah retry!"


async def test_fallback_provider_switches_from_gemini_503_to_groq() -> None:
    failing_gemini = GeminiProvider(
        api_key="gemini-key",
        max_retries=0,
        transport=httpx.MockTransport(
            lambda _req: httpx.Response(status_code=503, text="Model high demand")
        ),
    )

    def groq_ok_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        if body.get("response_format", {}).get("type") == "json_object":
            return httpx.Response(
                status_code=200,
                json={
                    "choices": [
                        {
                            "message": {
                                "role": "assistant",
                                "content": '{"item": "Honda Beat", "unit_price": 75000}',
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {"prompt_tokens": 15, "completion_tokens": 8, "total_tokens": 23},
                },
            )
        return httpx.Response(
            status_code=200,
            json={
                "choices": [
                    {
                        "message": {"role": "assistant", "content": "Halo dari Groq fallback!"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 12, "completion_tokens": 6, "total_tokens": 18},
            },
        )

    backup_groq = OpenAICompatibleProvider(
        api_key="groq-key",
        base_url="https://api.groq.com/openai/v1",
        model="llama-3.3-70b-versatile",
        max_retries=0,
        transport=httpx.MockTransport(groq_ok_handler),
    )

    failover = FallbackLLMProvider([failing_gemini, backup_groq])

    # 1. Failover pada Structured Output
    structured, usage = await failover.generate_structured(
        system_prompt="Analis",
        user_prompt="Honda Beat 75000",
        response_model=SamplePriceInfo,
    )
    assert structured == SamplePriceInfo(item="Honda Beat", unit_price=75000)
    assert usage.provider == "openai_compatible"
    assert failover.last_failover_reason is not None

    # 2. Failover pada Chat With Tools
    chat_resp = await failover.chat_with_tools(
        system_prompt="Asisten",
        messages=[LLMMessage(role="user", content="Halo")],
    )
    assert chat_resp.text == "Halo dari Groq fallback!"
    assert chat_resp.usage.provider == "openai_compatible"


def test_factory_builds_fallback_provider_for_cross_provider_and_double_gemini() -> None:
    # Pola A: Gemini -> Groq (openai_compatible)
    p_cross = create_llm_provider(
        Settings(
            llm_provider="gemini",
            gemini_api_key="key-gemini-1",
            llm_fallback_provider="openai_compatible",
            llm_fallback_model="llama-3.3-70b-versatile",
            openai_compat_base_url="https://api.groq.com/openai/v1",
            openai_compat_api_key="key-groq-1",
        )
    )
    assert isinstance(p_cross, FallbackLLMProvider)
    assert len(p_cross.providers) == 2
    assert isinstance(p_cross.providers[0], GeminiProvider)
    assert isinstance(p_cross.providers[1], OpenAICompatibleProvider)

    # Pola B: Double API Key Gemini (Key #1 -> Key #2)
    p_double_gemini = create_llm_provider(
        Settings(
            llm_provider="gemini",
            llm_default_model="gemini-3.5-flash-lite",
            gemini_api_key="key-gemini-1",
            llm_fallback_provider="gemini",
            llm_fallback_model="gemini-2.5-flash-lite",
            gemini_fallback_api_key="key-gemini-2",
        )
    )
    assert isinstance(p_double_gemini, FallbackLLMProvider)
    assert isinstance(p_double_gemini.providers[0], GeminiProvider)
    assert isinstance(p_double_gemini.providers[1], GeminiProvider)
    assert p_double_gemini.providers[0].api_key == "key-gemini-1"
    assert p_double_gemini.providers[1].api_key == "key-gemini-2"
