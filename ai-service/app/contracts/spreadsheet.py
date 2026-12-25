"""Kontrak data (Pydantic v2) untuk Database Analyzer & Schema Drift Detection."""

from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


class ColumnDataType(str, Enum):
    """Tipe data kolom yang terdeteksi secara deterministik & semantik."""

    STRING = "string"
    INTEGER = "integer"
    DECIMAL = "decimal"
    CURRENCY = "currency"
    DATE = "date"
    TIME = "time"
    DATETIME = "datetime"
    BOOLEAN = "boolean"
    PHONE = "phone"
    EMAIL = "email"
    ENUM = "enum"
    UNKNOWN = "unknown"


class WorksheetRole(str, Enum):
    """Peran bisnis sebuah worksheet di dalam Google Sheets UMKM."""

    INVENTORY = "inventory"
    SERVICES = "services"
    CUSTOMERS = "customers"
    TRANSACTIONS = "transactions"
    PRICING = "pricing"
    SCHEDULE = "schedule"
    FAQ = "faq"
    OTHER = "other"


class CanonicalField(str, Enum):
    """Konsep field standar lintas industri agar Business Action Engine bersifat universal."""

    ITEM_ID = "item_id"
    ITEM_NAME = "item_name"
    CATEGORY = "category"
    UNIT_PRICE = "unit_price"
    PRICING_UNIT = "pricing_unit"
    STOCK_QTY = "stock_qty"
    STATUS = "status"
    CUSTOMER_ID = "customer_id"
    CUSTOMER_NAME = "customer_name"
    CUSTOMER_PHONE = "customer_phone"
    TRANSACTION_ID = "transaction_id"
    START_DATETIME = "start_datetime"
    END_DATETIME = "end_datetime"
    DURATION = "duration"
    QUANTITY = "quantity"
    TOTAL_PRICE = "total_price"
    NOTES = "notes"
    CREATED_AT = "created_at"
    UNMAPPED = "unmapped"


class RawWorksheetInput(BaseModel):
    """Data mentah 1 worksheet yang dikirim backend Next.js dari Google Sheets API."""

    sheet_name: str = Field(..., min_length=1, examples=["Data_PS"])
    sheet_id: str | int | None = Field(default=None, examples=[0])
    headers: list[str] = Field(
        default_factory=list,
        description="Daftar nama kolom pada baris header (jika sudah diketahui).",
        examples=[["id_ps", "nama_ps", "harga_per_jam", "status"]],
    )
    sample_rows: list[list[Any]] = Field(
        default_factory=list,
        max_length=50,
        description="Maksimal 50 baris sampel data (sudah dibatasi agar hemat token).",
    )
    total_rows: int = Field(default=0, ge=0)


class AnalyzeSpreadsheetRequest(BaseModel):
    """Payload dari Next.js untuk menganalisis struktur spreadsheet milik bisnis."""

    business_id: str = Field(..., min_length=1)
    business_name: str = Field(..., min_length=1, examples=["Rental PS Jaya"])
    business_type: str = Field(..., min_length=1, examples=["playstation_rental"])
    currency: str = Field(default="IDR", min_length=3, max_length=5)
    language: str = Field(default="id", min_length=2, max_length=10)
    spreadsheet_id: str = Field(..., min_length=1)
    spreadsheet_name: str = Field(..., min_length=1)
    worksheets: list[RawWorksheetInput] = Field(..., min_length=1)


class ColumnMapping(BaseModel):
    """Hasil pemetaan 1 kolom spreadsheet ke konsep kanonik."""

    original_name: str
    column_index: int = Field(..., ge=0)
    canonical_field: CanonicalField = CanonicalField.UNMAPPED
    data_type: ColumnDataType = ColumnDataType.UNKNOWN
    nullable: bool = True
    is_primary_key: bool = False
    is_foreign_key: bool = False
    ui_role_label: str = Field(
        default="Field Opsional",
        description="Label peran ramah UI Figma: Primary Key | Foreign Key | Field Wajib | Field Opsional.",
    )
    is_formula_suspected: bool = Field(
        default=False,
        description="Penanda agar Business Action Engine tidak menimpa kolom berformula.",
    )
    sample_values_redacted: list[str] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)
    needs_review: bool = False
    notes: str | None = None


