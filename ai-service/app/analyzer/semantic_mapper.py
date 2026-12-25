"""Tahap 2 Database Analyzer: AI Semantic Mapper (Hybrid Deterministic + LLM).

Menggabungkan profil deterministik (Tahap 1) dengan penalaran semantik LLM
(Structured Output) untuk memetakan kolom lokal UMKM ke CanonicalField,
menentukan peran worksheet, relasi, rekomendasi tools, dan penandaan review.
"""

import json
import re
from typing import Literal

from pydantic import BaseModel, Field

from app.analyzer.profiler import (
    ColumnProfile,
    SpreadsheetProfile,
    WorksheetProfile,
    profile_spreadsheet,
)
from app.contracts.spreadsheet import (
    AnalyzeSpreadsheetRequest,
    CanonicalField,
    ColumnDataType,
    ColumnMapping,
    SchemaAnalysisResponse,
    TableRelationship,
    TokenUsageSummary,
    WorksheetMapping,
    WorksheetRole,
)
from app.llm.base import BaseLLMProvider
from app.llm.mock_provider import MockLLMProvider

ANALYZER_SYSTEM_PROMPT = (
    "Kamu adalah Senior Database Architect untuk platform BPAI Agent.\n"
    "Tugasmu adalah menganalisis profil ringkas spreadsheet milik bisnis UMKM dan memetakannya ke skema kanonik universal.\n\n"
    "ATURAN PENTING:\n"
    "1. Jangan berasumsi semua bisnis memakai nama kolom yang sama (mis. 'harga_per_jam', 'tarif', 'biaya_per_kg' semuanya adalah 'unit_price').\n"
    "2. Tetap petakan kolom yang jelas maknanya meskipun bersifat denormalisasi di tabel transaksi (mis. 'nama_pelanggan' -> 'customer_name', 'no_hp' -> 'customer_phone', 'nama_motor' -> 'item_name').\n"
    "3. Jangan menebak dengan confidence tinggi jika arti kolom tidak jelas — beri confidence < 0.75 dan jelaskan alasannya di `notes`.\n"
    "4. Gunakan bukti `pk_candidate_column` dan `fk_candidates` dari profiler untuk menentukan relasi antartabel, dan isi `description` singkat dalam Bahasa Indonesia (mis. 'Menghubungkan transaksi ke unit PS').\n"
    "5. Rekomendasikan `recommended_capabilities` HANYA yang benar-benar didukung oleh worksheet yang ada, dari daftar standar:\n"
    "   - get_product_information\n"
    "   - get_rental_price\n"
    "   - check_availability\n"
    "   - check_inventory\n"
    "   - register_customer\n"
    "   - create_booking\n"
    "   - update_booking\n"
    "   - get_booking_status\n"
    "   - cancel_booking\n"
    "6. Tulis semua `notes`, `description`, dan `warnings` dalam Bahasa Indonesia yang jelas bagi pemilik UMKM."
)


class LLMColumnSuggestion(BaseModel):
    """Pemetaan semantik yang diusulkan LLM untuk 1 kolom."""

    original_name: str
    canonical_field: CanonicalField = CanonicalField.UNMAPPED
    data_type: ColumnDataType | None = None
    is_primary_key: bool = False
    confidence: float = Field(default=0.7, ge=0.0, le=1.0)
    notes: str | None = None


class LLMWorksheetSuggestion(BaseModel):
    """Pemetaan semantik yang diusulkan LLM untuk 1 worksheet."""

    sheet_name: str
    role: WorksheetRole = WorksheetRole.OTHER
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)
    primary_key_column: str | None = None
    columns: list[LLMColumnSuggestion] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class LLMRelationshipSuggestion(BaseModel):
    """Relasi antartabel yang diusulkan LLM."""

    from_sheet: str
    from_column: str
    to_sheet: str
    to_column: str
    relationship_type: Literal["many_to_one", "one_to_one", "one_to_many"] = "many_to_one"
    confidence: float = Field(default=0.8, ge=0.0, le=1.0)
    description: str = ""


