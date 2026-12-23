"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CheckCircle,
  CircleNotch,
  FileXls,
  GoogleLogo,
  Table,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/cn";


const ANALYSIS_STAGES = [
  {
    step: 1,
    label: "Membaca 3 worksheet aktif dari spreadsheet",
  },
  {
    step: 2,
    label: "Mendeteksi tipe data kolom & primary key",
  },
  {
    step: 3,
    label: "Memetakan relasi antar-tabel (foreign key)",
  },
];

export default function GoogleSheetsIntegrationPage() {
  const {
    isGoogleConnected,
    isSheetsConnected,
    activePreset,
    setGoogleConnected,
    setSheetsConnected,
    appendActivityLog,
    updateBusinessProfile,
  } = useWorkspace();

  const [selectedFile, setSelectedFile] = useState(activePreset.spreadsheetTitle);
  const [selectedSource, setSelectedSource] = useState<"existing" | "template">("existing");
  const [analysisTriggered, setAnalysisTriggered] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [analysisDone, setAnalysisDone] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  function clearAnalysisTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }

  function handleConnectGoogle() {
    setGoogleConnected(true);
    appendActivityLog({
      action: "oauth_connect",
      target: "admin@rentalpsnusantara.id",
      status: "Berhasil",
    });
  }

  function handleSwitchAccount() {
    clearAnalysisTimers();
    setAnalysisTriggered(false);
    setAnalysisStep(0);
    setAnalysisDone(false);
    setGoogleConnected(false);
  }

  function runStructureAnalysis(source: "existing" | "template") {
    if (!isGoogleConnected) return;
    clearAnalysisTimers();
    setSelectedSource(source);
    setAnalysisTriggered(true);
    setAnalysisDone(false);
    setAnalysisStep(1);

    const targetTitle =
      source === "template" ? activePreset.spreadsheetTitle : selectedFile;

    const t1 = window.setTimeout(() => setAnalysisStep(2), 650);
    const t2 = window.setTimeout(() => setAnalysisStep(3), 1300);
    const t3 = window.setTimeout(() => {
      setAnalysisStep(4);
      setAnalysisDone(true);
      updateBusinessProfile({ spreadsheetTitle: targetTitle });
      setSheetsConnected(true);
      appendActivityLog({
        action: "sync_schema",
        target: targetTitle,
        status: "Berhasil",
      });
    }, 2000);

    timersRef.current = [t1, t2, t3];
  }

  const progressPercent =
    analysisStep === 0
      ? 0
      : analysisStep === 1
      ? 30
      : analysisStep === 2
      ? 65
      : analysisStep === 3
      ? 90
      : 100;

  return (
    <DashboardShell title="Google Sheets">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        {/* Header Langkah */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
              Langkah 1 dari 4
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">
              Hubungkan Google Sheets Operasional
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Otorisasi akun Google Anda lalu pilih spreadsheet atau template usaha untuk dianalisis strukturnya.
            </p>
          </div>
          {isSheetsConnected && (
            <Badge variant="success">Spreadsheet Terhubung</Badge>
          )}
        </div>

        {/* Kartu Otorisasi Google OAuth 2.0 */}
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#E8F2FF] text-[#007AFF]"
              >
                <GoogleLogo size={22} weight="bold" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-[#1D1D1F]">
                    Akun Google Workspace
                  </h3>
                  {isGoogleConnected && (
                    <Badge variant="success">OAuth 2.0 Aktif</Badge>
                  )}
                </div>
                {isGoogleConnected ? (
                  <p className="mt-1 text-sm text-[#6E6E73]">
                    Terhubung sebagai{" "}
                    <span className="font-mono font-medium text-[#1D1D1F]">
                      admin@rentalpsnusantara.id
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-[#6E6E73]">
                    Hubungkan akun Google agar BPAI Agent dapat membaca dan menulis tab spreadsheet yang Anda pilih.
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0">
              {isGoogleConnected ? (
                <Button variant="secondary" onClick={handleSwitchAccount}>
                  Ganti Akun
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={handleConnectGoogle}
                  leftIcon={<GoogleLogo size={18} weight="bold" />}
                >
                  Hubungkan Akun Google (OAuth 2.0)
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Grid 2 Kolom Pilihan Sumber Spreadsheet */}
        <div
          aria-disabled={!isGoogleConnected || undefined}
          className={cn(
            "grid grid-cols-1 gap-5 lg:grid-cols-2 transition-opacity",
            !isGoogleConnected && "opacity-60"
          )}
        >
          {/* Kiri: Gunakan Spreadsheet Saya */}
          <Card
            className={cn(
              "flex flex-col justify-between transition-colors",
              isGoogleConnected && selectedSource === "existing"
                ? "border-[#007AFF]"
                : "border-[#E5E5EA]"
            )}
          >
            <div>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Gunakan Spreadsheet Saya</CardTitle>
                  <FileXls
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                    className="text-[#1B7A32]"
                  />
                </div>
                <CardDescription>
                  Pilih file Google Sheets yang sudah Anda gunakan untuk mencatat unit dan transaksi.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <Select
                  id="sheets-file-select"
                  label="Pilih File Spreadsheet"
                  value={selectedFile}
                  onChange={(e) => {
                    setSelectedFile(e.target.value);
                    setSelectedSource("existing");
                  }}
                  options={[{ value: activePreset.spreadsheetTitle, label: `${activePreset.spreadsheetTitle} (3 tab)` }, { value: "Arsip_Operasional_2025", label: "Arsip_Operasional_2025 (2 tab)" }]}
                  disabled={!isGoogleConnected}
                />

                <div>
                  <p className="text-xs font-medium text-[#6E6E73]">
                    Tab terdeteksi pada file:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[activePreset.resourceSheetName, activePreset.customerSheetName, activePreset.bookingSheetName].map((tab) => (
                      <span
                        key={tab}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs font-medium text-[#1D1D1F]"
                      >
                        <Table size={14} weight="regular" aria-hidden="true" className="text-[#6E6E73]" />
                        <span>{tab}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#E5E5EA] pt-4">
              <Button
                variant="primary"
                disabled={!isGoogleConnected || (analysisTriggered && !analysisDone)}
                loading={analysisTriggered && !analysisDone && selectedSource === "existing"}
                onClick={() => runStructureAnalysis("existing")}
              >
                Analisis Struktur Sheet
              </Button>
              <Button
                variant="secondary"
                disabled={!isGoogleConnected || (analysisTriggered && !analysisDone)}
                leftIcon={<ArrowsClockwise size={16} weight="bold" />}
                onClick={() => runStructureAnalysis("existing")}
              >
                Sinkronkan Ulang
              </Button>
            </div>
          </Card>

          {/* Kanan: Mulai dari Template Usaha */}
          <Card
            className={cn(
              "flex flex-col justify-between transition-colors",
              isGoogleConnected && selectedSource === "template"
                ? "border-[#007AFF]"
                : "border-[#E5E5EA]"
            )}
          >
            <div>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Mulai dari Template Usaha</CardTitle>
                  <Badge variant="info" hideDefaultIcon>
                    Siap Pakai
                  </Badge>
                </div>
                <CardDescription>
                  Buat salinan spreadsheet siap pakai di Google Drive Anda dengan kolom dan relasi standar.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-3">
                <div className="rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    {activePreset.templateTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                    {activePreset.templateDescription}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[activePreset.resourceSheetName, activePreset.customerSheetName, activePreset.bookingSheetName].map((tab) => (
                      <span
                        key={tab}
                        className="rounded-[8px] border border-[#E5E5EA] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-medium text-[#1D1D1F]"
                      >
                        {tab}
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </div>

            <div className="mt-6 border-t border-[#E5E5EA] pt-4">
              <Button
                variant="secondary"
                disabled={!isGoogleConnected || (analysisTriggered && !analysisDone)}
                loading={analysisTriggered && !analysisDone && selectedSource === "template"}
                onClick={() => runStructureAnalysis("template")}
              >
                Gunakan Template Ini
              </Button>
            </div>
          </Card>
        </div>

        {/* Kartu Status Analisis Struktur (HANYA tampil setelah klik Analisis / Template) */}
        {analysisTriggered && (
          <Card aria-live="polite">
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Status Analisis Struktur</CardTitle>
                <CardDescription>
                  {analysisDone
                    ? "Struktur 3 tab dan 2 relasi foreign key berhasil dipetakan."
                    : "Sedang membaca struktur kolom dan relasi dari spreadsheet Anda..."}
                </CardDescription>
              </div>
              <Badge variant={analysisDone ? "success" : "info"}>
                {analysisDone ? "Selesai" : `${progressPercent}%`}
              </Badge>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <div
                role="progressbar"
                aria-label="Progres analisis struktur Google Sheets"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full overflow-hidden rounded-full bg-[#E5E5EA]"
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    analysisDone ? "bg-[#1B7A32]" : "bg-[#007AFF]"
                  )}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <ol className="flex flex-col gap-2.5">
                {ANALYSIS_STAGES.map((stage) => {
                  const completed = analysisStep > stage.step;
                  const active = analysisStep === stage.step;
                  return (
                    <li
                      key={stage.step}
                      className="flex items-center gap-2.5 text-sm"
                    >
                      {completed ? (
                        <CheckCircle
                          size={18}
                          weight="fill"
                          aria-hidden="true"
                          className="shrink-0 text-[#1B7A32]"
                        />
                      ) : active ? (
                        <CircleNotch
                          size={18}
                          weight="bold"
                          aria-hidden="true"
                          className="shrink-0 animate-spin text-[#007AFF]"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="inline-block h-4 w-4 shrink-0 rounded-full border border-[#8E8E93]"
                        />
                      )}
                      <span
                        className={cn(
                          completed
                            ? "font-medium text-[#1D1D1F]"
                            : active
                            ? "font-semibold text-[#0066D6]"
                            : "text-[#6E6E73]"
                        )}
                      >
                        {stage.label}
                      </span>
                    </li>
                  );
                })}
              </ol>

              {analysisDone && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
                  <p className="text-xs text-[#6E6E73]">
                    Tab <span className="font-mono text-[#1D1D1F]">{activePreset.bookingSheetName}</span> memiliki 2 relasi kunci yang siap ditinjau.
                  </p>
                  <Link
                    href="/schema/default"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors"
                  >
                    Lanjut ke Review Struktur Data
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}