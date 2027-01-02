"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowsClockwise,
  CheckCircle,
  CircleNotch,
  FileXls,
  GitBranch,
  WarningCircle,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

type Column = {
  id: string;
  name: string;
  index: number;
  field: string;
  type: string;
  confidence: number;
  needsReview: boolean;
  formula: boolean;
  primaryKey: boolean;
  foreignKey: boolean;
  allowWrite: boolean;
};

type Worksheet = {
  id: string;
  gid: number;
  title: string;
  role: string;
  confidence: number;
  needsReview: boolean;
  warnings: string[];
  columns: Column[];
};

type State = {
  file: { id: string; title: string };
  version: null | {
    id: string;
    versionNo: number;
    status: string;
    provider: string;
    model: string | null;
    warnings: string[];
    worksheets: Worksheet[];
    relationships: { from: string; to: string; description: string }[];
  };
};

const roleOptions = [
  { value: "inventory", label: "Daftar Unit / Barang" },
  { value: "services", label: "Daftar Layanan" },
  { value: "customers", label: "Data Pelanggan" },
  { value: "transactions", label: "Transaksi / Booking" },
  { value: "pricing", label: "Daftar Harga" },
  { value: "schedule", label: "Jadwal" },
  { value: "faq", label: "Info & FAQ" },
  { value: "other", label: "Lainnya" },
];

const fieldOptions = [
  { value: "item_id", label: "Kode Unit / Barang" },
  { value: "item_name", label: "Nama Unit / Barang" },
  { value: "category", label: "Kategori" },
  { value: "unit_price", label: "Harga / Tarif" },
  { value: "pricing_unit", label: "Satuan Tarif" },
  { value: "stock_qty", label: "Jumlah Stok" },
  { value: "status", label: "Status" },
  { value: "customer_id", label: "Kode Pelanggan" },
  { value: "customer_name", label: "Nama Pelanggan" },
  { value: "customer_phone", label: "Nomor HP" },
  { value: "transaction_id", label: "Kode Booking" },
  { value: "start_datetime", label: "Waktu Mulai" },
  { value: "end_datetime", label: "Waktu Selesai" },
  { value: "duration", label: "Durasi" },
  { value: "quantity", label: "Jumlah" },
  { value: "total_price", label: "Total Biaya" },
  { value: "notes", label: "Catatan" },
  { value: "created_at", label: "Tanggal Dibuat" },
  { value: "unmapped", label: "Tidak Dipetakan" },
];

const typeOptions = [
  { value: "string", label: "Teks" },
  { value: "integer", label: "Angka Bulat" },
  { value: "decimal", label: "Angka Desimal" },
  { value: "currency", label: "Harga (Rupiah)" },
  { value: "date", label: "Tanggal" },
  { value: "time", label: "Jam" },
  { value: "datetime", label: "Tanggal & Jam" },
  { value: "boolean", label: "Ya / Tidak" },
  { value: "phone", label: "Nomor HP" },
  { value: "email", label: "Email" },
  { value: "enum", label: "Pilihan / Status" },
  { value: "unknown", label: "Belum Diketahui" },
];

const messages: Record<string, string> = {
  ai_config: "Kunci internal AI Service belum tersedia di Next.js.",
  ai_auth:
    "Kunci internal Next.js dan ai-service berbeda. Jalankan keduanya melalui npm run dev atau samakan INTERNAL_SERVICE_KEY.",
  ai_unavailable: "ai-service tidak merespons. Periksa proses pada port 8001.",
  ai_failed:
    "Analisis Gemini gagal. Periksa log ai-service, API key, model, dan kuota.",
  ai_invalid:
    "Hasil analyzer tidak sesuai dengan struktur Sheet. Coba analisis ulang.",
  schema_changed:
    "Struktur Google Sheet berubah. Analisis ulang sebelum menyetujui.",
  no_draft: "Draft tidak tersedia atau sudah disetujui.",
  access: "Sheet tidak dapat dibaca. Periksa izin Google.",
  reconnect: "Izin Google berakhir. Hubungkan kembali akun.",
  file_missing:
    "Spreadsheet aktif tidak ditemukan untuk akun ini. Pilih ulang file di Integrasi Google Sheets.",
  empty:
    "Spreadsheet yang dipilih belum berisi data. Isi header dan beberapa baris data terlebih dahulu.",
  no_header:
    "Ada tab berisi data tanpa header yang jelas pada lima baris pertama. Beri nama sedikitnya dua kolom di tab tersebut.",
  too_many_tabs:
    "Spreadsheet memiliki lebih dari 50 tab. Kurangi tab sebelum analisis.",
  invalid: "Spreadsheet belum dipilih atau datanya belum valid.",
  network: "Layanan tidak merespons. Coba lagi.",
  failed: "Permintaan gagal. Periksa terminal server.",
};

