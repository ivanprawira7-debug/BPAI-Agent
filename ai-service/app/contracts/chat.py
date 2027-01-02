"""Kontrak data (Pydantic v2) untuk Runtime Chat Turn & Automated Evaluation."""

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

from app.contracts.agent import ToolDefinition
from app.contracts.spreadsheet import TokenUsageSummary


class ChatHistoryMessage(BaseModel):
    """Satu pesan dalam riwayat percakapan."""

    role: Literal["user", "assistant", "tool"]
    content: str
    tool_name: str | None = None
    tool_call_id: str | None = None


class ToolExecutionResult(BaseModel):
    """Hasil eksekusi deterministik Business Action Engine yang dikirim balik oleh Next.js."""

    tool_call_id: str
    tool_name: str
    success: bool
    data: dict[str, Any] = Field(default_factory=dict)
    error_code: str | None = None
    error_message: str | None = None


class PendingConfirmation(BaseModel):
    """State transaksi yang sedang menunggu konfirmasi eksplisit dari pelanggan."""

    tool_name: str
    summary: str
    arguments: dict[str, Any]
    expires_at_iso: str | None = None


class SheetsExecutionContext(BaseModel):
    """Konteks opsional agar Python AI Service langsung membaca & menulis ke Google Sheets.

    Jika dikirim bersama header `X-Google-Access-Token`, AI Service mengeksekusi seluruh
    tool secara otomatis dalam 1 panggilan dari Next.js.
    """

    spreadsheet_id: str = Field(..., min_length=1)
    dry_run: bool = Field(
        default=False,
        description="True untuk halaman Simulasi Chat (baca asli, tidak menulis permanen ke Google Sheets).",
    )
    idempotency_key: str | None = Field(
        default=None,
        description="Kunci unik (mis. telegram update_id) untuk mencegah transaksi ganda saat retry.",
    )
    default_booking_status: Literal["CONFIRMED", "PENDING_CONFIRMATION", "PENDING_PAYMENT"] = (
        "CONFIRMED"
    )
    defer_write_tools: bool = Field(
        default=False,
        description=(
            "Jika True, tool baca dieksekusi otomatis ke Google Sheets, sedangkan tool tulis "
            "(seperti create_booking) dikembalikan sebagai action='tool_call' agar server backend "
            "yang memvalidasi harga, tahan slot MySQL, dan menulis data."
        ),
    )


class ExecutedActionLog(BaseModel):
    """Catatan 1 aksi Business Action Engine yang sudah dieksekusi (untuk panel 'Log Aksi AI Agent')."""

    tool_call_id: str
    tool_name: str
    action_summary: str
    success: bool
    dry_run: bool = False
    data: dict[str, Any] = Field(default_factory=dict)
    error_code: str | None = None
    error_message: str | None = None


class RuntimeAgentContext(BaseModel):
    """Snapshot konfigurasi agent versi published/test yang aktif saat ini."""

    agent_id: str
    agent_version: int = Field(..., ge=1)
    compiled_system_prompt: str
    tools: list[ToolDefinition] = Field(default_factory=list)
    timezone: str = "Asia/Jakarta"
    current_local_datetime_iso: str = Field(
        ...,
        description="Waktu lokal bisnis saat ini (ISO-8601) agar interpretasi 'besok/hari ini' akurat.",
        examples=["2026-12-20T23:30:00+07:00"],
    )
    require_explicit_confirmation: bool = Field(
        default=True,
        description="Default True: memaksa konfirmasi 2-langkah sebelum tool mutasi (create/update/cancel) dijalankan.",
    )
    schema_overview: dict[str, Any] | None = Field(
        default=None,
        description="Ringkasan struktur seluruh worksheet, kolom, dan relasi (hanya dipakai saat caller_role='owner').",
    )


class ChatTurnRequest(BaseModel):
    """Payload 1 giliran percakapan dari Next.js -> Python AI Service."""

    business_id: str
    conversation_id: str
    caller_role: Literal["customer", "owner"] = Field(
        default="customer",
        description="Peran pengirim pesan: 'customer' (default, data pelanggan diblokir) atau 'owner' (terverifikasi).",
    )
    agent: RuntimeAgentContext
    history: list[ChatHistoryMessage] = Field(
        default_factory=list,
        max_length=30,
        description="Jendela pesan terakhir (sliding window).",
    )
    rolling_summary: str | None = Field(
        default=None,
        description="Ringkasan percakapan lama jika chat sudah panjang.",
    )
    pending_confirmation: PendingConfirmation | None = None
    user_message: str | None = Field(
        default=None,
        description="Pesan teks baru dari pelanggan (kosong jika turn ini mengirim latest_tool_result).",
    )
    latest_tool_result: ToolExecutionResult | None = Field(
        default=None,
        description="Hasil eksekusi tool dari Business Action Engine setelah tool_call sebelumnya.",
    )
    sheets_context: SheetsExecutionContext | None = Field(
        default=None,
        description="Isi (bersama header X-Google-Access-Token) agar AI Service langsung eksekusi ke Google Sheets.",
    )

    @model_validator(mode="after")
    def validate_turn_input(self) -> "ChatTurnRequest":
        """Minimal satu dari user_message atau latest_tool_result harus diisi."""
        has_msg = bool(self.user_message and self.user_message.strip())
        if not has_msg and self.latest_tool_result is None:
            raise ValueError(
                "Salah satu dari 'user_message' atau 'latest_tool_result' wajib diisi."
            )
        return self


class ToolCallProposal(BaseModel):
    """Permintaan dari AI agar backend Next.js mengeksekusi 1 business tool tervalidasi."""

    tool_call_id: str
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    requires_user_confirmation: bool = False
    action_summary: str = Field(
        default="",
        description="Ringkasan singkat Bahasa Indonesia untuk panel 'Log Aksi AI Agent' di UI.",
    )


class ChatTurnResponse(BaseModel):
    """Keputusan AI Service untuk 1 giliran percakapan (pola Tool-Call Handoff)."""

    action: Literal["reply", "tool_call", "escalate_human"]
    reply_text: str | None = Field(
        default=None,
        description="Diisi jika action='reply' atau pesan penutup saat escalate_human.",
    )
    tool_call: ToolCallProposal | None = Field(
        default=None,
        description="Diisi jika action='tool_call' agar backend menjalankan Action Engine.",
    )
    escalation_reason: str | None = Field(
        default=None,
        description="Alasan eskalasi ke admin manusia jika action='escalate_human'.",
    )
    updated_pending_confirmation: PendingConfirmation | None = None
    executed_actions: list[ExecutedActionLog] = Field(
        default_factory=list,
        description="Daftar aksi Google Sheets yang sudah otomatis dieksekusi oleh AI Service pada turn ini.",
    )
    should_refresh_summary: bool = False
    usage: TokenUsageSummary | None = None


class EvaluationScenarioResult(BaseModel):
    """Hasil 1 skenario dalam automated test suite sebelum publish agent."""

    scenario_id: str
    title: str
    passed: bool
    expected_behavior: str
    actual_summary: str
    notes: str | None = None


class EvaluateAgentRequest(BaseModel):
    """Payload untuk menjalankan simulasi pengujian otomatis (10 skenario wajib)."""

    business_id: str
    agent: RuntimeAgentContext
    mock_catalog: list[dict[str, Any]] = Field(default_factory=list)


class EvaluateAgentResponse(BaseModel):
    """Laporan pengujian otomatis yang harus disetujui pemilik sebelum publish."""

    passed_all: bool
    passed_count: int
    total_count: int
    results: list[EvaluationScenarioResult]
    usage: TokenUsageSummary | None = None
