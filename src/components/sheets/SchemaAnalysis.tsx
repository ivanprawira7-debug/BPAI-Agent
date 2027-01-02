"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

type Column = { id: string; name: string; index: number; field: string; type: string;
  confidence: number; needsReview: boolean; formula: boolean; primaryKey: boolean;
  foreignKey: boolean; allowWrite: boolean };
type Worksheet = { id: string; gid: number; title: string; role: string; confidence: number;
  needsReview: boolean; warnings: string[]; columns: Column[] };
type State = { file: { id: string; title: string }; version: null | { id: string; versionNo: number;
  status: string; provider: string; model: string | null; warnings: string[];
  worksheets: Worksheet[]; relationships: { from: string; to: string; description: string }[] } };
const roleOptions = ["inventory", "services", "customers", "transactions", "pricing", "schedule", "faq", "other"];
const fieldOptions = ["item_id", "item_name", "category", "unit_price", "pricing_unit", "stock_qty", "status",
  "customer_id", "customer_name", "customer_phone", "transaction_id", "start_datetime", "end_datetime",
  "duration", "quantity", "total_price", "notes", "created_at", "unmapped"];
const typeOptions = ["string", "integer", "decimal", "currency", "date", "time", "datetime", "boolean", "phone", "email", "enum", "unknown"];
const messages: Record<string, string> = {
  ai_config: "Kunci internal AI Service belum tersedia di Next.js.",
  ai_auth: "Kunci internal Next.js dan ai-service berbeda. Jalankan keduanya melalui npm run dev atau samakan INTERNAL_SERVICE_KEY.",
  ai_unavailable: "ai-service tidak merespons. Periksa proses pada port 8001.",
  ai_failed: "Analisis Gemini gagal. Periksa log ai-service, API key, model, dan kuota.",
  ai_invalid: "Hasil analyzer tidak sesuai dengan struktur Sheet. Coba analisis ulang.",
  schema_changed: "Struktur Google Sheet berubah. Analisis ulang sebelum menyetujui.",
  no_draft: "Draft tidak tersedia atau sudah disetujui.",
  access: "Sheet tidak dapat dibaca. Periksa izin Google.",
  reconnect: "Izin Google berakhir. Hubungkan kembali akun.",
  file_missing: "Spreadsheet aktif tidak ditemukan untuk akun ini. Pilih ulang file di Integrasi Google Sheets.",
  empty: "Spreadsheet yang dipilih belum berisi data. Isi header dan beberapa baris data terlebih dahulu.",
  no_header: "Ada tab berisi data tanpa header yang jelas pada lima baris pertama. Beri nama sedikitnya dua kolom di tab tersebut.",
  too_many_tabs: "Spreadsheet memiliki lebih dari 50 tab. Kurangi tab sebelum analisis.",
  invalid: "Spreadsheet belum dipilih atau datanya belum valid.",
  network: "Layanan tidak merespons. Coba lagi.",
  failed: "Permintaan gagal. Periksa terminal server.",
};

