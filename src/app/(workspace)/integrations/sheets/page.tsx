"use client";

import { Suspense, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FileXls, GoogleLogo, Table } from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SheetPreview } from "@/components/sheets/SheetPreview";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { loadPicker, showPicker } from "@/lib/google-picker";
import { sheetErrors, type PickerAccess, type SpreadsheetPreview } from "@/lib/sheets";
import { requestSheets, sheetsMessage } from "@/lib/sheets-client";

function SheetsPanel() {
  const router = useRouter();
  const query = useSearchParams();
  const { sheetsSource, activePreset, disconnectIntegrations } = useWorkspace();
  const { email, connected, file } = sheetsSource;
  const [selected, setSelected] = useState<SpreadsheetPreview>();
  const [busy, setBusy] = useState<"picker" | "read" | "unlink" | null>(null);
  const [refreshing, transition] = useTransition();
  const [error, setError] = useState(() => {
    const reason = query.get("error");
    return reason && Object.hasOwn(sheetErrors, reason) ? sheetErrors[reason] : "";
  });
  const closePicker = useRef<(() => void) | null>(null);
  const current = selected ?? file;
  const disabled = !!busy || refreshing;

  const startAfterConsent = useEffectEvent(() => {
    if (connected && !file && !busy && window.location.search === "?connected=1") {
      window.history.replaceState(null, "", "/integrations/sheets");
      void openPicker();
    }
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      startAfterConsent();
      if (query.has("connected") || query.has("error")) {
        window.history.replaceState(null, "", "/integrations/sheets");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => () => { closePicker.current?.(); }, []);

  function refreshSource() {
    transition(() => router.refresh());
  }

  async function selectFile(id: string) {
    setBusy("read");
    setError("");
    try {
      const data = await requestSheets<SpreadsheetPreview>("POST", "", id);
      setSelected(data);
      refreshSource();
    } catch (error) {
      setError(sheetsMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function openPicker() {
    setBusy("picker");
    setError("");
    try {
      await loadPicker();
      const access = await requestSheets<PickerAccess>("POST", "/picker");
      closePicker.current = showPicker(access, (id, failed) => {
        closePicker.current = null;
        setBusy(null);
        if (failed) setError(sheetErrors.picker);
        if (id) void selectFile(id);
      });
    } catch (error) {
      setBusy(null);
      setError(error instanceof TypeError ? sheetErrors.picker : sheetsMessage(error));
    }
  }

  async function disconnect() {
    if (!window.confirm("Putuskan akses BPAI ke spreadsheet ini? File asli tetap tersimpan di Google Drive.")) return;
    setBusy("unlink");
    setError("");
    try {
      await requestSheets("DELETE");
      disconnectIntegrations();
      setSelected(undefined);
      refreshSource();
    } catch (error) {
      setError(sheetsMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">Langkah 1 dari 4</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">Hubungkan Google Sheets Operasional</h2>
          <p className="mt-1 text-sm text-[#6E6E73]">Pilih file usaha Anda untuk memeriksa nama tab dan header kolom.</p>
        </div>
        {current && <Badge variant="success">Spreadsheet terhubung</Badge>}
      </div>

      {error && <div role="alert" className="rounded-xl border border-[#F9C9C5] bg-[#FFF1F0] p-4 text-sm text-[#B42318]">{error}</div>}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F2FF] text-[#007AFF]">
              <GoogleLogo size={22} weight="bold" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold">Akun Google pemilik</h3>
              <p className="break-all text-sm text-[#6E6E73]">{email}</p>
            </div>
          </div>
          {connected && <Badge variant="success">Izin aktif</Badge>}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[#6E6E73]">
          {connected
            ? "Akun ini sama dengan yang Anda gunakan untuk masuk. Anda bisa mengganti file tanpa keluar."
            : "Lanjutkan dengan akun di atas. Google akan meminta izin untuk file yang Anda pilih atau buat melalui aplikasi ini."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action="/api/sheets/connect" method="post">
            <Button type="submit" variant={connected ? "secondary" : "primary"} disabled={disabled}
              leftIcon={<GoogleLogo size={18} weight="bold" />}>
              {connected ? "Perbarui Izin" : "Hubungkan Google Sheets"}
            </Button>
          </form>
          {connected && <Button variant="ghost" loading={busy === "unlink"} disabled={disabled} onClick={disconnect}>
            Putuskan Koneksi
          </Button>}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="flex flex-col justify-between border-[#94BEED]">
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileXls size={22} weight="duotone" className="text-[#1B7A32]" />
              <CardTitle>{current ? "Spreadsheet aktif" : "Pilih dari Google Drive"}</CardTitle>
            </div>
            <CardDescription>
              {current ? "File ini akan dibuka kembali saat Anda masuk." : "Gunakan spreadsheet yang sudah Anda pakai untuk kegiatan usaha."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {current && <a className="mb-4 block break-all text-sm font-semibold text-[#0066D6] hover:underline"
              href={"https://docs.google.com/spreadsheets/d/" + current.id + "/edit"} target="_blank" rel="noopener noreferrer">
              {current.title} ↗
            </a>}
            <Button variant="primary" disabled={!connected || disabled} loading={busy === "picker" || busy === "read"}
              onClick={openPicker} leftIcon={<Table size={18} weight="bold" />}>
              {busy === "read" ? "Membaca header…" : current ? "Ganti Spreadsheet" : "Pilih Google Sheets"}
            </Button>
            {!connected && <p className="mt-3 text-xs text-[#6E6E73]">Hubungkan akun Google terlebih dahulu.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Contoh struktur usaha</CardTitle>
            <CardDescription>{activePreset.templateTitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {[activePreset.resourceSheetName, activePreset.customerSheetName, activePreset.bookingSheetName].map(name => (
                <span className="rounded-lg border border-[#E5E5EA] bg-[#F5F5F7] px-2 py-1 font-mono text-xs" key={name}>{name}</span>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#6E6E73]">
              Nama tab Anda boleh berbeda. Letakkan judul kolom di baris pertama setiap tab.
            </p>
          </CardContent>
        </Card>
      </div>
      {current && <>
        <SheetPreview key={current.id} fileId={current.id} initial={selected} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#6E6E73]">Sinkronisasi ini hanya membaca struktur file.</p>
          <Link href="/schema/default" className="rounded-[10px] bg-[#0066D6] px-4 py-3 text-sm font-semibold text-white">Tinjau Struktur Data</Link>
        </div>
      </>}
    </div>
  );
}

export default function GoogleSheetsIntegrationPage() {
  return (
    <DashboardShell title="Google Sheets">
      <Suspense fallback={<p role="status">Memuat koneksi Google…</p>}>
        <SheetsPanel />
      </Suspense>
    </DashboardShell>
  );
}
