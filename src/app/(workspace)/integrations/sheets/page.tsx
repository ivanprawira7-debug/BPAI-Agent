"use client";

import { Suspense, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowSquareOut,
  CircleNotch,
  FileXls,
  GoogleLogo,
  Table,
  WarningCircle,
  X,
  XCircle,
} from "@phosphor-icons/react";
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
  const reduced = useReducedMotion();
  const router = useRouter();
  const query = useSearchParams();
  const { sheetsSource, disconnectIntegrations } = useWorkspace();
  const { email, connected, file } = sheetsSource;
  const [selected, setSelected] = useState<SpreadsheetPreview>();
  const [busy, setBusy] = useState<"picker" | "read" | "unlink" | null>(null);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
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

  useEffect(() => {
    if (!disconnectModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDisconnectModalOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disconnectModalOpen]);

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
    setDisconnectModalOpen(false);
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
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
            Langkah 1 dari 4
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">
            Hubungkan Google Sheets Operasional
          </h2>
          <p className="mt-1 text-sm text-[#6E6E73]">
            Pilih file usaha Anda untuk memeriksa nama tab dan header kolom.
          </p>
        </div>
        {current && <Badge variant="success">Spreadsheet Terhubung</Badge>}
      </div>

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

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#E8F2FF] text-[#007AFF]">
              <GoogleLogo size={22} weight="bold" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#1D1D1F]">
                Akun Google Pemilik
              </h3>
              <p className="break-all font-mono text-xs text-[#6E6E73]">
                {email}
              </p>
            </div>
          </div>
          {connected && <Badge variant="success">Izin Aktif</Badge>}
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#6E6E73]">
          {connected
            ? "Akun ini sama dengan yang Anda gunakan untuk masuk. Anda bisa mengganti file tanpa keluar."
            : "Lanjutkan dengan akun di atas. Google akan meminta izin untuk file yang Anda pilih atau buat melalui aplikasi ini."}
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <form action="/api/sheets/connect" method="post">
            <Button
              type="submit"
              variant={connected ? "secondary" : "primary"}
              disabled={disabled}
              leftIcon={<GoogleLogo size={18} weight="bold" />}
            >
              {connected ? "Perbarui Izin" : "Hubungkan Google Sheets"}
            </Button>
          </form>
          {connected && (
            <Button
              type="button"
              variant="ghost"
              loading={busy === "unlink"}
              disabled={disabled}
              onClick={() => setDisconnectModalOpen(true)}
              className="text-[#C81E1E] hover:bg-[#FCECEC]"
            >
              Putuskan Koneksi
            </Button>
          )}
        </div>
      </Card>

      <Card className="flex flex-col justify-between border-[#C7DFFF]">
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileXls
              size={22}
              weight="duotone"
              aria-hidden="true"
              className="text-[#1B7A32]"
            />
            <CardTitle>
              {current ? "Spreadsheet Aktif" : "Pilih dari Google Drive"}
            </CardTitle>
          </div>
          <CardDescription>
            {current
              ? "File ini akan dibuka kembali otomatis saat Anda masuk."
              : "Gunakan spreadsheet yang sudah Anda pakai untuk kegiatan usaha."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {current && (
            <a
              className="mb-4 inline-flex items-center gap-1.5 break-all rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 text-sm font-semibold text-[#0066D6] transition-colors hover:bg-[#E8F2FF]"
              href={"https://docs.google.com/spreadsheets/d/" + current.id + "/edit"}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{current.title}</span>
              <ArrowSquareOut size={16} weight="bold" aria-hidden="true" className="shrink-0" />
            </a>
          )}
          <div>
            <Button
              variant="primary"
              disabled={!connected || disabled}
              loading={busy === "picker" || busy === "read"}
              onClick={openPicker}
              leftIcon={<Table size={18} weight="bold" />}
            >
              {busy === "read"
                ? "Membaca header..."
                : current
                ? "Ganti Spreadsheet"
                : "Pilih Google Sheets"}
            </Button>
          </div>
          {!connected && (
            <p className="mt-3 text-xs text-[#6E6E73]">
              Hubungkan akun Google terlebih dahulu.
            </p>
          )}
        </CardContent>
      </Card>

      {current && (
        <>
          <SheetPreview key={current.id} fileId={current.id} initial={selected} />
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E5EA] pt-4">
            <p className="text-xs text-[#6E6E73]">
              Sinkronisasi ini hanya membaca struktur tab dan header file.
            </p>
            <Link
              href="/schema/default"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0052AD]"
            >
              Tinjau Struktur Data
            </Link>
          </div>
        </>
      )}

      {/* Modal Konfirmasi Putuskan Koneksi Google Sheets */}
      <AnimatePresence>
      {disconnectModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1D1F]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-disconnect-sheets-title"
          onClick={() => setDisconnectModalOpen(false)}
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
              <div className="flex items-center gap-2">
                <WarningCircle
                  size={20}
                  weight="fill"
                  aria-hidden="true"
                  className="text-[#C81E1E]"
                />
                <h3
                  id="modal-disconnect-sheets-title"
                  className="text-lg font-bold text-[#1D1D1F]"
                >
                  Putuskan Koneksi Google Sheets?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDisconnectModalOpen(false)}
                aria-label="Tutup modal konfirmasi"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
              Akses BPAI Agent ke spreadsheet ini akan dicabut.{" "}
              <strong className="font-semibold text-[#1D1D1F]">
                File asli Anda di Google Drive tetap aman dan tidak ikut terhapus.
              </strong>
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDisconnectModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={busy === "unlink"}
                onClick={() => void disconnect()}
              >
                Ya, Putuskan Koneksi
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}

export default function GoogleSheetsIntegrationPage() {
  return (
    <DashboardShell title="Google Sheets">
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl">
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
                <span>Memuat status koneksi Google Sheets...</span>
              </div>
            </Card>
          </div>
        }
      >
        <SheetsPanel />
      </Suspense>
    </DashboardShell>
  );
}