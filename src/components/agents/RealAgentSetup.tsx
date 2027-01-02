"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useWorkspace } from "@/context/WorkspaceContext";

type Config = { name: string; tone: string; greeting: string; instructions: string;
  capabilities: string[]; tools: { name: string; description: string }[] };
type Setup = { schemaVersion: number; supported: string[]; configured: boolean; config: Config | null };
const names: Record<string, string> = {
  get_product_information: "Informasi barang atau layanan",
  get_rental_price: "Harga resmi",
  check_availability: "Ketersediaan",
  check_inventory: "Jumlah stok",
  get_booking_status: "Cek status booking",
  create_booking: "Pencatatan booking ke Sheet (butuh konfirmasi owner)",
};
const toneExamples = [
  { value: "friendly", label: "Ramah", reply: "Halo! Tentu, saya bantu cek pilihan yang tersedia untuk Anda. Ada kebutuhan atau waktu tertentu?" },
  { value: "professional", label: "Formal", reply: "Selamat datang. Saya akan membantu memeriksa ketersediaan. Mohon informasikan kebutuhan dan waktu yang diinginkan." },
  { value: "casual", label: "Santai", reply: "Hai! Yuk, saya bantu cek yang tersedia. Anda lagi cari apa dan untuk kapan?" },
  { value: "concise", label: "Singkat", reply: "Siap. Sebutkan kebutuhan dan waktu yang diinginkan, saya cek ketersediaannya." },
] as const;
const errors: Record<string, string> = {
  schema_required: "Setujui struktur Google Sheet terlebih dahulu.",
  file_missing: "Pilih spreadsheet operasional terlebih dahulu.",
  agent_invalid: "Periksa nama, aturan, dan pilih minimal satu kemampuan baca.",
  agent_required: "Simpan konfigurasi agen terlebih dahulu.",
  ai_config: "Kunci internal AI Service belum tersedia.",
  ai_auth: "Kunci internal Next.js dan ai-service berbeda. Jalankan keduanya dengan npm run dev.",
  ai_unavailable: "ai-service tidak merespons. Periksa terminal pada port 8001.",
  compile_failed: "Kompilasi agen ditolak ai-service. Periksa terminal Python.",
  compile_invalid: "Hasil kompilasi tidak sesuai dengan kemampuan baca yang dipilih.",
  reconnect: "Izin Google berakhir. Hubungkan ulang di Integrasi Google Sheets.",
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
    fetch("/api/agent", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (response.status === 409 && data.error === "schema_required") {
        return { schemaVersion: 0, supported: [], configured: false, config: null } as Setup;
      }
      if (!response.ok) throw new Error(data.error);
      return data as Setup;
    }).then(data => {
      if (!live) return;
      setSetup(data);
      let draft: Partial<Config> | null = null;
      try { draft = JSON.parse(localStorage.getItem(draftKey) || "null") as Partial<Config> | null; } catch { /* Draf rusak diabaikan. */ }
      setName(data.config?.name ?? draft?.name ?? "");
      setTone(data.config?.tone ?? draft?.tone ?? "friendly");
      setGreeting(data.config?.greeting ?? draft?.greeting ?? "Halo! Ada yang bisa saya bantu?");
      setInstructions(data.config?.instructions ?? draft?.instructions ?? "");
      setCapabilities(data.config?.capabilities ?? draft?.capabilities?.filter(c => data.supported.includes(c)) ?? data.supported);
    }).catch(e => { if (live) setError(errors[e.message] ?? errors.failed); });
    return () => { live = false; };
  }, [draftKey]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("save"); setError(""); setSaved(false);
    try {
      if (setup?.schemaVersion === 0) {
        localStorage.setItem(draftKey, JSON.stringify({ name, tone, greeting, instructions, capabilities }));
        setSaved(true);
        return;
      }
      const response = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tone, greeting, instructions, capabilities }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setSetup(data); setSaved(true); localStorage.removeItem(draftKey); router.refresh();
    } catch (e) { setError(errors[e instanceof Error ? e.message : ""] ?? errors.failed); }
    finally { setBusy(null); }
  }

  return <DashboardShell title="AI Agent"><div className="mx-auto flex max-w-5xl flex-col gap-5">
    <div><p className="font-mono text-xs font-semibold uppercase text-[#0066D6]">Langkah 3 dari 4</p>
      <h2 className="mt-1 text-xl font-bold">Konfigurasi AI Agent</h2>
      <p className="text-sm text-[#6E6E73]">Gunakan skema yang telah disetujui untuk menyiapkan kemampuan baca bot.</p>
    </div>
    {error && <p role="alert" className="rounded-xl bg-[#FFF1F0] p-4 text-sm text-[#B42318]">{error}</p>}
    {saved && <p role="status" className="rounded-xl bg-[#EBF7EE] p-4 text-sm text-[#1B7A32]">{setup?.schemaVersion ? "Konfigurasi agen tersimpan di MySQL. Langkah 3 selesai." : "Draf tersimpan di browser ini. Setujui struktur Sheet untuk mengaktifkan agen."}</p>}
    {!setup && !error && <p role="status">Memuat skema yang disetujui…</p>}
    {setup && <>
      <Card><CardContent><p className="text-sm">{setup.schemaVersion
        ? `Skema disetujui versi ${setup.schemaVersion} · ${setup.configured ? "Agen terkonfigurasi" : "Belum dikonfigurasi"}`
        : "Spreadsheet terhubung. Atur identitas dan gaya bahasa sekarang; setujui struktur data sebelum agen diaktifkan."}</p></CardContent></Card>
      <form onSubmit={save} className="flex flex-col gap-5">
        <Card><CardHeader><CardTitle>Identitas dan aturan</CardTitle></CardHeader><CardContent className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">Nama asisten
            <input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={150} required
              className="rounded-lg border border-[#8E8E93] p-3" placeholder="Contoh: Asisten Toko Saya" /></label>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Gaya bahasa</legend>
            <p className="text-xs text-[#6E6E73]">Contoh berikut menunjukkan cara agen menyapa dan meminta informasi. Jawaban sebenarnya mengikuti data spreadsheet Anda.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {toneExamples.map(option => <label key={option.value}
                className={`cursor-pointer rounded-xl border p-4 text-sm ${tone === option.value ? "border-[#0066D6] bg-[#E8F2FF]" : "border-[#E5E5EA] bg-white"}`}>
                <span className="flex items-center gap-2 font-semibold">
                  <input type="radio" name="agent-tone" value={option.value} checked={tone === option.value}
                    onChange={() => setTone(option.value)} />
                  {option.label}
                </span>
                <span className="mt-3 block rounded-lg bg-white p-3 text-xs leading-relaxed text-[#1D1D1F]">{option.reply}</span>
              </label>)}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1 text-sm font-medium">Pesan sapaan
            <input value={greeting} onChange={e => setGreeting(e.target.value)} maxLength={1000}
              className="rounded-lg border border-[#8E8E93] p-3" /></label>
          <label className="flex flex-col gap-1 text-sm font-medium">Aturan operasional
            <textarea value={instructions} onChange={e => setInstructions(e.target.value)} maxLength={6000} rows={5}
              className="rounded-lg border border-[#8E8E93] p-3" placeholder="Contoh: Jam buka, kebijakan harga, cara menjawab pelanggan" /></label>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Kemampuan berdasarkan Sheet</CardTitle></CardHeader><CardContent>
          {setup.supported.length ? <div className="flex flex-col gap-3">{setup.supported.map(capability =>
            <label key={capability} className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={capabilities.includes(capability)}
                onChange={e => setCapabilities(previous => e.target.checked
                  ? [...previous, capability] : previous.filter(item => item !== capability))} />
              <span>{names[capability] ?? capability}</span>
          </label>)}</div> : <p className="text-sm text-[#B25000]">{setup.schemaVersion ? "Belum ada kemampuan baca yang didukung. Periksa pemetaan kolom pada Struktur Data." : "Kemampuan baca tersedia setelah struktur Sheet dianalisis dan disetujui."}</p>}
          <p className="mt-4 text-xs text-[#6E6E73]">Jika tab pesanan/transaksi tersedia, Anda dapat mengaktifkan pencatatan booking agar pesanan pelanggan tercatat sebagai menunggu_konfirmasi dan dikirim ke Telegram owner.</p>
        </CardContent></Card>
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" loading={busy === "save"}
          disabled={!!busy || (setup.schemaVersion > 0 && capabilities.length === 0)}>{setup.schemaVersion ? "Simpan Konfigurasi" : "Simpan Draf"}</Button>
          {setup.configured && <Link href="/simulator" className="text-sm font-semibold text-[#0066D6]">Uji di Simulasi Chat</Link>}
          <Link href="/schema/default" className="text-sm font-semibold text-[#0066D6]">Periksa Struktur Data</Link></div>
      </form>
    </>}
  </div></DashboardShell>;
}
