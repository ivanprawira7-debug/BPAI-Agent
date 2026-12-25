"""Kontrak data (Pydantic v2) untuk Agent Compiler & Tool Registry."""

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.contracts.spreadsheet import TableRelationship, WorksheetMapping

TIMEZONE_ALIASES: dict[str, str] = {
    "wib": "Asia/Jakarta",
    "wib (utc+7)": "Asia/Jakarta",
    "utc+7": "Asia/Jakarta",
    "wita": "Asia/Makassar",
    "wita (utc+8)": "Asia/Makassar",
    "utc+8": "Asia/Makassar",
    "wit": "Asia/Jayapura",
    "wit (utc+9)": "Asia/Jayapura",
    "utc+9": "Asia/Jayapura",
}

PERSONALITY_ALIASES: dict[str, str] = {
    "ramah": "friendly",
    "formal": "professional",
    "santai": "casual",
    "singkat": "concise",
}


class BusinessProfile(BaseModel):
    """Profil dasar bisnis yang disuntikkan ke konteks AI Agent."""

    business_id: str
    business_name: str
    business_type: str
    description: str = ""
    phone: str = ""
    address: str = ""
    open_time: str = Field(default="", description="Jam buka dari form UI (mis. '09:00').")
    close_time: str = Field(default="", description="Jam tutup dari form UI (mis. '23:00').")
    timezone: str = "Asia/Jakarta"
    currency: str = "IDR"
    language: str = "id"

    @field_validator("timezone", mode="before")
    @classmethod
    def normalize_timezone(cls, value: Any) -> str:
        raw = str(value or "Asia/Jakarta").strip()
        return TIMEZONE_ALIASES.get(raw.lower(), raw)


class BotIdentity(BaseModel):
    """Identitas dan gaya komunikasi chatbot."""

    bot_name: str = Field(..., min_length=1, examples=["Asisten Rental PS Nusantara"])
    welcome_message: str = Field(
        default="Halo! Ada yang bisa saya bantu hari ini?",
    )
    language: str = "id"
    personality: Literal["friendly", "professional", "casual", "concise"] = "friendly"
    response_style: str = "ramah, jelas, dan langsung ke inti"

    @field_validator("personality", mode="before")
    @classmethod
    def normalize_personality(cls, value: Any) -> str:
        raw = str(value or "friendly").strip().lower()
        return PERSONALITY_ALIASES.get(raw, raw)


class BusinessRules(BaseModel):
    """Aturan operasional yang disetujui pemilik usaha."""

    operating_hours: str = Field(default="")
    custom_instructions: str = Field(
        default="",
        description="Teks bebas dari kotak 'Aturan Operasional Bot' pada UI Konfigurasi AI Agent.",
    )
    pricing_notes: str = ""
    minimum_transaction: str = ""
    cancellation_policy: str = ""
    booking_rules: str = ""
    payment_requirements: str = ""
    default_booking_status: Literal["CONFIRMED", "PENDING_CONFIRMATION", "PENDING_PAYMENT"] = (
        "CONFIRMED"
    )


class CustomerRequirements(BaseModel):
    """Informasi pelanggan yang wajib dikumpulkan sebelum eksekusi transaksi."""

    require_name: bool = True
    require_phone: bool = True
    additional_required_fields: list[str] = Field(default_factory=list)


class ApprovedSchemaInput(BaseModel):
    """Skema database yang sudah berstatus APPROVED oleh pemilik usaha."""

    schema_version: int = Field(..., ge=1)
    structure_hash: str
    worksheets: list[WorksheetMapping]
    relationships: list[TableRelationship] = Field(default_factory=list)


class ToolDefinition(BaseModel):
    """Definisi 1 business tool yang diizinkan untuk dipanggil oleh LLM."""

    tool_name: str = Field(..., examples=["check_availability"])
    action_type: Literal["read", "write"]
    description: str
    ui_summary: str = Field(
        default="",
        description="Ringkasan pendek Bahasa Indonesia untuk ditampilkan di bawah toggle UI Tools.",
        examples=["Baca dari sheet Data_PS dan Penyewaan"],
    )
    input_schema: dict[str, Any] = Field(
        ...,
        description="JSON Schema standar untuk validasi parameter tool.",
    )
    requires_confirmation: bool = Field(
        default=False,
        description="Wajib True untuk tool mutasi data seperti create_booking/cancel_booking.",
    )
    enabled: bool = True
    sheet_binding: dict[str, Any] = Field(
        default_factory=dict,
        description="Referensi tab & kolom approved yang dipakai Business Action Engine.",
    )


class CompileAgentRequest(BaseModel):
    """Payload dari Next.js untuk mengompilasi konfigurasi AI Agent secara deterministik."""

    business_profile: BusinessProfile
    bot_identity: BotIdentity
    business_rules: BusinessRules
    customer_requirements: CustomerRequirements
    approved_schema: ApprovedSchemaInput
    enabled_capabilities: list[str] = Field(
        ...,
        min_length=1,
        examples=[["get_product_information", "check_availability", "create_booking"]],
    )


class CompiledAgentResponse(BaseModel):
    """Hasil kompilasi konfigurasi agent (siap disimpan sebagai versi baru di MongoDB)."""

    config_hash: str
    schema_version: int
    compiled_system_prompt: str
    tools: list[ToolDefinition]
    suggested_quick_prompts: list[str] = Field(
        default_factory=list,
        description="3 contoh pesan uji cepat untuk chip 'Skenario Cepat' di halaman Simulasi Chat.",
    )
    warnings: list[str] = Field(default_factory=list)
