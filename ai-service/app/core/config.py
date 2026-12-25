"""Konfigurasi aplikasi berbasis environment variables dengan Pydantic Settings."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Seluruh pengaturan runtime untuk BizAgent AI Service."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "BPAI Agent AI Service"
    app_version: str = "0.1.0"
    app_env: Literal["development", "staging", "production"] = "development"

    # Kunci rahasia komunikasi internal (Next.js -> Python AI Service)
    internal_service_key: str = Field(
        default="dev-internal-secret-change-me-32chars",
        min_length=16,
    )

    # Konfigurasi LLM Utama (Primary)
    llm_provider: Literal["mock", "gemini", "openai_compatible"] = "mock"
    llm_default_model: str = "gemini-3.5-flash-lite"
    gemini_api_key: str = ""

    # Konfigurasi LLM Cadangan (Fallback otomatis saat Primary 503/429/error)
    llm_fallback_provider: Literal["", "mock", "gemini", "openai_compatible"] = ""
    llm_fallback_model: str = ""
    gemini_fallback_api_key: str = ""

    # Konfigurasi OpenAI-Compatible (Groq / OpenRouter / OpenAI) - bisa dipakai sebagai primary atau fallback
    openai_compat_api_key: str = ""
    openai_compat_base_url: str = ""


@lru_cache
def get_settings() -> Settings:
    """Mengembalikan instance Settings yang di-cache agar tidak membaca .env berulang kali."""
    return Settings()
