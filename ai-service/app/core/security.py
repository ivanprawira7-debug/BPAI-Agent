"""Keamanan komunikasi internal antar-service (Next.js Backend -> Python AI Service)."""

import hmac

from fastapi import Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings


def verify_internal_service_key(
    x_internal_service_key: str | None = Header(
        default=None,
        alias="X-Internal-Service-Key",
        description="Kunci autentikasi internal yang dikirim oleh backend Next.js.",
    ),
    settings: Settings = Depends(get_settings),
) -> None:
    """Memvalidasi header X-Internal-Service-Key menggunakan perbandingan constant-time.

    Menggunakan `hmac.compare_digest` untuk mencegah timing attack saat mencocokkan secret.
    """
    if not x_internal_service_key or not hmac.compare_digest(
        x_internal_service_key.encode("utf-8"),
        settings.internal_service_key.encode("utf-8"),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "INVALID_SERVICE_KEY",
                "message": "Header X-Internal-Service-Key tidak valid atau tidak ditemukan.",
            },
        )