class LLMSemanticResult(BaseModel):
    """Schema JSON Structured Output yang wajib dikembalikan oleh LLM."""

    worksheets: list[LLMWorksheetSuggestion]
    relationships: list[LLMRelationshipSuggestion] = Field(default_factory=list)
    recommended_capabilities: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


def _guess_worksheet_role(ws: WorksheetProfile) -> tuple[WorksheetRole, float]:
    """Heuristik lokal untuk mode mock default (tanpa panggilan LLM eksternal)."""
    name = ws.sheet_name.lower()
    headers_joined = " ".join(h.lower() for h in ws.headers)

    if any(k in name for k in ("sewa", "transaksi", "order", "booking", "pesanan", "rental")):
        return WorksheetRole.TRANSACTIONS, 0.9
    if any(k in name for k in ("pelanggan", "customer", "member", "pembeli", "client")):
        return WorksheetRole.CUSTOMERS, 0.92
    if any(k in name for k in ("layanan", "service", "jasa", "paket", "laundry", "menu")):
        return WorksheetRole.SERVICES, 0.88
    if any(k in name for k in ("ps", "unit", "produk", "barang", "invent", "motor", "stok", "konsol")):
        return WorksheetRole.INVENTORY, 0.9
    if any(k in name for k in ("harga", "tarif", "price")):
        return WorksheetRole.PRICING, 0.85
    if any(k in name for k in ("jadwal", "schedule")):
        return WorksheetRole.SCHEDULE, 0.85
    if any(k in name for k in ("faq", "tanya", "info")):
        return WorksheetRole.FAQ, 0.85

    # Fallback berdasarkan kombinasi header
    if any(k in headers_joined for k in ("total", "durasi", "mulai", "selesai")):
        return WorksheetRole.TRANSACTIONS, 0.78
    if any(k in headers_joined for k in ("harga", "tarif", "stok")):
        return WorksheetRole.INVENTORY, 0.76
    return WorksheetRole.OTHER, 0.55


def _guess_column_canonical(
    col: ColumnProfile,
    role: WorksheetRole,
) -> tuple[CanonicalField, float, str | None]:
    """Heuristik pemetaan nama kolom lokal -> CanonicalField untuk mode mock default."""
    name = col.original_name.lower()
    tokens = set(re.split(r"[^a-z0-9]+", name))

    if (
        col.inferred_type == ColumnDataType.PHONE
        or bool(tokens.intersection({"hp", "wa", "telp", "telepon", "whatsapp", "phone"}))
        or any(k in name for k in ("no_hp", "no_wa", "telepon", "whatsapp", "phone"))
    ):
        return CanonicalField.CUSTOMER_PHONE, 0.93, None

    if any(k in name for k in ("total", "grand_total", "subtotal", "jumlah_bayar")):
        return CanonicalField.TOTAL_PRICE, 0.9, None

    if any(k in name for k in ("harga", "tarif", "biaya", "price", "rate")):
        return CanonicalField.UNIT_PRICE, 0.92, None

    if any(k in name for k in ("satuan", "unit_hitung", "per_")):
        return CanonicalField.PRICING_UNIT, 0.84, None

    if any(k in name for k in ("mulai", "start", "checkin", "check_in", "tanggal_sewa", "tgl_masuk")):
        return CanonicalField.START_DATETIME, 0.88, None

    if any(k in name for k in ("selesai", "end", "checkout", "check_out", "tgl_selesai")):
        return CanonicalField.END_DATETIME, 0.88, None

    if any(k in name for k in ("durasi", "lama")) or "jam" in tokens:
        return CanonicalField.DURATION, 0.86, None

    if any(k in name for k in ("jumlah", "berat", "quantity")) or bool(
        tokens.intersection({"qty", "kg"})
    ):
        return CanonicalField.QUANTITY, 0.85, None

    if any(k in name for k in ("stok", "stock", "sisa")):
        return CanonicalField.STOCK_QTY, 0.9, None

    if any(k in name for k in ("status", "kondisi", "keadaan", "state")):
        return CanonicalField.STATUS, 0.88, None

    if any(k in name for k in ("kategori", "category", "tipe")):
        return CanonicalField.CATEGORY, 0.84, None

    if any(k in name for k in ("catatan", "note", "keterangan")):
        return CanonicalField.NOTES, 0.86, None

    if any(k in name for k in ("created", "dibuat", "timestamp")):
        return CanonicalField.CREATED_AT, 0.85, None

    # Deteksi ID dan Nama bergantung pada peran worksheet
    if any(k in name for k in ("id_pelanggan", "kode_pelanggan", "customer_id")):
        return CanonicalField.CUSTOMER_ID, 0.92, None
    if any(k in name for k in ("id_ps", "kode_unit", "id_unit", "id_produk", "kode_layanan", "item_id")):
        return CanonicalField.ITEM_ID, 0.92, None
    if any(k in name for k in ("id_sewa", "id_transaksi", "id_order", "no_order", "kode_booking")):
        return CanonicalField.TRANSACTION_ID, 0.92, None

    if col.is_pk_candidate or name in ("id", "kode", "no"):
        if role == WorksheetRole.CUSTOMERS:
            return CanonicalField.CUSTOMER_ID, 0.9, None
        if role == WorksheetRole.TRANSACTIONS:
            return CanonicalField.TRANSACTION_ID, 0.9, None
        if role in (WorksheetRole.INVENTORY, WorksheetRole.SERVICES, WorksheetRole.PRICING):
            return CanonicalField.ITEM_ID, 0.9, None

    if any(k in name for k in ("nama", "name", "jenis", "produk", "layanan", "konsol", "paket")):
        if role == WorksheetRole.CUSTOMERS or "pelanggan" in name or "customer" in name:
            return CanonicalField.CUSTOMER_NAME, 0.91, None
        return CanonicalField.ITEM_NAME, 0.89, None

    return (
        CanonicalField.UNMAPPED,
        0.55,
        "Kolom belum dipetakan otomatis ke konsep standar; mohon tinjau jika dibutuhkan chatbot.",
    )


