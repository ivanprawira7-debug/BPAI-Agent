"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChatCircleDots,
  CheckCircle,
  CircleNotch,
  SlidersHorizontal,
  Table,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/cn";

type Config = {
  name: string;
  tone: string;
  greeting: string;
  instructions: string;
  capabilities: string[];
  tools: { name: string; description: string }[];
};

type Setup = {
  schemaVersion: number;
  supported: string[];
  configured: boolean;
  config: Config | null;
};

const capabilityMeta: Record<string, { label: string; description: string }> = {
  get_product_information: {
    label: "Informasi barang atau layanan",
    description: "Menjawab detail spesifikasi, paket, dan deskripsi dari tab katalog.",
  },
  get_rental_price: {
    label: "Harga resmi",
    description: "Menyebutkan tarif resmi langsung dari kolom harga di spreadsheet.",
  },
  check_availability: {
    label: "Ketersediaan",
    description: "Memeriksa status unit atau slot jadwal yang masih kosong.",
  },
  check_inventory: {
    label: "Jumlah stok",
    description: "Membaca sisa stok atau kuota unit yang tersedia saat ini.",
  },
};

const toneExamples = [
  {
    value: "friendly",
    label: "Ramah",
    reply:
      "Halo! Tentu, saya bantu cek pilihan yang tersedia untuk Anda. Ada kebutuhan atau waktu tertentu?",
  },
  {
    value: "professional",
    label: "Formal",
    reply:
      "Selamat datang. Saya akan membantu memeriksa ketersediaan. Mohon informasikan kebutuhan dan waktu yang diinginkan.",
  },
  {
    value: "casual",
    label: "Santai",
    reply:
      "Hai! Yuk, saya bantu cek yang tersedia. Anda lagi cari apa dan untuk kapan?",
  },
  {
    value: "concise",
    label: "Singkat",
    reply:
      "Siap. Sebutkan kebutuhan dan waktu yang diinginkan, saya cek ketersediaannya.",
  },
] as const;

const errors: Record<string, string> = {
  schema_required: "Setujui struktur Google Sheet terlebih dahulu.",
  file_missing: "Pilih spreadsheet operasional terlebih dahulu.",
  agent_invalid:
    "Periksa nama, aturan, dan pilih minimal satu kemampuan baca.",
  agent_required: "Simpan konfigurasi agen terlebih dahulu.",
  ai_config: "Kunci internal AI Service belum tersedia.",
  ai_auth:
    "Kunci internal Next.js dan ai-service berbeda. Jalankan keduanya dengan npm run dev.",
  ai_unavailable: "ai-service tidak merespons. Periksa terminal pada port 8001.",
  compile_failed:
    "Kompilasi agen ditolak ai-service. Periksa terminal Python.",
  compile_invalid:
    "Hasil kompilasi tidak sesuai dengan kemampuan baca yang dipilih.",
  reconnect:
    "Izin Google berakhir. Hubungkan ulang di Integrasi Google Sheets.",
  access: "Google Sheet tidak dapat dibaca dengan izin saat ini.",
  failed: "Permintaan gagal. Periksa terminal server.",
};

