"""Factory untuk membuat instance LLM provider (single atau multi-provider failover) dari .env."""

from app.core.config import Settings, get_settings
from app.llm.base import BaseLLMProvider
from app.llm.fallback_provider import FallbackLLMProvider
from app.llm.gemini_provider import GeminiProvider
from app.llm.mock_provider import MockLLMProvider
from app.llm.openai_compat import OpenAICompatibleProvider
from app.llm.types import LLMConfigurationError


def _build_single_provider(
    *,
    provider_kind: str,
    model: str,
    cfg: Settings,
    use_fallback_gemini_key: bool = False,
) -> BaseLLMProvider:
    if provider_kind == "mock":
        return MockLLMProvider(model=model or "mock-v1")

    if provider_kind == "gemini":
        key = cfg.gemini_fallback_api_key if use_fallback_gemini_key else cfg.gemini_api_key
        if use_fallback_gemini_key and not key.strip():
            # Izinkan memakai API key Gemini yang sama namun dengan model Gemini berbeda
            key = cfg.gemini_api_key
        return GeminiProvider(
            api_key=key,
            model=model or "gemini-3.5-flash-lite",
        )

    if provider_kind == "openai_compatible":
        return OpenAICompatibleProvider(
            api_key=cfg.openai_compat_api_key,
            base_url=cfg.openai_compat_base_url,
            model=model or "llama-3.3-70b-versatile",
        )

    raise LLMConfigurationError(f"LLM provider tidak dikenali: {provider_kind}")


def create_llm_provider(settings: Settings | None = None) -> BaseLLMProvider:
    """Memilih provider utama, dan otomatis membungkusnya dengan FallbackLLMProvider jika cadangan dikonfigurasi."""
    cfg = settings or get_settings()

    primary = _build_single_provider(
        provider_kind=cfg.llm_provider,
        model=cfg.llm_default_model,
        cfg=cfg,
        use_fallback_gemini_key=False,
    )

    if not cfg.llm_fallback_provider:
        return primary

    fallback_model = cfg.llm_fallback_model or (
        "llama-3.3-70b-versatile"
        if cfg.llm_fallback_provider == "openai_compatible"
        else cfg.llm_default_model
    )
    fallback = _build_single_provider(
        provider_kind=cfg.llm_fallback_provider,
        model=fallback_model,
        cfg=cfg,
        use_fallback_gemini_key=(cfg.llm_fallback_provider == "gemini"),
    )

    return FallbackLLMProvider([primary, fallback])
