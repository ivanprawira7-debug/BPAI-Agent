# BPAI Agent — Python AI Service

Stateless AI Engine microservice (FastAPI + Pydantic v2) untuk platform **BPAI Agent**.
Dirancang untuk bekerja berdampingan dengan backend **Next.js** melalui komunikasi server-to-server terproteksi (`X-Internal-Service-Key`), serta mengeksekusi baca/tulis order ke Google Sheets API v4 secara deterministik.

## Arsitektur Modul

- `app/contracts/` — Kontrak data Pydantic v2 & skema OpenAPI untuk integrasi Next.js.
- `app/llm/` — **LLM Provider Abstraction & Auto-Failover** (`mock`, `gemini`, dan `openai_compatible` untuk Groq/OpenRouter/OpenAI).
- `app/analyzer/` — **Hybrid Database Analyzer** (Deterministic Profiler + PII Redactor + AI Semantic Mapper + Schema Drift Detector).
- `app/agent/` — **Prompt Compiler**, **Dynamic Tool Registry** (dengan `sheet_binding` & proteksi kolom formula), **Runtime Guardrails** (konfirmasi 2-langkah & anti-manipulasi harga), dan **Agent Runtime**.
- `app/actions/` — **Business Action Engine** (Google Sheets API v4 client, concurrency lock, idempotency, pre-write drift check, sanitasi Formula Injection, & mode `dry_run` untuk Simulasi Chat).
- `app/evaluation/` — **Automated Evaluation Suite** (10 skenario uji wajib sebelum Publish).

## Menjalankan Lokal

1. Masuk ke folder `ai-service` dan buat virtual environment:
   ```bash
   cd ai-service
   python -m venv .venv
   # Windows PowerShell:
   .\.venv\Scripts\pip.exe install -e ".[dev]"
   # macOS / Linux:
   ./.venv/bin/pip install -e ".[dev]"
   ```
2. Salin `.env.example` menjadi `.env` (tanpa `.env`, service berjalan dalam mode `mock` offline untuk development):
   ```env
   LLM_PROVIDER=gemini
   LLM_DEFAULT_MODEL=gemini-3.5-flash-lite
   GEMINI_API_KEY=isi_api_key_gemini

   # Opsional: failover otomatis jika primary terkena 503/429
   LLM_FALLBACK_PROVIDER=openai_compatible
   LLM_FALLBACK_MODEL=llama-3.3-70b-versatile
   OPENAI_COMPAT_BASE_URL=https://api.groq.com/openai/v1
   OPENAI_COMPAT_API_KEY=isi_api_key_groq
   ```
3. Jalankan server FastAPI:
   ```bash
   uvicorn app.main:app --reload --port 8001
   ```
4. Buka dokumentasi Swagger UI interaktif:
   - `http://127.0.0.1:8001/docs`
   - `http://127.0.0.1:8001/openapi.json`

## Pengujian Otomatis

```bash
pytest -v
```

## Dokumentasi Integrasi Next.js
Lihat [docs/FULLSTACK_CONTRACT.md](docs/FULLSTACK_CONTRACT.md) untuk kontrak endpoint, header autentikasi, dan alur integrasi dengan Next.js.