export function SchemaAnalysis({ file }: { file: { id: string; title: string } }) {
  const router = useRouter();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/schema", { cache: "no-store" }).then(async r => {
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (live) setState(data);
    }).catch(e => { if (live) setError(messages[e.message] ?? messages.failed); });
    return () => { live = false; };
  }, [file.id]);
  async function send(method: "POST" | "PATCH", body: object) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/schema", { method, cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setState(data);
      if (method === "POST") router.refresh();
    } catch (e) {
      setError(messages[e instanceof Error ? e.message : ""] ?? messages.failed);
    } finally { setBusy(false); }
  }
  const version = state?.version;
  const tab = version?.worksheets.find(w => w.id === active) ?? version?.worksheets[0];
  return <div className="mx-auto flex max-w-5xl flex-col gap-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0066D6]">Langkah 2 dari 4</p>
        <h2 className="mt-1 text-xl font-bold">{file.title}</h2>
        <p className="text-sm text-[#6E6E73]">Tinjau hasil pemetaan sebelum agen menggunakan struktur data ini.</p>
      </div>
      <Link href="/integrations/sheets" className="text-sm font-semibold text-[#0066D6]">Kelola Google Sheets</Link>
    </div>
    {error && <p role="alert" className="rounded-xl bg-[#FFF1F0] p-4 text-sm text-[#B42318]">{error}</p>}
    {!state && !error && <p role="status">Memuat hasil analisis…</p>}
    <Card>
      <CardHeader><CardTitle>Analisis struktur dengan AI</CardTitle></CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-[#6E6E73]">Sampel hingga 50 baris per tab dikirim ke ai-service. Analisis tidak mengubah Google Sheet.</p>
        <Button disabled={busy} loading={busy} onClick={() => void send("POST", { action: "analyze" })}>
          {version ? "Analisis Ulang Sheet" : "Analisis Struktur Sheet"}
        </Button>
        {version && <span className="ml-3 text-sm">Versi {version.versionNo} · {version.status === "approved" ? "Disetujui" : "Menunggu review"} · {version.model ?? version.provider}</span>}
      </CardContent>
    </Card>
    {version && <>
      {version.warnings?.length > 0 && <Card><CardHeader><CardTitle>Peringatan</CardTitle></CardHeader>
        <CardContent><ul className="list-disc space-y-1 pl-5 text-sm">{version.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></CardContent></Card>}
      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <Card><CardHeader><CardTitle>Tab</CardTitle></CardHeader><CardContent>
          <div className="flex flex-col gap-2">{version.worksheets.map(w => <button type="button" key={w.id}
            onClick={() => setActive(w.id)} className={"rounded-lg border px-3 py-2 text-left text-sm " +
              (w.id === tab?.id ? "border-[#007AFF] bg-[#E8F2FF]" : "border-[#E5E5EA]")}>
            {w.title} {w.needsReview ? "⚠" : ""}
          </button>)}</div>
        </CardContent></Card>
        {tab && <Card><CardHeader><CardTitle>{tab.title}</CardTitle></CardHeader><CardContent>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label htmlFor="schema-tab-role" className="text-sm font-medium text-[#1D1D1F]">
              Peran tab
            </label>
            <div className="w-52">
              <Dropdown
                id="schema-tab-role"
                aria-label="Peran tab"
                value={tab.role}
                disabled={busy || version.status !== "review"}
                compact
                mono
                options={roleOptions.map(o => ({ value: o, label: o }))}
                onValueChange={val => void send("PATCH", { kind: "role", id: tab.id, value: val })}
              />
            </div>
          </div>
          {tab.warnings?.length > 0 && <ul className="mb-4 list-disc pl-5 text-xs text-[#B25000]">
            {tab.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-b"><th className="p-2">Kolom</th><th className="p-2">Makna</th>
              <th className="p-2">Tipe</th><th className="p-2">Status</th></tr></thead>
            <tbody>{tab.columns.map(c => <tr key={c.id} className="border-b">
              <td className="p-2 font-mono text-xs">{c.name}</td>
              <td className="p-2">
                <Dropdown
                  aria-label={"Makna " + c.name}
                  value={c.field}
                  disabled={busy || version.status !== "review"}
                  compact
                  mono
                  options={fieldOptions.map(o => ({ value: o, label: o }))}
                  onValueChange={val => void send("PATCH", { kind: "field", id: c.id, value: val })}
                />
              </td>
              <td className="p-2">
                <Dropdown
                  aria-label={"Tipe " + c.name}
                  value={c.type}
                  disabled={busy || version.status !== "review"}
                  compact
                  mono
                  options={typeOptions.map(o => ({ value: o, label: o }))}
                  onValueChange={val => void send("PATCH", { kind: "type", id: c.id, value: val })}
                />
              </td>
              <td className="p-2 text-xs">{c.formula ? "Formula · " : ""}{c.needsReview ? "Perlu review" : "OK"}
                <span className="block text-[#6E6E73]">{Math.round(c.confidence * 100)}% yakin</span></td>
            </tr>)}</tbody>
          </table></div>
        </CardContent></Card>}
      </div>
      {version.relationships.length > 0 && <Card><CardHeader><CardTitle>Relasi antar tab</CardTitle></CardHeader>
        <CardContent><ul className="space-y-2 text-sm">{version.relationships.map((r, i) =>
          <li key={i}>{r.from} → {r.to}{r.description && " · " + r.description}</li>)}</ul></CardContent></Card>}
      {version.status === "review" && <Card><CardContent>
        <p className="mb-3 text-sm">Periksa semua pemetaan sebelum menyetujui. Persetujuan menyimpan skema; tidak menulis booking.</p>
        <Button disabled={busy} loading={busy} onClick={() => {
          if (window.confirm("Setujui pemetaan struktur Google Sheet ini?")) void send("POST", { action: "approve" });
        }}>Setujui Struktur Data</Button>
      </CardContent></Card>}
    </>}
  </div>;
}
