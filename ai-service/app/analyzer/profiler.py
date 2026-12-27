"""Tahap 1 Database Analyzer: Deterministic Profiler (Python murni, 0 token LLM).

Bertanggung jawab untuk:
- Mendeteksi baris header asli (meski ada baris kop/kosong di atas tabel).
- Menghitung structure_hash SHA-256 untuk deteksi schema drift.
- Inferensi tipe data kolom (currency Rp, phone, email, date, time, integer, enum, dll.).
- Menyamarkan PII (nomor HP & email) sebelum contoh data dikirim ke LLM.
- Mendeteksi dugaan kolom formula agar tidak tertimpa saat operasi tulis.
- Mengidentifikasi kandidat Primary Key & Foreign Key antar-worksheet.
"""

import hashlib
import json
import re
from typing import Any

from pydantic import BaseModel, Field

from app.contracts.spreadsheet import (
    AnalyzeSpreadsheetRequest,
    ColumnDataType,
    RawWorksheetInput,
    WorksheetHeaderSnapshot,
)

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^(?:\+?62|0)[\s-]?8[0-9\s-]{7,13}$")
CURRENCY_RE = re.compile(
    r"^(?:rp\.?|idr|\$)\s*[\d.,]+(?:\s*(?:k|rb|ribu|jt|juta))?$|^[\d]+(?:[.,]\d{3})+$|^\d+\s*(?:k|rb)$",
    re.IGNORECASE,
)
ISO_DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2})?")
DATE_RE = re.compile(r"^(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})$")
TIME_RE = re.compile(r"^\d{1,2}:\d{2}(?::\d{2})?$")
INT_RE = re.compile(r"^-?\d+$")
DECIMAL_RE = re.compile(r"^-?\d+[.,]\d+$")

BOOL_VALUES = {"true", "false", "ya", "tidak", "yes", "no", "aktif", "nonaktif"}
PRICE_HEADER_HINTS = ("harga", "tarif", "biaya", "price", "rate", "total", "bayar", "ongkos", "dp")
PK_HEADER_HINTS = ("id", "kode", "code", "sku", "nomor", "no_")


class ColumnProfile(BaseModel):
    """Profil statistik & tipe data deterministik untuk 1 kolom."""

    original_name: str
    column_index: int
    inferred_type: ColumnDataType
    nullable: bool
    non_empty_count: int
    unique_count: int
    uniqueness_ratio: float
    is_pk_candidate: bool = False
    is_formula_suspected: bool = False
    sample_values_redacted: list[str] = Field(default_factory=list)


class WorksheetProfile(BaseModel):
    """Profil deterministik 1 worksheet."""

    sheet_name: str
    sheet_id: str | int | None = None
    header_row_index: int = 0
    total_rows: int = 0
    headers: list[str] = Field(default_factory=list)
    pk_candidate_column: str | None = None
    columns: list[ColumnProfile] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ForeignKeyCandidate(BaseModel):
    """Kandidat relasi antar-worksheet hasil analisis overlap nilai & nama kolom."""

    from_sheet: str
    from_column: str
    to_sheet: str
    to_column: str
    overlap_ratio: float
    reason: str


class SpreadsheetProfile(BaseModel):
    """Hasil lengkap profiling deterministik untuk seluruh spreadsheet."""

    structure_hash: str
    worksheets: list[WorksheetProfile]
    fk_candidates: list[ForeignKeyCandidate] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


def normalize_header(header: Any) -> str:
    """Membersihkan spasi berlebih pada nama kolom."""
    return re.sub(r"\s+", " ", str(header or "").strip())