export function RealAgentSetup() {
  const router = useRouter();
  const { sheetsSource } = useWorkspace();
  const draftKey = `bpai-agent-draft:${sheetsSource.file?.id ?? ""}`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [name, setName] = useState("");
  const [tone, setTone] = useState("friendly");
  const [greeting, setGreeting] = useState("Halo! Ada yang bisa saya bantu?");
  const [instructions, setInstructions] = useState("");
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [busy, setBusy] = useState<"save" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/agent", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (response.status === 409 && data.error === "schema_required") {
          return {
            schemaVersion: 0,
            supported: [],
            configured: false,
            config: null,
          } as Setup;
        }
        if (!response.ok) throw new Error(data.error);
        return data as Setup;
      })
      .then((data) => {
        if (!live) return;
        setSetup(data);
        let draft: Partial<Config> | null = null;
        try {
          draft = JSON.parse(
            localStorage.getItem(draftKey) || "null"
          ) as Partial<Config> | null;
        } catch {
          /* Draf rusak diabaikan. */
        }
        setName(data.config?.name ?? draft?.name ?? "");
        setTone(data.config?.tone ?? draft?.tone ?? "friendly");
        setGreeting(
          data.config?.greeting ??
            draft?.greeting ??
            "Halo! Ada yang bisa saya bantu?"
        );
        setInstructions(data.config?.instructions ?? draft?.instructions ?? "");
        setCapabilities(
          data.config?.capabilities ??
            draft?.capabilities?.filter((c) => data.supported.includes(c)) ??
            data.supported
        );
      })
      .catch((e) => {
        if (live) setError(errors[e.message] ?? errors.failed);
      });
    return () => {
      live = false;
    };
  }, [draftKey]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setError("");
    setSaved(false);
    try {
      if (setup?.schemaVersion === 0) {
        localStorage.setItem(
          draftKey,
          JSON.stringify({ name, tone, greeting, instructions, capabilities })
        );
        setSaved(true);
      toast.success("Konfigurasi AI Agent berhasil disimpan.");
        toast.success("Draf konfigurasi agen tersimpan di browser.");
        return;
      }
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          tone,
          greeting,
          instructions,
          capabilities,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setSetup(data);
      setSaved(true);
      toast.success("Konfigurasi AI Agent berhasil disimpan.");
      localStorage.removeItem(draftKey);
      router.refresh();
    } catch (e) {
      setError(errors[e instanceof Error ? e.message : ""] ?? errors.failed);
    } finally {
      setBusy(null);
    }
  }

  function toggleCapability(capability: string) {
    setCapabilities((previous) =>
      previous.includes(capability)
        ? previous.filter((item) => item !== capability)
        : [...previous, capability]
    );
  }

  return (
    <DashboardShell title="AI Agent">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        {/* Header Langkah */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0066D6]">
              Langkah 3 dari 4
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                Konfigurasi AI Agent
              </h2>
              {setup && (
                <Badge
                  variant={
                    setup.configured
                      ? "success"
                      : setup.schemaVersion > 0
                      ? "info"
                      : "warning"
                  }
                >
                  {setup.configured
                    ? "Terkonfigurasi"
                    : setup.schemaVersion > 0
                    ? "Siap Dikonfigurasi"
                    : "Menunggu Skema"}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Atur identitas, gaya bahasa, aturan operasional, dan kemampuan baca berdasarkan skema yang disetujui.
            </p>
          </div>

          <Link
            href="/schema/default"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
          >
            <Table
              size={17}
              weight="regular"
              aria-hidden="true"
              className="text-[#007AFF]"
            />
            <span>Periksa Struktur Data</span>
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

        {/* Toast Sukses */}
        {saved && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-[12px] border border-[#CBEAD2] bg-[#EBF7EE] px-4 py-3 text-sm font-medium text-[#1B7A32]"
          >
            <CheckCircle
              size={18}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>
              {setup?.schemaVersion
                ? "Konfigurasi agen tersimpan di MySQL. Langkah 3 selesai."
                : "Draf tersimpan di browser ini. Setujui struktur Sheet untuk mengaktifkan agen."}
            </span>
          </div>
        )}

        {/* Loading State */}
        {!setup && !error && (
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
              <span>Memuat skema yang disetujui dan konfigurasi AI Agent...</span>
            </div>
          </Card>
        )}

        {setup && (
          <>
            {/* Kartu Status Skema */}
            <Card variant="muted" className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {setup.schemaVersion > 0 ? (
                    <CheckCircle
                      size={20}
                      weight="fill"
                      aria-hidden="true"
                      className="shrink-0 text-[#1B7A32]"
                    />
                  ) : (
                    <WarningCircle
                      size={20}
                      weight="fill"
                      aria-hidden="true"
                      className="shrink-0 text-[#B25000]"
                    />
                  )}
                  <p className="text-sm font-medium text-[#1D1D1F]">
                    {setup.schemaVersion
                      ? `Skema disetujui versi ${setup.schemaVersion}`
                      : "Spreadsheet terhubung. Anda dapat menyiapkan draf identitas sekarang, lalu setujui struktur data untuk mengaktifkan agen."}
                  </p>
                </div>
                {setup.schemaVersion > 0 && (
                  <span className="rounded-[8px] border border-[#E5E5EA] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-medium text-[#6E6E73]">
                    {setup.supported.length} kemampuan terdeteksi
                  </span>
                )}
              </div>
            </Card>

            <form onSubmit={save} className="flex flex-col gap-5">
              {/* Kartu Identitas & Gaya Bahasa */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal
                      size={18}
                      weight="regular"
                      aria-hidden="true"
                      className="text-[#007AFF]"
                    />
                    <CardTitle>Identitas &amp; Aturan</CardTitle>
                  </div>
                  <CardDescription>
                    Tentukan nama tampilan, nada bicara, sapaan awal, serta kebijakan operasional toko Anda.
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col gap-5">
                  <Input
                    id="real-agent-name"
                    label="Nama Asisten"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={2}
                    maxLength={150}
                    placeholder="Contoh: Asisten Rental Kamera Nusantara"
                    required
                  />

                  {/* Pilihan Gaya Bahasa dengan Pratinjau Balasan */}
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-medium text-[#1D1D1F]">
                      Gaya Bahasa
                    </legend>
                    <p className="text-xs text-[#6E6E73]">
                      Contoh berikut menunjukkan cara agen menyapa dan meminta informasi. Jawaban sebenarnya mengikuti data spreadsheet Anda.
                    </p>
                    <div className="mt-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {toneExamples.map((option) => {
                        const selected = tone === option.value;
                        return (
                          <label
                            key={option.value}
                            className={cn(
                              "flex cursor-pointer flex-col justify-between gap-3 rounded-[12px] border p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99]",
                              selected
                                ? "border-[#007AFF] bg-[#E8F2FF]"
                                : "border-[#E5E5EA] bg-[#FFFFFF] hover:border-[#8E8E93]"
                            )}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-2 text-sm font-semibold text-[#1D1D1F]">
                                <input
                                  type="radio"
                                  name="agent-tone"
                                  value={option.value}
                                  checked={selected}
                                  onChange={() => setTone(option.value)}
                                  className="sr-only"
                                />
                                <span
                                  className={cn(
                                    selected ? "text-[#0066D6]" : "text-[#1D1D1F]"
                                  )}
                                >
                                  {option.label}
                                </span>
                              </span>
                              {selected ? (
                                <CheckCircle
                                  size={18}
                                  weight="fill"
                                  aria-hidden="true"
                                  className="shrink-0 text-[#007AFF]"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="h-4 w-4 shrink-0 rounded-full border border-[#8E8E93]"
                                />
                              )}
                            </span>
                            <span className="block rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF] p-3 text-xs leading-relaxed text-[#1D1D1F]">
                              {option.reply}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <Input
                    id="real-agent-greeting"
                    label="Pesan Sapaan"
                    value={greeting}
                    onChange={(e) => setGreeting(e.target.value)}
                    maxLength={1000}
                    helperText="Pesan pertama yang dikirim saat pelanggan memulai percakapan dengan bot."
                  />

                  <Textarea
                    id="real-agent-instructions"
                    label="Aturan Operasional"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    maxLength={6000}
                    rows={5}
                    placeholder="Contoh: Jam buka 09:00 - 21:00 WIB, syarat jaminan KTP asli, kebijakan keterlambatan, dan cara menjawab pelanggan."
                    helperText="Tuliskan aturan khusus bisnis yang wajib dipatuhi AI Agent."
                  />
                </CardContent>
              </Card>

              {/* Kartu Kemampuan Berdasarkan Sheet */}
              <Card>
                <CardHeader>
                  <CardTitle>Kemampuan Berdasarkan Sheet</CardTitle>
                  <CardDescription>
                    Aktifkan alat baca yang diizinkan untuk mengakses data spreadsheet Anda.
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  {setup.supported.length > 0 ? (
                    <div className="flex flex-col divide-y divide-[#E5E5EA]">
                      {setup.supported.map((capability) => {
                        const enabled = capabilities.includes(capability);
                        const meta = capabilityMeta[capability];
                        return (
                          <div
                            key={capability}
                            className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-[#1D1D1F]">
                                  {meta?.label ?? capability}
                                </p>
                                <span className="rounded-[6px] bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6E6E73]">
                                  {capability}
                                </span>
                              </div>
                              {meta?.description && (
                                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                                  {meta.description}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              aria-label={`Aktifkan ${meta?.label ?? capability}`}
                              onClick={() => toggleCapability(capability)}
                              className={cn(
                                "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors",
                                enabled ? "bg-[#007AFF]" : "bg-[#E5E5EA]"
                              )}
                            >
                              <span
                                className={cn(
                                  "inline-block h-5 w-5 rounded-full bg-[#FFFFFF] transition-transform",
                                  enabled ? "translate-x-6" : "translate-x-1"
                                )}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-[10px] border border-[#F7D7B5] bg-[#FEF3E6] p-3.5 text-xs font-medium text-[#B25000]">
                      <WarningCircle
                        size={16}
                        weight="fill"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0"
                      />
                      <span>
                        {setup.schemaVersion
                          ? "Belum ada kemampuan baca yang didukung. Periksa pemetaan kolom pada Struktur Data."
                          : "Kemampuan baca tersedia setelah struktur Sheet dianalisis dan disetujui."}
                      </span>
                    </div>
                  )}

                  <p className="mt-4 border-t border-[#E5E5EA] pt-3 text-xs text-[#6E6E73]">
                    Pencatatan booking ke Google Sheet diproses melalui persetujuan owner di Telegram setelah bot diaktifkan.
                  </p>
                </CardContent>
              </Card>

              {/* Baris Aksi */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="submit"
                  variant="primary"
                  loading={busy === "save"}
                  disabled={
                    !!busy ||
                    (setup.schemaVersion > 0 && capabilities.length === 0)
                  }
                >
                  {setup.schemaVersion ? "Simpan Konfigurasi" : "Simpan Draf"}
                </Button>

                <div className="flex flex-wrap items-center gap-2.5">
                  {setup.configured && (
                    <Link
                      href="/simulator"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
                    >
                      <ChatCircleDots
                        size={17}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[#007AFF]"
                      />
                      <span>Uji di Simulasi Chat</span>
                    </Link>
                  )}
                  <Link
                    href="/integrations/telegram"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
                  >
                    Lanjut ke Telegram Bot
                  </Link>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
    </DashboardShell>
  );
}