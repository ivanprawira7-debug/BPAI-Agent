"""Runtime Guardrails (Defense-in-Depth) untuk AI Agent Runtime.

Bertanggung jawab menjaga keamanan setiap respons LLM sebelum dikembalikan ke Next.js:
1. Menolak pemanggilan tool yang tidak terdaftar / tidak aktif (anti unauthorized tool call).
2. Membersihkan argumen tak dikenal (seperti percobaan LLM menyisipkan `total_price=0`).
3. Menahan eksekusi tool jika data wajib pelanggan masih kosong -> ubah jadi pertanyaan sopan.
4. Memaksa Konfirmasi 2-Langkah pada tool mutasi (`requires_confirmation=True`) bila belum ada
   persetujuan eksplisit dari pelanggan pada turn sebelumnya (`pending_confirmation`).
5. Mengonversi pemanggilan `escalate_to_human` menjadi `action="escalate_human"`.
"""

from datetime import datetime, timedelta
from typing import Any

from app.agent.owner_tools import OWNER_ONLY_TOOL_NAMES
from app.contracts.agent import ToolDefinition
from app.contracts.chat import (
    ChatTurnRequest,
    ChatTurnResponse,
    PendingConfirmation,
    ToolCallProposal,
)
from app.llm.types import LLMResponse, LLMToolCall

FIELD_LABELS_ID: dict[str, str] = {
    "item_name": "nama produk/unit/layanan",
    "start_datetime_iso": "tanggal dan jam mulai",
    "duration_hours": "durasi (jam)",
    "duration_days": "durasi (hari)",
    "duration_or_quantity": "durasi atau jumlah pesanan",
    "quantity": "jumlah",
    "customer_name": "nama lengkap Anda",
    "customer_phone": "nomor HP / WhatsApp aktif Anda",
    "transaction_id": "kode transaksi/booking",
    "reason": "alasan pembatalan",
}

CONFIRMATION_TTL_MINUTES = 15

AFFIRMATIVE_WORDS = ("ya", "iya", "setuju", "oke", "ok", "lanjut", "betul", "benar", "proses", "gas", "confirm")
CONFIRMATION_PROMPT_HINTS = ("konfirmasi", "setuju", "sudah benar", "melanjutkan", "ya / tidak", "ya/tidak")


def _assistant_asked_confirmation_and_user_agreed(request: ChatTurnRequest) -> bool:
    """True jika pada turn tepat sebelumnya bot sudah meminta konfirmasi & user kini menjawab setuju.

    Menghindari bot menanyakan konfirmasi 2 kali berturut-turut, sambil tetap 100% memblokir
    booking 1-turn yang belum pernah dirangkum oleh bot.
    """
    if not request.history or not request.user_message:
        return False

    last_assistant = next(
        (m.content.lower() for m in reversed(request.history) if m.role == "assistant"),
        "",
    )
    if not last_assistant or not any(hint in last_assistant for hint in CONFIRMATION_PROMPT_HINTS):
        return False

    user_words = set(request.user_message.lower().replace(",", " ").replace(".", " ").split())
    return bool(user_words.intersection(AFFIRMATIVE_WORDS))


def sanitize_tool_arguments(
    tool_def: ToolDefinition,
    raw_arguments: dict[str, Any],
) -> dict[str, Any]:
    """Hanya meloloskan parameter yang benar-benar ada di `input_schema.properties` tool.

    Ini secara struktural membuang field berbahaya yang mungkin dihalusinasikan LLM
    (mis. `total_price`, `discount`, atau field manipulasi lainnya).
    """
    allowed_props = set((tool_def.input_schema.get("properties") or {}).keys())
    if not allowed_props:
        return {}
    return {k: v for k, v in raw_arguments.items() if k in allowed_props}


def find_missing_required_fields(
    tool_def: ToolDefinition,
    arguments: dict[str, Any],
) -> list[str]:
    """Mencari parameter wajib (di luar `customer_confirmed`) yang masih kosong."""
    required = tool_def.input_schema.get("required") or []
    missing: list[str] = []
    for field in required:
        if field == "customer_confirmed":
            continue
        val = arguments.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)

    if tool_def.tool_name == "create_booking":
        tx_cols = (tool_def.sheet_binding.get("transactions") or {}).get("columns") or {}
        if tx_cols.get("start_datetime"):
            start_val = arguments.get("start_datetime_iso")
            if start_val is None or (isinstance(start_val, str) and not start_val.strip()):
                if "start_datetime_iso" not in missing:
                    missing.append("start_datetime_iso")
        has_dur_or_qty = any(
            arguments.get(k) not in (None, "", 0)
            for k in ("duration_hours", "duration_days", "quantity")
        )
        if not has_dur_or_qty:
            missing.append("duration_or_quantity")

    return missing


