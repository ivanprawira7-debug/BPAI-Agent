# Kontrak Integrasi: Tim Fullstack (Next.js) ↔ Python AI Service (BPAI Agent)

Dokumen ini adalah panduan integrasi resmi antara **Backend Next.js** (dikerjakan tim Fullstack) dan **Python AI Service** (dikerjakan AI Engineer) yang sudah diselaraskan dengan seluruh desain UI Figma **BPAI Agent**.

## 1. Prinsip Batas Tanggung Jawab
- **Next.js (Fullstack):** Mengelola UI Dashboard, Autentikasi, MongoDB, Google OAuth 2.0 (simpan & refresh token terenkripsi), serta Telegram Webhook.
- **Python AI Service (AI Engineer):** Menganalisis Google Sheets, mengompilasi agent, menjalankan percakapan AI + Guardrails, **dan langsung mengeksekusi baca/tulis order ke Google Sheets API v4** (melalui Business Action Engine deterministik `app/actions/`) ketika Next.js menyertakan `sheets_context` + header `X-Google-Access-Token` sementara.

## 2. Autentikasi Internal & Token Google Sementara
Setiap panggilan dari Next.js ke endpoint `/ai/v1/*` **wajib** menyertakan header:
```http
X-Internal-Service-Key: <nilai INTERNAL_SERVICE_KEY yang disepakati di .env>
Content-Type: application/json
```
Khusus pada `POST /ai/v1/chat/turn` saat ingin Python AI Service langsung membaca/menulis Google Sheets, sertakan juga header:
```http
X-Google-Access-Token: <Google OAuth access_token milik bisnis terkait>
```
*(Token ini hanya dipakai di memori untuk 1 request, tidak disimpan di Python, tidak dicatat di log, dan tidak pernah masuk ke prompt LLM. JANGAN PERNAH memanggil AI Service dari browser — panggil selalu dari server-side Next.js).*

## 3. Daftar Endpoint & Cara Kerja

| Endpoint | Kapan Dipanggil oleh Next.js | Output Utama dari AI Service |
| :--- | :--- | :--- |
| `GET /health` | Health check / monitoring | Status service & provider LLM aktif |
| `POST /ai/v1/analyze-spreadsheet` | Setelah user klik **Analisis Struktur Sheet** (Next.js kirim metadata + maks 50 baris sampel/tab) | `worksheets` (`needs_review`, `key_columns`, kolom dgn `is_foreign_key` & `ui_role_label`), `relationships` (dgn `description`), `recommended_capabilities`, `structure_hash` |
| `POST /ai/v1/detect-schema-drift` | Saat user klik **Sinkronkan Ulang** atau pre-flight sebelum operasi tulis | `has_drift`, `breaking_changes`, `affected_tools`, `recommended_action` |
| `POST /ai/v1/compile-agent` | Setelah user menyetujui struktur data & menyimpan **Konfigurasi AI Agent** (mendukung `open_time`/`close_time`, gaya bahasa `Ramah`/`Formal`/`Singkat`, `custom_instructions`, dan tool `update_booking`) | `compiled_system_prompt`, `tools` (JSON Schema + `sheet_binding` + `ui_summary`), `suggested_quick_prompts` (untuk chip **Skenario Cepat**), `config_hash` |
| `POST /ai/v1/chat/turn` | Saat ada pesan masuk dari Telegram atau **Simulasi Chat** | `action`: `"reply"`, `"tool_call"` (dilengkapi `action_summary` untuk panel **Log Aksi AI Agent**), atau `"escalate_human"` |
| `POST /ai/v1/evaluate` | Saat user menekan **Run Test Suite** sebelum Publish | Laporan 10 skenario uji (`passed_all`, `results[]`) |

## 4. Cara Panggil `POST /ai/v1/chat/turn` dari Next.js (Cukup 1x Panggil!)
1. Next.js cukup mengirim 1 request ke `POST /ai/v1/chat/turn` dengan mengisi:
   - Header `X-Internal-Service-Key` dan `X-Google-Access-Token`
   - Body `sheets_context`:
     ```json
     {
       "spreadsheet_id": "1AbCdEf...",
       "dry_run": false,
       "idempotency_key": "tg_update_123456",
       "default_booking_status": "CONFIRMED"
     }
     ```
     *(Set `"dry_run": true` di halaman **Simulasi Chat** agar tidak mengubah data transaksi asli, dan `"dry_run": false` di Telegram live agar benar-benar menulis ke Google Sheets!)*
2. Python AI Service secara otomatis menjalankan loop internal (maks 4 putaran): LLM → Guardrails (konfirmasi 2-langkah & anti harga Rp0) → **Business Action Engine (cek harga asli, lock anti double-booking, pre-write header check, tulis ke Google Sheets)** → LLM merangkai jawaban final.
3. Next.js langsung menerima respons final berisi:
   - `reply_text` (kirim langsung ke Telegram / UI Simulasi),
   - `executed_actions[]` (langsung tampilkan di panel **Log Aksi AI Agent** & simpan ke `activity_logs`),
   - `updated_pending_confirmation` (simpan ke MongoDB `conversations`),
   - `usage` (simpan ke MongoDB `usage_metrics`).

## 5. Dokumentasi Interaktif (Swagger UI)
Saat service berjalan lokal di port `8001`, tim Next.js & UI/UX dapat melihat seluruh skema JSON request/response secara langsung di:
- `http://127.0.0.1:8001/docs`
- `http://127.0.0.1:8001/openapi.json` (dapat dipakai untuk auto-generate TypeScript types di Next.js!)
