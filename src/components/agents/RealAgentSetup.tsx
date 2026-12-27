"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

type Config = { name: string; tone: string; greeting: string; instructions: string;
  capabilities: string[]; tools: { name: string; description: string }[] };
type Setup = { schemaVersion: number; supported: string[]; configured: boolean; config: Config | null };
const names: Record<string, string> = {
  get_product_information: "Informasi barang atau layanan",
  get_rental_price: "Harga resmi",
  check_availability: "Ketersediaan",
  check_inventory: "Jumlah stok",
};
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
  test_failed: "Uji pembacaan Google Sheet gagal. Periksa log ai-service dan pemetaan kolom.",
  test_payload: "Format permintaan uji ditolak ai-service. Periksa kontrak data agen.",
  gemini_quota: "Kuota Gemini tercapai. Periksa batas pemakaian model di Google AI Studio.",
  gemini_request: "Gemini menolak format permintaan tool. Periksa konfigurasi model dan tool.",
  gemini_upstream: "Gemini API sedang gagal merespons. Coba lagi setelah beberapa saat.",
  gemini_tool_arguments: "Gemini menghasilkan argumen tool yang tidak valid.",
  ai_internal: "Terjadi kesalahan internal di ai-service saat menjalankan uji. Periksa log Python.",
  reconnect: "Izin Google berakhir. Hubungkan ulang di Integrasi Google Sheets.",
  access: "Google Sheet tidak dapat dibaca dengan izin saat ini.",
  failed: "Permintaan gagal. Periksa terminal server.",
};

export function RealAgentSetup() {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [name, setName] = useState("");
  const [tone, setTone] = useState("friendly");
  const [greeting, setGreeting] = useState("Halo! Ada yang bisa saya bantu?");
  const [instructions, setInstructions] = useState("");
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [actions, setActions] = useState<{ tool: string; success: boolean; error: string | null }[]>([]);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/agent", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!live) return;
      setSetup(data);
      setName(data.config?.name ?? "");
      setTone(data.config?.tone ?? "friendly");
      setGreeting(data.config?.greeting ?? "Halo! Ada yang bisa saya bantu?");
      setInstructions(data.config?.instructions ?? "");
      setCapabilities(data.config?.capabilities ?? data.supported);
    }).catch(e => { if (live) setError(errors[e.message] ?? errors.failed); });
    return () => { live = false; };
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("save"); setError(""); setSaved(false);
    try {
      const response = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tone, greeting, instructions, capabilities }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setSetup(data); setSaved(true); router.refresh();
    } catch (e) { setError(errors[e instanceof Error ? e.message : ""] ?? errors.failed); }
    finally { setBusy(null); }
  }

  async function test(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("test"); setError(""); setAnswer(""); setActions([]);
    try {
      const response = await fetch("/api/agent/test", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAnswer(data.reply); setActions(data.actions);
    } catch (e) { setError(errors[e instanceof Error ? e.message : ""] ?? errors.failed); }
    finally { setBusy(null); }
  }

  return <DashboardShell title="AI Agent"><div className="mx-auto flex max-w-5xl flex-col gap-5">
    <div><p className="font-mono text-xs font-semibold uppercase text-[#0066D6]">Langkah 3 dari 4</p>
      <h2 className="mt-1 text-xl font-bold">Konfigurasi AI Agent</h2>
      <p className="text-sm text-[#6E6E73]">Gunakan skema yang telah disetujui untuk menyiapkan kemampuan baca bot.</p>
    </div>
    {error && <p role="alert" className="rounded-xl bg-[#FFF1F0] p-4 text-sm text-[#B42318]">{error}</p>}
    {saved && <p role="status" className="rounded-xl bg-[#EBF7EE] p-4 text-sm text-[#1B7A32]">Konfigurasi agen tersimpan di MySQL. Langkah 3 selesai.</p>}
    {!setup && !error && <p role="status">Memuat skema yang disetujui…</p>}
    {setup && <>
      <Card><CardContent><p className="text-sm">Skema disetujui versi {setup.schemaVersion} · {setup.configured ? "Agen terkonfigurasi" : "Belum dikonfigurasi"}</p></CardContent></Card>
      <form onSubmit={save} className="flex flex-col gap-5">
        <Card><CardHeader><CardTitle>Identitas dan aturan</CardTitle></CardHeader><CardContent className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">Nama asisten
            <input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={150} required
              className="rounded-lg border border-[#8E8E93] p-3" placeholder="Contoh: Asisten Toko Saya" /></label>
          <label className="flex flex-col gap-1 text-sm font-medium">Gaya bahasa
            <select value={tone} onChange={e => setTone(e.target.value)} className="rounded-lg border border-[#8E8E93] p-3">
              <option value="friendly">Ramah</option><option value="professional">Formal</option>
              <option value="casual">Santai</option><option value="concise">Singkat</option>
            </select></label>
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
            </label>)}</div> : <p className="text-sm text-[#B25000]">Belum ada kemampuan baca yang didukung. Periksa pemetaan kolom pada Struktur Data.</p>}
          <p className="mt-4 text-xs text-[#6E6E73]">Kemampuan menulis booking belum diaktifkan pada tahap ini.</p>
        </CardContent></Card>
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" loading={busy === "save"}
          disabled={!!busy || capabilities.length === 0}>Simpan Konfigurasi</Button>
          <Link href="/schema/default" className="text-sm font-semibold text-[#0066D6]">Periksa Struktur Data</Link></div>
      </form>
      {setup.configured && <Card><CardHeader><CardTitle>Uji baca Google Sheet</CardTitle></CardHeader><CardContent>
        <p className="mb-3 text-sm text-[#6E6E73]">Ajukan pertanyaan tentang barang atau ketersediaan. Uji ini menggunakan data Sheet asli dalam mode baca saja.</p>
        <form onSubmit={test} className="flex flex-col gap-3">
          <input value={message} onChange={e => setMessage(e.target.value)} maxLength={1000} required
            className="rounded-lg border border-[#8E8E93] p-3" placeholder="Contoh: Apakah unit PS5 tersedia besok?" />
          <Button type="submit" loading={busy === "test"} disabled={!!busy}>Tanya AI</Button>
        </form>
        {answer && <div className="mt-4 rounded-xl bg-[#F5F5F7] p-4 text-sm"><p>{answer}</p>
          <p className="mt-3 text-xs text-[#6E6E73]">{actions.length
            ? "Aksi baca: " + actions.map(a => a.tool + (a.success ? " ✓" : " gagal")).join(", ")
            : "AI belum memakai alat baca Sheet untuk jawaban ini."}</p></div>}
      </CardContent></Card>}
    </>}
  </div></DashboardShell>;
}