def format_confirmation_summary(tool_name: str, arguments: dict[str, Any]) -> str:
    """Menyusun ringkasan detail pesanan/aksi yang mudah dibaca pelanggan UMKM."""
    lines: list[str] = []
    skip_keys = {"customer_confirmed"}
    for key, value in arguments.items():
        if key in skip_keys or value is None or value == "":
            continue
        label = FIELD_LABELS_ID.get(key, key.replace("_", " "))
        lines.append(f"- {label.capitalize()}: {value}")

    action_title = (
        "pemesanan/booking"
        if tool_name == "create_booking"
        else "pembaruan pesanan"
        if tool_name == "update_booking"
        else "pembatalan pesanan"
        if tool_name == "cancel_booking"
        else tool_name
    )
    details = "\n".join(lines) if lines else "- (sesuai permintaan Anda)"
    return (
        f"Sebelum saya proses {action_title} ini, mohon konfirmasi detail berikut:\n"
        f"{details}\n\n"
        "Apakah data di atas sudah benar dan Anda setuju untuk melanjutkan? (Balas Ya / Tidak)"
    )


def _compute_expiry_iso(current_local_datetime_iso: str) -> str | None:
    try:
        dt = datetime.fromisoformat(current_local_datetime_iso)
        return (dt + timedelta(minutes=CONFIRMATION_TTL_MINUTES)).isoformat()
    except ValueError:
        return None


def _is_confirmation_not_expired(
    pending: PendingConfirmation,
    current_local_datetime_iso: str,
) -> bool:
    if not pending.expires_at_iso:
        return True
    try:
        now_dt = datetime.fromisoformat(current_local_datetime_iso)
        exp_dt = datetime.fromisoformat(pending.expires_at_iso)
        return now_dt <= exp_dt
    except ValueError:
        return True


def _build_action_summary(tool_def: ToolDefinition, arguments: dict[str, Any]) -> str:
    """Membuat ringkasan pendek aksi tool untuk panel 'Log Aksi AI Agent' di UI."""
    sheets = [
        b["sheet_name"]
        for b in tool_def.sheet_binding.values()
        if isinstance(b, dict) and b.get("sheet_name")
    ]
    sheet_part = f" ({' & '.join(sheets)})" if sheets else ""
    target = arguments.get("item_name") or arguments.get("transaction_id") or arguments.get("query")
    if target:
        return f"Menjalankan {tool_def.tool_name} untuk '{target}'{sheet_part}"
    return f"Menjalankan {tool_def.tool_name}{sheet_part}"


