"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowsClockwise,
  CaretDown,
  CheckCircle,
  GitBranch,
  Table,
  WarningCircle,
} from "@phosphor-icons/react";
import { SheetPreview } from "@/components/sheets/SheetPreview";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { type ColumnDataType, type SheetDefinition } from "@/lib/mock-data";
import { cn } from "@/lib/cn";

const SHEET_ROLE_OPTIONS = [
  { value: "master_unit", label: "Master Unit / Katalog" },
  { value: "pelanggan", label: "Direktori Pelanggan" },
  { value: "transaksi", label: "Transaksi / Booking" },
];

const DATA_TYPE_OPTIONS: Array<{ value: ColumnDataType; label: string }> = [
  { value: "string", label: "Teks (String)" },
  { value: "number", label: "Angka (Number)" },
  { value: "currency", label: "Rupiah (Currency)" },
  { value: "date", label: "Tanggal (Date)" },
  { value: "enum", label: "Pilihan (Enum)" },
  { value: "phone", label: "Nomor HP" },
];

export default function SchemaReviewPage() {
  const router = useRouter();
  const {
    sheetsSource,
    isSheetsConnected,
    isSchemaApproved,
    activePreset,
    sheets,
    relations,
    businessProfile,
    setSchemaApproved,
    appendActivityLog,
  } = useWorkspace();

  const [activeSheetName, setActiveSheetName] = useState<SheetDefinition["name"]>(activePreset.bookingSheetName);
  const [sheetRoles, setSheetRoles] = useState<Record<string, string>>({
    Data_PS: "master_unit",
    Pelanggan: "pelanggan",
    Penyewaan: "transaksi",
  });
  const [columnTypeOverrides, setColumnTypeOverrides] = useState<Record<string, ColumnDataType>>({});
  const [reanalyzing, setReanalyzing] = useState(false);

  const activeSheet =
    sheets.find((s) => s.name === activeSheetName) ?? sheets[0];

  const pendingCount = isSchemaApproved ? 0 : 1;

  function handleReanalyze() {
    setReanalyzing(true);
    window.setTimeout(() => {
      setReanalyzing(false);
      appendActivityLog({
        action: "sync_schema",
        target: businessProfile.spreadsheetTitle,
        status: "Berhasil",
      });
    }, 700);
  }

  function handleApproveSchema() {
    setSchemaApproved(true);
    appendActivityLog({
      action: "sync_schema",
      target: `${businessProfile.spreadsheetTitle} (Disetujui)`,
      status: "Berhasil",
    });
    router.push("/agents/default");
  }

  if (sheetsSource.file) {
    return (
      <DashboardShell title="Struktur Data">
        <div className="mx-auto flex max-w-5xl flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0066D6]">Langkah 2 dari 4</p>
              <h2 className="mt-1 break-all text-xl font-bold">{sheetsSource.file.title}</h2>
              <p className="text-sm text-[#6E6E73]">Cocokkan tab dan header dengan file operasional Anda.</p>
            </div>
            <Link href="/integrations/sheets" className="text-sm font-semibold text-[#0066D6] hover:underline">
              Kelola Google Sheets
            </Link>
          </div>
          <SheetPreview key={sheetsSource.file.id} fileId={sheetsSource.file.id} />
        </div>
      </DashboardShell>
    );
  }

  if (!isSheetsConnected) {
    return (
      <DashboardShell title="Struktur Data">
        <div className="mx-auto max-w-3xl py-6">
          <EmptyState
            icon={<Table size={28} weight="regular" />}
            title="Belum ada Google Sheets yang terhubung"
            description="Hubungkan dan analisis spreadsheet operasional Anda terlebih dahulu agar BPAI Agent dapat menampilkan struktur kolom dan relasi antar-tabel."
            action={
              <Link
                href="/integrations/sheets"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors"
              >
                Hubungkan Google Sheets
              </Link>
            }
          />
        </div>
      </DashboardShell>
    );
  }

  const sampleRow = activeSheet?.rows[0] ?? {};

  return (
    <DashboardShell title="Struktur Data">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 pb-20">
        {/* Header Langkah */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
              Langkah 2 dari 4
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">
              Review Struktur Data &amp; Relasi
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Periksa tipe data kolom dan relasi kunci pada{" "}
              <span className="font-mono font-medium text-[#1D1D1F]">
                {businessProfile.spreadsheetTitle}
              </span>{" "}
              sebelum bot menulis transaksi.
            </p>
          </div>
          <Badge variant={isSchemaApproved ? "success" : "warning"}>
            {isSchemaApproved ? "Skema Disetujui" : "Menunggu Persetujuan"}
          </Badge>
        </div>

        {/* Layout Split 2 Kolom (Kiri ~30% / Kanan ~70%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Kolom Kiri */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* Daftar Sheet */}
            <Card>
              <CardHeader>
                <CardTitle>Daftar Sheet</CardTitle>
                <CardDescription>
                  Pilih tab untuk meninjau pemetaan kolomnya.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2">
                  {sheets.map((sheet) => {
                    const isSelected = sheet.name === activeSheetName;
                    const needsReview = sheet.name === activePreset.bookingSheetName && !isSchemaApproved;
                    return (
                      <li key={sheet.name}>
                        <button
                          type="button"
                          onClick={() => setActiveSheetName(sheet.name)}
                          aria-pressed={isSelected}
                          className={cn(
                            "flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors",
                            isSelected
                              ? "border-[#007AFF] bg-[#E8F2FF]"
                              : "border-[#E5E5EA] bg-[#FFFFFF] hover:bg-[#F5F5F7]"
                          )}
                        >
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "truncate font-mono text-sm font-semibold",
                                isSelected ? "text-[#0066D6]" : "text-[#1D1D1F]"
                              )}
                            >
                              {sheet.name}
                            </p>
                            <p className="text-xs text-[#6E6E73]">
                              {sheet.columns.length} kolom, {sheet.rows.length} baris
                            </p>
                          </div>
                          {needsReview ? (
                            <Badge
                              variant="warning"
                              icon={
                                <WarningCircle
                                  size={14}
                                  weight="fill"
                                  aria-hidden="true"
                                  className="shrink-0"
                                />
                              }
                            >
                              Perlu Review
                            </Badge>
                          ) : (
                            <Badge
                              variant="success"
                              icon={
                                <CheckCircle
                                  size={14}
                                  weight="fill"
                                  aria-hidden="true"
                                  className="shrink-0"
                                />
                              }
                            >
                              Terverifikasi
                            </Badge>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>

            {/* Relasi Antar-Tabel */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <GitBranch size={18} weight="regular" aria-hidden="true" className="text-[#007AFF]" />
                  <CardTitle>Relasi Antar-Tabel</CardTitle>
                </div>
                <CardDescription>
                  Kunci relasi yang dijaga AI Agent saat mencatat booking baru.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-3">
                  {relations.map((rel) => (
                    <li
                      key={rel.id}
                      className="rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] p-3"
                    >
                      <p className="break-all font-mono text-xs font-semibold text-[#1D1D1F]">
                        {rel.fromSheet}.{rel.fromColumn}{" "}
                        <span className="text-[#0066D6]">-&gt;</span>{" "}
                        {rel.toSheet}.{rel.toColumn}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">
                        {rel.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Kolom Kanan: Pemetaan Kolom */}
          <div className="lg:col-span-8">
            <Card>
              <CardHeader className="flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <CardTitle>
                    Pemetaan Kolom:{" "}
                    <span className="font-mono text-[#0066D6]">
                      {activeSheet.name}
                    </span>
                  </CardTitle>
                  <CardDescription>{activeSheet.description}</CardDescription>
                </div>

                <div className="w-full sm:w-60 shrink-0">
                  <Select
                    id="schema-sheet-role"
                    label="Peran Sheet"
                    value={sheetRoles[activeSheet.name] ?? (activeSheet.name === activePreset.resourceSheetName ? "master_unit" : activeSheet.name === activePreset.customerSheetName ? "pelanggan" : "transaksi")}
                    onChange={(e) =>
                      setSheetRoles((prev) => ({
                        ...prev,
                        [activeSheet.name]: e.target.value,
                      }))
                    }
                    options={SHEET_ROLE_OPTIONS}
                  />
                </div>
              </CardHeader>

              <CardContent>
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E5EA] text-xs font-semibold text-[#6E6E73]">
                        <th className="pb-2.5 pr-4">Nama Kolom</th>
                        <th className="pb-2.5 pr-4">Tipe Data</th>
                        <th className="pb-2.5 pr-4">Peran</th>
                        <th className="pb-2.5">Contoh Data</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5EA]">
                      {activeSheet.columns.map((col) => {
                        const overrideKey = `${activeSheet.name}.${col.key}`;
                        const currentType = columnTypeOverrides[overrideKey] ?? col.type;
                        const exampleVal = sampleRow[col.key];

                        return (
                          <tr key={col.key}>
                            <td className="py-3 pr-4">
                              <span className="font-mono text-xs font-semibold text-[#1D1D1F]">
                                {col.key}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <div className="relative w-44">
                                <select
                                  aria-label={`Tipe data kolom ${col.key}`}
                                  value={currentType}
                                  onChange={(e) =>
                                    setColumnTypeOverrides((prev) => ({
                                      ...prev,
                                      [overrideKey]: e.target.value as ColumnDataType,
                                    }))
                                  }
                                  className="min-h-[44px] w-full appearance-none rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] pl-3 pr-9 py-2 text-xs font-medium text-[#1D1D1F] hover:border-[#1D1D1F]"
                                >
                                  {DATA_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <CaretDown
                                  size={14}
                                  weight="bold"
                                  aria-hidden="true"
                                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73]"
                                />
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              {col.isPrimaryKey ? (
                                <Badge variant="info" hideDefaultIcon>
                                  Primary Key
                                </Badge>
                              ) : col.isForeignKey ? (
                                <Badge variant="warning" hideDefaultIcon>
                                  Foreign Key
                                </Badge>
                              ) : (
                                <Badge variant="neutral" hideDefaultIcon>
                                  Kolom Data
                                </Badge>
                              )}
                            </td>
                            <td className="py-3 font-mono text-xs text-[#6E6E73]">
                              {exampleVal !== undefined ? String(exampleVal) : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Bilah Aksi Bawah Sticky */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-[#E5E5EA] bg-[#FFFFFF]/95 px-4 py-3.5 sm:-mx-6 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm">
            {pendingCount > 0 ? (
              <>
                <WarningCircle
                  size={18}
                  weight="fill"
                  aria-hidden="true"
                  className="shrink-0 text-[#B25000]"
                />
                <span className="font-medium text-[#1D1D1F]">
                  {pendingCount} sheet (<span className="font-mono">{activePreset.bookingSheetName}</span>) menunggu persetujuan struktur.
                </span>
              </>
            ) : (
              <>
                <CheckCircle
                  size={18}
                  weight="fill"
                  aria-hidden="true"
                  className="shrink-0 text-[#1B7A32]"
                />
                <span className="font-medium text-[#1D1D1F]">
                  Semua 3 sheet sudah terverifikasi dan siap digunakan AI Agent.
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              loading={reanalyzing}
              leftIcon={<ArrowsClockwise size={16} weight="bold" />}
              onClick={handleReanalyze}
            >
              Analisis Ulang Sheet
            </Button>
            <Button variant="primary" onClick={handleApproveSchema}>
              Setujui Struktur Data
            </Button>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