def build_heuristic_semantic_result(profile: SpreadsheetProfile) -> LLMSemanticResult:
    """Menghasilkan analisis semantik deterministik untuk mode mock default (offline)."""
    ws_suggestions: list[LLMWorksheetSuggestion] = []
    roles_present: set[WorksheetRole] = set()

    for ws in profile.worksheets:
        role, role_conf = _guess_worksheet_role(ws)
        roles_present.add(role)

        col_suggestions: list[LLMColumnSuggestion] = []
        for col in ws.columns:
            canonical, col_conf, note = _guess_column_canonical(col, role)
            col_suggestions.append(
                LLMColumnSuggestion(
                    original_name=col.original_name,
                    canonical_field=canonical,
                    data_type=col.inferred_type,
                    is_primary_key=col.is_pk_candidate,
                    confidence=col_conf,
                    notes=note,
                )
            )

        ws_suggestions.append(
            LLMWorksheetSuggestion(
                sheet_name=ws.sheet_name,
                role=role,
                confidence=role_conf,
                primary_key_column=ws.pk_candidate_column,
                columns=col_suggestions,
            )
        )

    relationships = [
        LLMRelationshipSuggestion(
            from_sheet=fk.from_sheet,
            from_column=fk.from_column,
            to_sheet=fk.to_sheet,
            to_column=fk.to_column,
            relationship_type="many_to_one",
            confidence=min(0.95, max(0.65, fk.overlap_ratio)),
            description=f"Menghubungkan data {fk.from_sheet} ke {fk.to_sheet}",
        )
        for fk in profile.fk_candidates
    ]

    capabilities: list[str] = []
    if roles_present.intersection({WorksheetRole.INVENTORY, WorksheetRole.SERVICES, WorksheetRole.PRICING}):
        capabilities.extend(["get_product_information", "get_rental_price", "check_availability"])
    if WorksheetRole.CUSTOMERS in roles_present:
        capabilities.append("register_customer")
    if WorksheetRole.TRANSACTIONS in roles_present:
        capabilities.extend(["create_booking", "update_booking", "get_booking_status", "cancel_booking"])

    return LLMSemanticResult(
        worksheets=ws_suggestions,
        relationships=relationships,
        recommended_capabilities=capabilities,
    )