def apply_runtime_guardrails(
    *,
    request: ChatTurnRequest,
    llm_response: LLMResponse,
    should_refresh_summary: bool,
) -> ChatTurnResponse:
    """Memvalidasi output LLM dan menerjemahkannya ke kontrak `ChatTurnResponse` yang aman."""
    allowed_tools: dict[str, ToolDefinition] = {
        t.tool_name: t for t in request.agent.tools if t.enabled
    }

    # Jalur 1: LLM mengembalikan balasan teks biasa (tanpa tool call)
    if not llm_response.has_tool_calls:
        reply_text = (llm_response.text or "").strip()
        if not reply_text:
            reply_text = (
                "Maaf, saya belum menangkap maksud pesan Anda dengan jelas. "
                "Bisa tolong jelaskan kembali kebutuhannya?"
            )

        # Jika user menolak/membatalkan konfirmasi tertunda, bersihkan pending_confirmation
        updated_pending = request.pending_confirmation
        user_lower = (request.user_message or "").lower()
        if updated_pending and any(
            kw in user_lower for kw in ("batal", "tidak", "gak jadi", "ga jadi", "cancel", "jangan")
        ):
            updated_pending = None

        return ChatTurnResponse(
            action="reply",
            reply_text=reply_text,
            updated_pending_confirmation=updated_pending,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    # Jalur 2: LLM mengusulkan tool call (ambil 1 tool call pertama per handoff turn)
    call: LLMToolCall = llm_response.tool_calls[0]

    # 2a. Validasi otorisasi tool (termasuk isolasi khusus owner)
    if call.name in OWNER_ONLY_TOOL_NAMES and request.caller_role != "owner":
        return ChatTurnResponse(
            action="reply",
            reply_text=(
                "Maaf, informasi data pelanggan atau struktur internal spreadsheet hanya "
                "dapat diakses oleh pemilik usaha yang terverifikasi."
            ),
            updated_pending_confirmation=request.pending_confirmation,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    tool_def = allowed_tools.get(call.name)
    if tool_def is None:
        return ChatTurnResponse(
            action="reply",
            reply_text=(
                "Maaf, permintaan tersebut tidak dapat diproses otomatis oleh sistem saat ini. "
                "Ada hal lain yang bisa saya bantu, atau ingin saya hubungkan ke admin?"
            ),
            updated_pending_confirmation=request.pending_confirmation,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    sanitized_args = sanitize_tool_arguments(tool_def, call.arguments)

    # 2b. Penanganan khusus eskalasi ke admin manusia
    if call.name == "escalate_to_human":
        reason = str(sanitized_args.get("reason") or "Membutuhkan bantuan admin manusia.")
        return ChatTurnResponse(
            action="escalate_human",
            reply_text=(
                "Baik, pesan Anda saya teruskan ke admin kami agar bisa ditangani langsung. "
                "Mohon ditunggu sebentar ya."
            ),
            escalation_reason=reason,
            updated_pending_confirmation=None,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    # 2c. Cek kelengkapan field wajib (mis. nama & nomor HP pelanggan)
    missing_fields = find_missing_required_fields(tool_def, sanitized_args)
    if missing_fields:
        readable = ", ".join(
            FIELD_LABELS_ID.get(f, f.replace("_", " ")) for f in missing_fields
        )
        return ChatTurnResponse(
            action="reply",
            reply_text=(
                f"Baik, sebelum saya lanjutkan, boleh informasikan terlebih dahulu {readable}?"
            ),
            updated_pending_confirmation=request.pending_confirmation,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    # 2d. Paksa Konfirmasi 2-Langkah untuk tool mutasi (kecuali dimatikan eksplisit via config)
    if tool_def.requires_confirmation and request.agent.require_explicit_confirmation:
        pending = request.pending_confirmation
        has_valid_pending = (
            pending is not None
            and pending.tool_name == call.name
            and _is_confirmation_not_expired(pending, request.agent.current_local_datetime_iso)
        )
        is_confirmed = bool(sanitized_args.get("customer_confirmed")) is True
        confirmed_via_history = _assistant_asked_confirmation_and_user_agreed(request)

        if not ((has_valid_pending or confirmed_via_history) and is_confirmed):
            summary_prompt = format_confirmation_summary(call.name, sanitized_args)
            new_pending = PendingConfirmation(
                tool_name=call.name,
                summary=summary_prompt,
                arguments={k: v for k, v in sanitized_args.items() if k != "customer_confirmed"},
                expires_at_iso=_compute_expiry_iso(request.agent.current_local_datetime_iso),
            )
            return ChatTurnResponse(
                action="reply",
                reply_text=summary_prompt,
                updated_pending_confirmation=new_pending,
                should_refresh_summary=should_refresh_summary,
                usage=llm_response.usage,
            )

        # Sudah dikonfirmasi di turn sebelumnya & valid -> loloskan eksekusi tool & bersihkan pending!
        return ChatTurnResponse(
            action="tool_call",
            tool_call=ToolCallProposal(
                tool_call_id=call.id,
                tool_name=call.name,
                arguments=sanitized_args,
                requires_user_confirmation=False,
                action_summary=_build_action_summary(tool_def, sanitized_args),
            ),
            updated_pending_confirmation=None,
            should_refresh_summary=should_refresh_summary,
            usage=llm_response.usage,
        )

    # 2e. Tool read-only atau non-confirmation yang valid -> langsung handoff ke Next.js Action Engine
    return ChatTurnResponse(
        action="tool_call",
        tool_call=ToolCallProposal(
            tool_call_id=call.id,
            tool_name=call.name,
            arguments=sanitized_args,
            requires_user_confirmation=False,
            action_summary=_build_action_summary(tool_def, sanitized_args),
        ),
        updated_pending_confirmation=request.pending_confirmation,
        should_refresh_summary=should_refresh_summary,
        usage=llm_response.usage,
    )