def compute_structure_hash(snapshots: list[WorksheetHeaderSnapshot]) -> str:
    """Menghasilkan hash SHA-256 deterministik dari seluruh nama sheet & urutan header."""
    canonical = sorted(
        (
            snap.sheet_name.strip(),
            [normalize_header(h).lower() for h in snap.headers if normalize_header(h)],
        )
        for snap in snapshots
    )
    encoded = json.dumps(canonical, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def detect_headers_and_rows(ws: RawWorksheetInput) -> tuple[int, list[str], list[list[Any]]]:
    """Menentukan baris header dan baris data, termasuk menangani sheet berantakan.

    Jika `ws.headers` sudah dikirim, langsung dipakai.
    Jika kosong, kita memindai hingga 5 baris pertama `sample_rows` untuk menemukan
    baris yang paling menyerupai header tabel (bukan judul tunggal atau baris kosong).
    """
    cleaned_headers = [normalize_header(h) for h in ws.headers]
    if any(cleaned_headers):
        return 0, cleaned_headers, ws.sample_rows

    if not ws.sample_rows:
        return 0, [], []

    scan_limit = min(5, len(ws.sample_rows))
    best_idx = 0
    best_score = -1.0

    for idx in range(scan_limit):
        row = ws.sample_rows[idx]
        non_empty = [normalize_header(cell) for cell in row if normalize_header(cell)]
        if len(non_empty) < 2:
            continue

        # Header biasanya berupa teks pendek, unik, dan bukan angka/tanggal murni
        text_like = sum(
            1
            for val in non_empty
            if not INT_RE.match(val)
            and not DECIMAL_RE.match(val)
            and not DATE_RE.match(val)
            and not val.startswith("=")
        )
        unique_ratio = len(set(v.lower() for v in non_empty)) / len(non_empty)
        score = len(non_empty) * 2.0 + text_like + unique_ratio * 2.0
        if score > best_score:
            best_score = score
            best_idx = idx

    detected_headers = [normalize_header(c) for c in ws.sample_rows[best_idx]]
    data_rows = ws.sample_rows[best_idx + 1 :]
    return best_idx, detected_headers, data_rows


def redact_sample_value(value: str, data_type: ColumnDataType, header_name: str = "") -> str:
    """Menyamarkan informasi pribadi (PII) sebelum contoh nilai dikirim ke LLM."""
    val = value.strip()
    if data_type == ColumnDataType.PHONE:
        digits = re.sub(r"\D", "", val)
        if len(digits) >= 8:
            return f"{digits[:4]}****{digits[-4:]}"
        return "****"
    if data_type == ColumnDataType.EMAIL and "@" in val:
        local, domain = val.split("@", 1)
        prefix = local[0] if local else "*"
        return f"{prefix}***@{domain}"
    if re.search(r"pelanggan|customer|pemesan|penyewa|alamat|address|catatan|notes", header_name, re.IGNORECASE):
        return "[disamarkan]"
    return val[:60]


def infer_column_type(header_name: str, non_empty_values: list[str]) -> ColumnDataType:
    """Menginferensi tipe data kolom berdasarkan pola nilai sampel & petunjuk nama kolom."""
    if not non_empty_values:
        return ColumnDataType.UNKNOWN

    # Abaikan nilai formula mentah saat mengecek tipe data
    sample = [v.strip() for v in non_empty_values if not v.strip().startswith("=")]
    if not sample:
        return ColumnDataType.UNKNOWN

    total = len(sample)
    header_lower = header_name.lower()

    def ratio(predicate: Any) -> float:
        return sum(1 for v in sample if predicate(v)) / total

    if ratio(lambda v: bool(EMAIL_RE.match(v))) >= 0.7:
        return ColumnDataType.EMAIL
    if ratio(lambda v: bool(PHONE_RE.match(v))) >= 0.7:
        return ColumnDataType.PHONE
    if ratio(lambda v: bool(ISO_DATETIME_RE.match(v))) >= 0.7:
        return ColumnDataType.DATETIME
    if ratio(lambda v: bool(DATE_RE.match(v))) >= 0.7:
        return ColumnDataType.DATE
    if ratio(lambda v: bool(TIME_RE.match(v))) >= 0.7:
        return ColumnDataType.TIME
    if ratio(lambda v: v.lower() in BOOL_VALUES) >= 0.8:
        return ColumnDataType.BOOLEAN

    # Cek currency eksplisit atau angka pada kolom harga/tarif
    is_price_header = any(hint in header_lower for hint in PRICE_HEADER_HINTS)
    if ratio(lambda v: bool(CURRENCY_RE.match(v))) >= 0.7:
        return ColumnDataType.CURRENCY
    if ratio(lambda v: bool(INT_RE.match(v))) >= 0.8:
        return ColumnDataType.CURRENCY if is_price_header else ColumnDataType.INTEGER
    if ratio(lambda v: bool(DECIMAL_RE.match(v)) or bool(INT_RE.match(v))) >= 0.8:
        return ColumnDataType.CURRENCY if is_price_header else ColumnDataType.DECIMAL

    # Cek enum (nilai kategori terbatas yang berulang)
    unique_lower = {v.lower() for v in sample}
    if len(sample) >= 3 and len(unique_lower) <= min(6, max(2, len(sample) // 2)):
        return ColumnDataType.ENUM
    if any(k in header_lower for k in ("status", "kondisi", "kategori", "tipe", "jenis")):
        if len(unique_lower) <= 8:
            return ColumnDataType.ENUM

    return ColumnDataType.STRING


def _score_pk_candidate(col: ColumnProfile) -> float:
    """Menilai seberapa kuat sebuah kolom cocok sebagai Primary Key."""
    if col.non_empty_count == 0 or col.nullable or col.uniqueness_ratio < 1.0:
        return 0.0
    if col.inferred_type in {
        ColumnDataType.CURRENCY,
        ColumnDataType.BOOLEAN,
        ColumnDataType.DATE,
        ColumnDataType.TIME,
        ColumnDataType.DATETIME,
        ColumnDataType.ENUM,
        ColumnDataType.UNKNOWN,
    }:
        return 0.0

    name_lower = col.original_name.lower()
    score = 0.4
    if any(hint in name_lower for hint in PK_HEADER_HINTS):
        score += 0.5
    if col.column_index == 0:
        score += 0.1
    return score


def _detect_fk_candidates(
    worksheets: list[WorksheetProfile],
    raw_value_sets: dict[tuple[str, str], set[str]],
) -> list[ForeignKeyCandidate]:
    """Mendeteksi kandidat Foreign Key lewat irisan nilai dan kemiripan nama terhadap PK tabel lain."""
    candidates: list[ForeignKeyCandidate] = []
    pk_tables = [
        (ws.sheet_name, ws.pk_candidate_column)
        for ws in worksheets
        if ws.pk_candidate_column is not None
    ]

    for ws in worksheets:
        for col in ws.columns:
            # Jangan pasangkan PK dari tabel yang sama dengan dirinya sendiri
            if col.original_name == ws.pk_candidate_column:
                continue

            col_values = raw_value_sets.get((ws.sheet_name, col.original_name), set())
            if not col_values:
                continue

            for target_sheet, target_pk in pk_tables:
                if target_sheet == ws.sheet_name:
                    continue
                target_values = raw_value_sets.get((target_sheet, target_pk), set())
                if not target_values:
                    continue

                overlap = col_values.intersection(target_values)
                overlap_ratio = len(overlap) / len(col_values)

                col_name_norm = col.original_name.lower()
                pk_name_norm = target_pk.lower()
                sheet_stem = re.sub(r"^(data_|tb_|tbl_|daftar_)", "", target_sheet.lower())
                name_match = (
                    col_name_norm == pk_name_norm
                    or (sheet_stem and sheet_stem in col_name_norm and "id" in col_name_norm)
                )

                if overlap_ratio >= 0.5 or (name_match and overlap_ratio >= 0.25):
                    reason = (
                        f"{int(overlap_ratio * 100)}% nilai cocok dengan "
                        f"{target_sheet}.{target_pk}"
                    )
                    if name_match:
                        reason += " dan nama kolom selaras"
                    candidates.append(
                        ForeignKeyCandidate(
                            from_sheet=ws.sheet_name,
                            from_column=col.original_name,
                            to_sheet=target_sheet,
                            to_column=target_pk,
                            overlap_ratio=round(overlap_ratio, 3),
                            reason=reason,
                        )
                    )

    return candidates


def profile_spreadsheet(request: AnalyzeSpreadsheetRequest) -> SpreadsheetProfile:
    """Menjalankan profiling deterministik penuh atas seluruh worksheet pada request."""
    worksheet_profiles: list[WorksheetProfile] = []
    snapshots: list[WorksheetHeaderSnapshot] = []
    raw_value_sets: dict[tuple[str, str], set[str]] = {}

    for ws in request.worksheets:
        header_row_idx, headers, data_rows = detect_headers_and_rows(ws)
        ws_warnings: list[str] = []

        if header_row_idx > 0:
            ws_warnings.append(
                f"Header tabel terdeteksi pada baris ke-{header_row_idx + 1} "
                "(ada baris judul/kosong di atas tabel)."
            )

        if not headers:
            ws_warnings.append("Worksheet kosong atau tidak memiliki baris header yang jelas.")

        snapshots.append(WorksheetHeaderSnapshot(sheet_name=ws.sheet_name, headers=headers))

        col_profiles: list[ColumnProfile] = []
        for idx, header in enumerate(headers):
            if not header:
                continue

            raw_cells: list[str] = []
            formula_found = False
            for row in data_rows:
                val = row[idx] if idx < len(row) else None
                text = "" if val is None else str(val).strip()
                if text.startswith("="):
                    formula_found = True
                raw_cells.append(text)

            non_empty = [c for c in raw_cells if c != ""]
            nullable = len(non_empty) < len(data_rows) if data_rows else True
            unique_vals = list(dict.fromkeys(non_empty))
            uniqueness_ratio = (len(unique_vals) / len(non_empty)) if non_empty else 0.0

            inferred_type = infer_column_type(header, non_empty)

            if formula_found:
                ws_warnings.append(
                    f"Kolom '{header}' terdeteksi mengandung formula spreadsheet; "
                    "jangan ditimpa langsung saat operasi tulis."
                )

            redacted_samples = [
                redact_sample_value(v, inferred_type, ws.sheet_name + "." + header)
                for v in unique_vals[:4]
                if not v.startswith("=")
            ]

            raw_value_sets[(ws.sheet_name, header)] = {v for v in non_empty if not v.startswith("=")}

            col_profiles.append(
                ColumnProfile(
                    original_name=header,
                    column_index=idx,
                    inferred_type=inferred_type,
                    nullable=nullable,
                    non_empty_count=len(non_empty),
                    unique_count=len(unique_vals),
                    uniqueness_ratio=round(uniqueness_ratio, 3),
                    is_formula_suspected=formula_found,
                    sample_values_redacted=redacted_samples,
                )
            )

        # Pilih kandidat Primary Key terbaik untuk worksheet ini
        best_pk: str | None = None
        best_pk_score = 0.0
        for col in col_profiles:
            score = _score_pk_candidate(col)
            if score > best_pk_score:
                best_pk_score = score
                best_pk = col.original_name

        if best_pk is not None and best_pk_score >= 0.5:
            for col in col_profiles:
                if col.original_name == best_pk:
                    col.is_pk_candidate = True
        else:
            best_pk = None
            if headers:
                ws_warnings.append(
                    f"Worksheet '{ws.sheet_name}' belum memiliki kolom ID unik (Primary Key) yang jelas."
                )

        worksheet_profiles.append(
            WorksheetProfile(
                sheet_name=ws.sheet_name,
                sheet_id=ws.sheet_id,
                header_row_index=header_row_idx,
                total_rows=ws.total_rows or len(data_rows),
                headers=[c.original_name for c in col_profiles],
                pk_candidate_column=best_pk,
                columns=col_profiles,
                warnings=ws_warnings,
            )
        )

    fk_candidates = _detect_fk_candidates(worksheet_profiles, raw_value_sets)
    structure_hash = compute_structure_hash(snapshots)

    return SpreadsheetProfile(
        structure_hash=structure_hash,
        worksheets=worksheet_profiles,
        fk_candidates=fk_candidates,
        warnings=[],
    )