class SpreadsheetAnalyzer:
    """Orkestrator Hybrid Database Analyzer (Tahap 1 Profiler + Tahap 2 LLM Semantic Mapper)."""

    def __init__(
        self,
        llm_provider: BaseLLMProvider,
        *,
        review_threshold: float = 0.80,
    ) -> None:
        self.llm_provider = llm_provider
        self.review_threshold = review_threshold

    def _build_user_prompt(
        self,
        request: AnalyzeSpreadsheetRequest,
        profile: SpreadsheetProfile,
    ) -> str:
        """Menyusun prompt ringkas berisi profil deterministik (tanpa PII mentah)."""
        compact_payload = {
            "business_name": request.business_name,
            "business_type": request.business_type,
            "currency": request.currency,
            "language": request.language,
            "spreadsheet_name": request.spreadsheet_name,
            "worksheets": [
                {
                    "sheet_name": ws.sheet_name,
                    "total_rows": ws.total_rows,
                    "pk_candidate_column": ws.pk_candidate_column,
                    "columns": [
                        {
                            "original_name": col.original_name,
                            "inferred_type": col.inferred_type.value,
                            "nullable": col.nullable,
                            "uniqueness_ratio": col.uniqueness_ratio,
                            "is_pk_candidate": col.is_pk_candidate,
                            "is_formula_suspected": col.is_formula_suspected,
                            "sample_values_redacted": col.sample_values_redacted,
                        }
                        for col in ws.columns
                    ],
                }
                for ws in profile.worksheets
            ],
            "fk_candidates": [fk.model_dump() for fk in profile.fk_candidates],
        }
        return (
            "Analisis profil spreadsheet bisnis berikut dan kembalikan pemetaan JSON terstruktur:\n"
            + json.dumps(compact_payload, ensure_ascii=False, indent=2)
        )

    def _merge_profile_and_semantics(
        self,
        profile: SpreadsheetProfile,
        semantic: LLMSemanticResult,
        usage: TokenUsageSummary,
    ) -> SchemaAnalysisResponse:
        """Menggabungkan fakta deterministik dari profiler dengan saran semantik LLM.

        Memastikan tidak ada kolom yang hilang serta menegakkan aturan confidence & review.
        """
        ws_by_name = {ws.sheet_name: ws for ws in semantic.worksheets}
        fk_pairs = {(rel.from_sheet, rel.from_column) for rel in semantic.relationships}
        merged_worksheets: list[WorksheetMapping] = []
        all_warnings: list[str] = list(profile.warnings) + list(semantic.warnings)
        confidences: list[float] = []

        for ws_prof in profile.worksheets:
            ws_sug = ws_by_name.get(ws_prof.sheet_name)
            col_sugs_by_name = (
                {c.original_name: c for c in ws_sug.columns} if ws_sug else {}
            )

            merged_cols: list[ColumnMapping] = []
            for col_prof in ws_prof.columns:
                c_sug = col_sugs_by_name.get(col_prof.original_name)
                canonical = c_sug.canonical_field if c_sug else CanonicalField.UNMAPPED
                data_type = (
                    c_sug.data_type
                    if (c_sug and c_sug.data_type and c_sug.data_type != ColumnDataType.UNKNOWN)
                    else col_prof.inferred_type
                )
                confidence = c_sug.confidence if c_sug else 0.5
                is_pk = c_sug.is_primary_key if c_sug else col_prof.is_pk_candidate
                is_fk = (ws_prof.sheet_name, col_prof.original_name) in fk_pairs
                notes = c_sug.notes if c_sug else None

                if is_pk:
                    ui_role = "Primary Key"
                elif is_fk:
                    ui_role = "Foreign Key"
                elif not col_prof.nullable:
                    ui_role = "Field Wajib"
                else:
                    ui_role = "Field Opsional"

                needs_review = (
                    confidence < self.review_threshold
                    or col_prof.is_formula_suspected
                    or canonical == CanonicalField.UNMAPPED
                )
                confidences.append(confidence)

                merged_cols.append(
                    ColumnMapping(
                        original_name=col_prof.original_name,
                        column_index=col_prof.column_index,
                        canonical_field=canonical,
                        data_type=data_type,
                        nullable=col_prof.nullable,
                        is_primary_key=is_pk,
                        is_foreign_key=is_fk,
                        ui_role_label=ui_role,
                        is_formula_suspected=col_prof.is_formula_suspected,
                        sample_values_redacted=col_prof.sample_values_redacted,
                        confidence=round(confidence, 3),
                        needs_review=needs_review,
                        notes=notes,
                    )
                )

            ws_role = ws_sug.role if ws_sug else WorksheetRole.OTHER
            ws_conf = ws_sug.confidence if ws_sug else 0.5
            pk_col = (
                ws_sug.primary_key_column
                if (ws_sug and ws_sug.primary_key_column)
                else ws_prof.pk_candidate_column
            )
            ws_warnings = list(dict.fromkeys(ws_prof.warnings + (ws_sug.warnings if ws_sug else [])))
            ws_needs_review = (
                ws_conf < self.review_threshold
                or pk_col is None
                or any(col.needs_review for col in merged_cols)
            )
            key_columns = [
                col.original_name
                for col in merged_cols
                if col.is_primary_key or col.canonical_field != CanonicalField.UNMAPPED
            ][:4]
            confidences.append(ws_conf)

            merged_worksheets.append(
                WorksheetMapping(
                    sheet_name=ws_prof.sheet_name,
                    sheet_id=ws_prof.sheet_id,
                    header_row_index=ws_prof.header_row_index,
                    role=ws_role,
                    confidence=round(ws_conf, 3),
                    needs_review=ws_needs_review,
                    primary_key_column=pk_col,
                    key_columns=key_columns,
                    columns=merged_cols,
                    warnings=ws_warnings,
                )
            )

        relationships = [
            TableRelationship(
                from_sheet=rel.from_sheet,
                from_column=rel.from_column,
                to_sheet=rel.to_sheet,
                to_column=rel.to_column,
                relationship_type=rel.relationship_type,
                confidence=round(rel.confidence, 3),
                description=rel.description.strip()
                or f"Menghubungkan data {rel.from_sheet} ke {rel.to_sheet}",
            )
            for rel in semantic.relationships
        ]

        overall_conf = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
        unique_capabilities = list(dict.fromkeys(semantic.recommended_capabilities))
        unique_warnings = list(dict.fromkeys(all_warnings))

        return SchemaAnalysisResponse(
            structure_hash=profile.structure_hash,
            overall_confidence=overall_conf,
            worksheets=merged_worksheets,
            relationships=relationships,
            recommended_capabilities=unique_capabilities,
            warnings=unique_warnings,
            requires_owner_review=True,
            usage=usage,
        )

    async def analyze(self, request: AnalyzeSpreadsheetRequest) -> SchemaAnalysisResponse:
        """Menjalankan seluruh pipeline Hybrid Database Analyzer (Tahap 1 -> Tahap 2 -> Merge)."""
        profile = profile_spreadsheet(request)
        user_prompt = self._build_user_prompt(request, profile)

        # Jika memakai MockLLMProvider bawaan tanpa handler kustom, pakai heuristik deterministik
        if (
            isinstance(self.llm_provider, MockLLMProvider)
            and self.llm_provider._structured_handler is None
        ):
            semantic = build_heuristic_semantic_result(profile)
            usage = self.llm_provider._estimate_usage(
                ANALYZER_SYSTEM_PROMPT + user_prompt,
                semantic.model_dump_json(),
            )
        else:
            semantic, usage = await self.llm_provider.generate_structured(
                system_prompt=ANALYZER_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                response_model=LLMSemanticResult,
                temperature=0.1,
            )

        return self._merge_profile_and_semantics(profile, semantic, usage)