export function SchemaAnalysis({
  file,
}: {
  file: { id: string; title: string };
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const [approveModalOpen, setApproveModalOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/schema", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (live) setState(data);
      })
      .catch((e) => {
        if (live) setError(messages[e.message] ?? messages.failed);
      });
    return () => {
      live = false;
    };
  }, [file.id]);

  useEffect(() => {
    if (!approveModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setApproveModalOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [approveModalOpen]);

  async function send(method: "POST" | "PATCH", body: object) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/schema", {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setState(data);
      if (method === "POST") {
        router.refresh();
        const action = (body as { action?: string }).action;
        toast.success(action === "approve" ? "Struktur data disetujui." : "Analisis struktur spreadsheet selesai.");
      }
    } catch (e) {
      setError(
        messages[e instanceof Error ? e.message : ""] ?? messages.failed
      );
    } finally {
      setBusy(false);
    }
  }

  const version = state?.version;
  const tab =
    version?.worksheets.find((w) => w.id === active) ?? version?.worksheets[0];
  const reviewTabsCount =
    version?.worksheets.filter((w) => w.needsReview).length ?? 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 pb-24">
      {/* Header Langkah */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0066D6]">
            Langkah 2 dari 4
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
              {file.title}
            </h2>
            {version && (
              <Badge
                variant={version.status === "approved" ? "success" : "warning"}
              >
                {version.status === "approved"
                  ? "Skema Disetujui"
                  : "Menunggu Review"}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#6E6E73]">
            Tinjau hasil pemetaan kolom dan relasi antar-tab sebelum AI Agent menggunakan struktur data ini.
          </p>
        </div>

        <Link
          href="/integrations/sheets"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
        >
          <FileXls
            size={17}
            weight="regular"
            aria-hidden="true"
            className="text-[#1B7A32]"
          />
          <span>Kelola Google Sheets</span>
        </Link>
      </div>

      {/* Alert Error */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[12px] border border-[#F5C6C6] bg-[#FCECEC] px-4 py-3 text-sm font-medium text-[#C81E1E]"
        >
          <XCircle
            size={18}
            weight="fill"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {!state && !error && (
        <Card>
          <div
            role="status"
            className="flex items-center gap-3 py-4 text-sm text-[#6E6E73]"
          >
            <CircleNotch
              size={20}
              weight="bold"
              aria-hidden="true"
              className="animate-spin text-[#007AFF]"
            />
            <span>Memuat hasil analisis struktur spreadsheet...</span>
          </div>
        </Card>
      )}

      {/* Kartu Kontrol Analisis AI */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#1D1D1F]">
              Analisis Struktur dengan AI
            </h3>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Sampel hingga 50 baris per tab dikirim ke AI Service untuk pemetaan otomatis. Analisis tidak mengubah isi Google Sheet Anda.
            </p>
            {version && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-[8px] border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs font-medium text-[#1D1D1F]">
                  Versi {version.versionNo}
                </span>
                <span className="rounded-[8px] border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs text-[#6E6E73]">
                  {version.model ?? version.provider}
                </span>
              </div>
            )}
          </div>

          <div className="shrink-0">
            <Button
              variant={version ? "secondary" : "primary"}
              disabled={busy}
              loading={busy}
              leftIcon={<ArrowsClockwise size={16} weight="bold" />}
              onClick={() => void send("POST", { action: "analyze" })}
            >
              {version ? "Analisis Ulang Sheet" : "Analisis Struktur Sheet"}
            </Button>
          </div>
        </div>
      </Card>

      {version && (
        <>
          {/* Peringatan Global */}
          {version.warnings?.length > 0 && (
            <div className="rounded-[14px] border border-[#F7D7B5] bg-[#FEF3E6] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#B25000]">
                <WarningCircle size={18} weight="fill" aria-hidden="true" />
                <span>Catatan Analisis</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-6 text-xs leading-relaxed text-[#7A3800]">
                {version.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Split 2 Kolom: Kiri (Daftar Tab + Relasi), Kanan (Pemetaan Kolom) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[270px_1fr] lg:items-start">
            {/* Kolom Kiri */}
            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader>
                  <CardTitle>Daftar Tab</CardTitle>
                  <CardDescription>
                    Pilih tab untuk memeriksa makna dan tipe kolomnya.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col gap-2">
                    {version.worksheets.map((w) => {
                      const isSelected = w.id === tab?.id;
                      return (
                        <button
                          type="button"
                          key={w.id}
                          onClick={() => setActive(w.id)}
                          aria-pressed={isSelected}
                          className={cn(
                            "flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left transition-colors",
                            isSelected
                              ? "border-[#007AFF] bg-[#E8F2FF]"
                              : "border-[#E5E5EA] bg-[#FFFFFF] hover:bg-[#F5F5F7]"
                          )}
                        >
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "truncate font-mono text-xs font-semibold",
                                isSelected ? "text-[#0066D6]" : "text-[#1D1D1F]"
                              )}
                            >
                              {w.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                              {w.columns.length} kolom
                            </p>
                          </div>

                          {w.needsReview ? (
                            <Badge variant="warning" className="shrink-0">
                              Review
                            </Badge>
                          ) : (
                            <Badge variant="success" className="shrink-0">
                              OK
                            </Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {version.relationships.length > 0 && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <GitBranch
                        size={18}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[#007AFF]"
                      />
                      <CardTitle>Relasi Antar-Tab</CardTitle>
                    </div>
                    <CardDescription>
                      Kunci penghubung yang terdeteksi antar worksheet.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex flex-col gap-2.5">
                      {version.relationships.map((r, i) => (
                        <li
                          key={i}
                          className="rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] p-3"
                        >
                          <p className="break-all font-mono text-xs font-semibold text-[#1D1D1F]">
                            {r.from}{" "}
                            <span className="text-[#0066D6]">-&gt;</span>{" "}
                            {r.to}
                          </p>
                          {r.description && (
                            <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                              {r.description}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Kolom Kanan: Tabel Pemetaan Kolom */}
            {tab && (
              <Card>
                <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>
                      Pemetaan Kolom:{" "}
                      <span className="font-mono text-[#0066D6]">
                        {tab.title}
                      </span>
                    </CardTitle>
                    <CardDescription>
                      {version.status === "review"
                        ? "Sesuaikan makna atau tipe data kolom jika diperlukan sebelum menyetujui."
                        : "Skema sudah disetujui. Klik Analisis Ulang Sheet jika ingin memperbarui pemetaan."}
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <label
                      htmlFor="schema-tab-role"
                      className="text-xs font-semibold text-[#6E6E73] whitespace-nowrap"
                    >
                      Peran tab
                    </label>
                    <div className="w-52">
                      <Dropdown
                        id="schema-tab-role"
                        aria-label="Peran tab"
                        value={tab.role}
                        disabled={busy || version.status !== "review"}
                        compact
                        options={roleOptions}
                        onValueChange={(val) =>
                          void send("PATCH", {
                            kind: "role",
                            id: tab.id,
                            value: val,
                          })
                        }
                      />
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  {tab.warnings?.length > 0 && (
                    <div className="mb-4 rounded-[10px] border border-[#F7D7B5] bg-[#FEF3E6] px-3.5 py-2.5">
                      <ul className="list-disc space-y-1 pl-4 text-xs text-[#B25000]">
                        {tab.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="overflow-x-auto -mx-5 px-5">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E5EA] text-xs font-semibold text-[#6E6E73]">
                          <th className="pb-2.5 pr-3">Kolom</th>
                          <th className="pb-2.5 pr-3">Makna</th>
                          <th className="pb-2.5 pr-3">Tipe Data</th>
                          <th className="pb-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5EA]">
                        {tab.columns.map((c) => (
                          <tr key={c.id}>
                            <td className="py-3 pr-3">
                              <span className="font-mono text-xs font-semibold text-[#1D1D1F]">
                                {c.name}
                              </span>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {c.primaryKey && (
                                  <span className="rounded-[6px] bg-[#E8F2FF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0066D6]">
                                    PK
                                  </span>
                                )}
                                {c.foreignKey && (
                                  <span className="rounded-[6px] bg-[#FEF3E6] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#B25000]">
                                    FK
                                  </span>
                                )}
                                {c.formula && (
                                  <span className="rounded-[6px] bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6E6E73]">
                                    Formula
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <Dropdown
                                aria-label={"Makna " + c.name}
                                value={c.field}
                                disabled={busy || version.status !== "review"}
                                compact
                                options={fieldOptions}
                                onValueChange={(val) =>
                                  void send("PATCH", {
                                    kind: "field",
                                    id: c.id,
                                    value: val,
                                  })
                                }
                              />
                            </td>
                            <td className="py-3 pr-3">
                              <Dropdown
                                aria-label={"Tipe " + c.name}
                                value={c.type}
                                disabled={busy || version.status !== "review"}
                                compact
                                options={typeOptions}
                                onValueChange={(val) =>
                                  void send("PATCH", {
                                    kind: "type",
                                    id: c.id,
                                    value: val,
                                  })
                                }
                              />
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex flex-col items-end gap-1">
                                {c.needsReview ? (
                                  <Badge variant="warning">Perlu Review</Badge>
                                ) : (
                                  <Badge variant="success">OK</Badge>
                                )}
                                <span className="text-[11px] text-[#6E6E73]">
                                  {Math.round(c.confidence * 100)}% yakin
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Bilah Aksi Bawah Sticky */}
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#E5E5EA] bg-[#FFFFFF]/95 px-4 py-3.5 sm:left-[272px] sm:px-6">
            <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-sm">
                {version.status === "approved" ? (
                  <>
                    <CheckCircle
                      size={18}
                      weight="fill"
                      aria-hidden="true"
                      className="shrink-0 text-[#1B7A32]"
                    />
                    <span className="font-medium text-[#1D1D1F]">
                      Skema versi {version.versionNo} telah disetujui dan siap digunakan AI Agent.
                    </span>
                  </>
                ) : (
                  <>
                    <WarningCircle
                      size={18}
                      weight="fill"
                      aria-hidden="true"
                      className="shrink-0 text-[#B25000]"
                    />
                    <span className="font-medium text-[#1D1D1F]">
                      {reviewTabsCount > 0
                        ? `${reviewTabsCount} tab ditandai perlu review. Periksa pemetaan sebelum menyetujui.`
                        : "Periksa semua pemetaan sebelum menyetujui. Persetujuan menyimpan skema tanpa menulis booking."}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {version.status === "review" ? (
                  <Button
                    variant="primary"
                    disabled={busy}
                    loading={busy}
                    onClick={() => setApproveModalOpen(true)}
                  >
                    Setujui Struktur Data
                  </Button>
                ) : (
                  <Link
                    href="/agents/default"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0052AD]"
                  >
                    Lanjut ke AI Agent
                  </Link>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal Konfirmasi Persetujuan Skema */}
      <AnimatePresence>
      {approveModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1D1F]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-approve-schema-title"
          onClick={() => setApproveModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: reduced ? 1 : 0.97, y: reduced ? 0 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduced ? 1 : 0.97, y: reduced ? 0 : 4 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 shadow-[0_16px_40px_rgba(29,29,31,0.14)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="modal-approve-schema-title"
                className="text-lg font-bold text-[#1D1D1F]"
              >
                Setujui Struktur Data?
              </h3>
              <button
                type="button"
                onClick={() => setApproveModalOpen(false)}
                aria-label="Tutup modal konfirmasi"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
              Pemetaan kolom dan relasi untuk{" "}
              <span className="font-semibold text-[#1D1D1F]">{file.title}</span>{" "}
              akan disimpan sebagai skema aktif untuk AI Agent. Tindakan ini tidak mengubah atau menulis data ke Google Sheet asli Anda.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setApproveModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={busy}
                onClick={() => {
                  setApproveModalOpen(false);
                  void send("POST", { action: "approve" });
                }}
              >
                Ya, Setujui Struktur
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}