class WorksheetMapping(BaseModel):
    """Hasil analisis 1 worksheet."""

    sheet_name: str
    sheet_id: str | int | None = None
    header_row_index: int = Field(default=0, ge=0)
    role: WorksheetRole
    confidence: float = Field(..., ge=0.0, le=1.0)
    needs_review: bool = Field(
        default=False,
        description="True jika ada kolom ber-confidence rendah/formula atau PK belum jelas (badge 'Perlu Review').",
    )
    primary_key_column: str | None = None
    key_columns: list[str] = Field(
        default_factory=list,
        description="Ringkasan 3-4 kolom utama untuk tabel Dashboard ('Kolom Utama').",
    )
    columns: list[ColumnMapping] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class TableRelationship(BaseModel):
    """Relasi antartabel (Foreign Key -> Primary Key) yang terdeteksi."""

    from_sheet: str
    from_column: str
    to_sheet: str
    to_column: str
    relationship_type: Literal["many_to_one", "one_to_one", "one_to_many"] = "many_to_one"
    confidence: float = Field(..., ge=0.0, le=1.0)
    description: str = Field(
        default="",
        description="Penjelasan singkat Bahasa Indonesia untuk kartu 'Relasi Antar-Tabel' di UI.",
        examples=["Menghubungkan transaksi ke unit PS"],
    )


class TokenUsageSummary(BaseModel):
    """Ringkasan pemakaian token LLM untuk pelacakan biaya per bisnis."""

    provider: str
    model: str
    prompt_tokens: int = Field(default=0, ge=0)
    completion_tokens: int = Field(default=0, ge=0)
    total_tokens: int = Field(default=0, ge=0)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)


class SchemaAnalysisResponse(BaseModel):
    """Draft hasil analisis database yang wajib ditinjau & disetujui pemilik usaha."""

    structure_hash: str = Field(
        ...,
        description="SHA-256 hash dari daftar worksheet & header untuk deteksi schema drift.",
    )
    overall_confidence: float = Field(..., ge=0.0, le=1.0)
    worksheets: list[WorksheetMapping]
    relationships: list[TableRelationship] = Field(default_factory=list)
    recommended_capabilities: list[str] = Field(
        default_factory=list,
        examples=[["check_availability", "get_rental_price", "create_booking", "get_booking_status"]],
    )
    warnings: list[str] = Field(default_factory=list)
    requires_owner_review: bool = True
    usage: TokenUsageSummary | None = None


class WorksheetHeaderSnapshot(BaseModel):
    """Snapshot ringkas nama tab dan daftar kolom saat ini untuk cek drift."""

    sheet_name: str
    headers: list[str] = Field(default_factory=list)


class SchemaDriftRequest(BaseModel):
    """Payload untuk membandingkan struktur spreadsheet terbaru vs approved schema."""

    business_id: str
    approved_structure_hash: str
    approved_worksheets: list[WorksheetMapping]
    active_tools: list[str] = Field(default_factory=list)
    current_snapshot: list[WorksheetHeaderSnapshot]


class SchemaDriftResponse(BaseModel):
    """Laporan perubahan struktur spreadsheet dan dampaknya pada chatbot."""

    has_drift: bool
    current_structure_hash: str
    breaking_changes: list[str] = Field(default_factory=list)
    non_breaking_changes: list[str] = Field(default_factory=list)
    affected_tools: list[str] = Field(default_factory=list)
    recommended_action: Literal["none", "reanalyze_optional", "pause_writes_and_reapprove"] = "none"
