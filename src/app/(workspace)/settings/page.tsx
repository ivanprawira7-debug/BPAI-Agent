"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  CheckCircle,
  FileXls,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { LogoutConfirmation } from "@/components/auth/LogoutConfirmation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { saveWorkspace } from "@/lib/workspace-profile";
import { useWorkspace } from "@/context/WorkspaceContext";
import { getCategoryPreset, type BookingUnitType } from "@/lib/category-presets";

const CATEGORY_OPTIONS = [
  { value: "Rental PlayStation", label: "Rental PlayStation" },
  { value: "Rental Konsol PlayStation", label: "Rental Konsol PlayStation" },
  { value: "Sewa Lapangan & Ruang", label: "Sewa Lapangan & Ruang" },
  { value: "Barbershop & Salon", label: "Barbershop & Salon" },
  { value: "Sewa Kamera & Alat", label: "Sewa Kamera & Alat" },
  { value: "Usaha Jasa Lainnya", label: "Usaha Jasa Lainnya" },
];

const BOOKING_UNIT_OPTIONS: Array<{ value: BookingUnitType; label: string }> = [
  { value: "jam", label: "Per Jam" },
  { value: "hari", label: "Per Hari" },
  { value: "sesi", label: "Per Sesi / Layanan" },
];

const TIMEZONE_OPTIONS = [
  { value: "WIB (UTC+7)", label: "WIB (UTC+7)" },
  { value: "WITA (UTC+8)", label: "WITA (UTC+8)" },
  { value: "WIT (UTC+9)", label: "WIT (UTC+9)" },
];

function computeInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "RN";
  if (trimmed.toLowerCase() === "rental ps nusantara") return "RN";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export default function SettingsPage() {
  const reduced = useReducedMotion();
  const {
    businessProfile,
    sheetsSource,
    isTelegramConnected,
    isBotPublished,
    updateBusinessProfile,
    applyCategoryPreset,
  } = useWorkspace();

  const [name, setName] = useState(businessProfile.name);
  const [category, setCategory] = useState(businessProfile.category);
  const [customBusinessType, setCustomBusinessType] = useState(businessProfile.customBusinessType ?? "");
  const [bookingUnit, setBookingUnit] = useState<BookingUnitType>(businessProfile.bookingUnit ?? "sesi");
  const [openTime, setOpenTime] = useState(businessProfile.openTime ?? "09:00");
  const [closeTime, setCloseTime] = useState(businessProfile.closeTime ?? "23:00");
  const [timezone, setTimezone] = useState(businessProfile.timezone ?? "WIB (UTC+7)");
  const [description, setDescription] = useState(businessProfile.description ?? "");
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [logoutOpen, setLogoutOpen] = useState(false);

  const previewInitials = computeInitials(name);
  const isCustomCategory = category === "Usaha Jasa Lainnya";
  const hasProfileChanges =
    name.trim() !== businessProfile.name ||
    category !== businessProfile.category ||
    (isCustomCategory && (
      customBusinessType.trim() !== (businessProfile.customBusinessType ?? "") ||
      bookingUnit !== (businessProfile.bookingUnit ?? "sesi")
    )) ||
    openTime !== (businessProfile.openTime ?? "09:00") ||
    closeTime !== (businessProfile.closeTime ?? "23:00") ||
    timezone !== (businessProfile.timezone ?? "WIB (UTC+7)") ||
    description.trim() !== (businessProfile.description ?? "");

  function showNotice(text: string) {
    toast.success(text);
    setSavedNotice(text);
    window.setTimeout(() => setSavedNotice(null), 3500);
  }

  async function handleSaveBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setNameError("Nama usaha minimal 2 karakter.");
      return;
    }

    setNameError(undefined);
    const shortZone = timezone.split(" ")[0] || "WIB";

    const isCustom = category === "Usaha Jasa Lainnya";
    const categoryChanged =
      category !== businessProfile.category ||
      (isCustom &&
        (customBusinessType.trim() !== (businessProfile.customBusinessType ?? "") ||
          bookingUnit !== (businessProfile.bookingUnit ?? "sesi")));

    if (saving) return;
    setSaving(true);
    try {
      await saveWorkspace({
        id: businessProfile.id, name, category, timezone, description, bookingUnit,
        customBusinessType,
      });
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "Gagal menyimpan profil.");
      return;
    } finally {
      setSaving(false);
    }

    if (categoryChanged) {
      applyCategoryPreset(category, {
        businessName: name.trim(),
        customBusinessType: isCustom ? customBusinessType.trim() : undefined,
        bookingUnit: isCustom
          ? bookingUnit
          : getCategoryPreset(category).unitLabel,
        resetProgress: false,
      });
    }

    updateBusinessProfile({
      name: name.trim(),
      initials: computeInitials(name),
      category,
      customBusinessType: isCustom ? customBusinessType.trim() : undefined,
      bookingUnit: isCustom ? bookingUnit : getCategoryPreset(category).unitLabel,
      openTime,
      closeTime,
      timezone,
      operatingHours: `${openTime} - ${closeTime} ${shortZone}`,
      description: description.trim(),
    });
    setName(name.trim());
    setDescription(description.trim());
    if (isCustom) setCustomBusinessType(customBusinessType.trim());

    showNotice(
      categoryChanged
        ? "Profil bisnis dan template struktur Google Sheets diperbarui sesuai kategori."
        : "Perubahan profil bisnis berhasil disimpan."
    );
  }

  function handleCancelBusiness() {
    setName(businessProfile.name);
    setCategory(businessProfile.category);
    setCustomBusinessType(businessProfile.customBusinessType ?? "");
    setBookingUnit(businessProfile.bookingUnit ?? "sesi");
    setOpenTime(businessProfile.openTime ?? "09:00");
    setCloseTime(businessProfile.closeTime ?? "23:00");
    setTimezone(businessProfile.timezone ?? "WIB (UTC+7)");
    setDescription(businessProfile.description ?? "");
    setNameError(undefined);
  }


  return (
    <DashboardShell title="Pengaturan">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {savedNotice && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-[12px] border border-[#CBEAD2] bg-[#EBF7EE] px-4 py-3 text-sm font-medium text-[#1B7A32]"
          >
            <CheckCircle size={18} weight="fill" aria-hidden="true" className="shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* Layout 2 Kolom (Kiri 64% / Kanan 36%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,64fr)_minmax(0,36fr)] lg:items-start">
          {/* Kolom Kiri */}
          <div className="flex flex-col gap-5">
            {/* Kiri Atas: Profil Bisnis */}
            <Card>
              <CardHeader>
                <CardTitle>Profil Bisnis</CardTitle>
                <CardDescription>
                  Perubahan nama usaha dan jam operasional langsung tampil di topbar, dashboard, dan respons bot Telegram.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleSaveBusiness} noValidate className="flex flex-col gap-5">
                  <div className="flex items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1D1D1F] text-sm font-bold text-[#FFFFFF]"
                    >
                      {previewInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                        {name.trim() || "Nama Usaha"}
                      </p>
                      <p className="text-xs text-[#6E6E73]">
                        Inisial workspace otomatis dibuat dari nama usaha.
                      </p>
                    </div>
                  </div>

                  <Input
                    id="settings-business-name"
                    label="Nama Usaha"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={nameError}
                    required
                  />

                  <Select
                    id="settings-business-category"
                    label="Kategori Usaha"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    options={CATEGORY_OPTIONS}
                    helperText="Mengubah kategori akan menyesuaikan template tab spreadsheet dan aturan bawaan AI Agent."
                    required
                  />

                  <AnimatePresence initial={false}>
                  {category === "Usaha Jasa Lainnya" && (
                    <motion.div
                      initial={{ opacity: 0, y: reduced ? 0 : -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: reduced ? 0 : -4 }}
                      transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-4 sm:grid-cols-2"
                    >
                      <Input
                        id="settings-custom-type"
                        label="Jenis Usaha Spesifik"
                        value={customBusinessType}
                        onChange={(e) => setCustomBusinessType(e.target.value)}
                        placeholder="Contoh: Studio Foto, Service AC"
                      />
                      <Select
                        id="settings-booking-unit"
                        label="Satuan Booking Utama"
                        value={bookingUnit}
                        onChange={(e) => setBookingUnit(e.target.value as BookingUnitType)}
                        options={BOOKING_UNIT_OPTIONS}
                      />
                    </motion.div>
                  )}
                  </AnimatePresence>

                  <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                    <Input
                      id="settings-open-time"
                      label="Jam Buka"
                      type="time"
                      className="min-w-0 max-w-full"
                      value={openTime}
                      onChange={(e) => setOpenTime(e.target.value)}
                      required
                    />
                    <Input
                      id="settings-close-time"
                      label="Jam Tutup"
                      type="time"
                      className="min-w-0 max-w-full"
                      value={closeTime}
                      onChange={(e) => setCloseTime(e.target.value)}
                      required
                    />
                    <Select
                      id="settings-timezone"
                      label="Zona Waktu"
                      className="min-w-0 max-w-full"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      options={TIMEZONE_OPTIONS}
                      required
                    />
                  </div>

                  <Textarea
                    id="settings-description"
                    label="Deskripsi Singkat Usaha"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />

                  {(hasProfileChanges || saving) && <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5E5EA] pt-4">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleCancelBusiness}
                    >
                      Batal
                    </Button>
                    <Button type="submit" variant="primary" loading={saving}>
                      Simpan Perubahan
                    </Button>
                  </div>}
                </form>
              </CardContent>
            </Card>

          </div>

          {/* Kolom Kanan */}
          <div className="flex flex-col gap-5">
            {/* Kanan Atas: Ringkasan Integrasi */}
            <Card>
              <CardHeader>
                <CardTitle>Ringkasan Integrasi</CardTitle>
                <CardDescription>
                  Akses cepat ke seluruh koneksi aktif workspace.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-[#E5E5EA]">
                <div className="flex items-center justify-between gap-3 pb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileXls size={20} weight="regular" aria-hidden="true" className="shrink-0 text-[#007AFF]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                        Google Sheets
                      </p>
                      <p className="text-xs text-[#6E6E73]">
                        {sheetsSource.file?.title ?? (sheetsSource.connected ? "Akun terhubung, pilih file" : "Belum terhubung")}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/integrations/sheets"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    Kelola
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PaperPlaneTilt size={20} weight="regular" aria-hidden="true" className="shrink-0 text-[#007AFF]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                        Telegram Bot
                      </p>
                      <p className="text-xs text-[#6E6E73]">
                        {isBotPublished
                          ? "Bot Aktif"
                          : isTelegramConnected
                          ? "Token Terverifikasi"
                          : "Belum terhubung"}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/integrations/telegram"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    Kelola
                  </Link>
                </div>

              </CardContent>
            </Card>

            {/* Kanan Bawah: Akun Pengelola */}
            <Card>
              <CardHeader>
                <CardTitle>Akun Pengelola</CardTitle>
                <CardDescription>
                  Detail akun pemilik workspace BPAI Agent.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Input
                  id="settings-owner-name"
                  label="Nama Pengelola"
                  value={businessProfile.ownerName ?? ""}
                  readOnly
                />

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="settings-owner-email"
                      className="text-sm font-medium text-[#1D1D1F]"
                    >
                      Alamat Email
                    </label>
                    <Badge variant="success">Terverifikasi</Badge>
                  </div>
                  <input
                    id="settings-owner-email"
                    type="email"
                    value={businessProfile.ownerEmail ?? ""}
                    readOnly
                    disabled
                    className="min-h-[44px] w-full rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-sm text-[#6E6E73]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
                  <div>
                    <p className="text-sm font-medium text-[#1D1D1F]">Akun Google</p>
                    <p className="text-xs text-[#6E6E73]">Kelola keamanan akun melalui Google.</p>
                  </div>
                  <Button type="button" variant="secondary" onClick={() => setLogoutOpen(true)}>Keluar</Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <LogoutConfirmation open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </DashboardShell>
  );
}
