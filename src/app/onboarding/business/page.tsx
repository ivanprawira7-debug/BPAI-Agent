"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, SignOut, Table } from "@phosphor-icons/react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { getCategoryPreset, type BookingUnitType } from "@/lib/category-presets";

const CATEGORY_OPTIONS = [
  { value: "Rental PlayStation", label: "Rental PlayStation" },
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
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "RN";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  if (name.trim().toLowerCase() === "rental ps nusantara") return "RN";
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export default function BusinessOnboardingPage() {
  const router = useRouter();
  const { applyCategoryPreset, updateBusinessProfile } = useWorkspace();

  const [businessName, setBusinessName] = useState("Rental PS Nusantara");
  const [category, setCategory] = useState("Rental PlayStation");
  const [customBusinessType, setCustomBusinessType] = useState("");
  const [bookingUnit, setBookingUnit] = useState<BookingUnitType>("sesi");
  const [openTime, setOpenTime] = useState("09:00");
  const [closeTime, setCloseTime] = useState("23:00");
  const [timezone, setTimezone] = useState("WIB (UTC+7)");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [customTypeError, setCustomTypeError] = useState<string | undefined>(undefined);

  const isCustomCategory = category === "Usaha Jasa Lainnya";
  const previewPreset = getCategoryPreset(category, customBusinessType, bookingUnit);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let hasError = false;

    if (businessName.trim().length < 2) {
      setNameError("Nama usaha minimal 2 karakter.");
      hasError = true;
    } else {
      setNameError(undefined);
    }

    if (isCustomCategory && customBusinessType.trim().length < 2) {
      setCustomTypeError("Tuliskan jenis usaha spesifik Anda (contoh: Studio Foto).");
      hasError = true;
    } else {
      setCustomTypeError(undefined);
    }

    if (hasError) return;

    const shortZone = timezone.split(" ")[0] || "WIB";

    applyCategoryPreset(category, {
      businessName: businessName.trim(),
      customBusinessType: isCustomCategory ? customBusinessType.trim() : undefined,
      bookingUnit: isCustomCategory ? bookingUnit : previewPreset.unitLabel,
      resetProgress: true,
    });

    updateBusinessProfile({
      name: businessName.trim(),
      initials: computeInitials(businessName),
      category,
      openTime,
      closeTime,
      timezone,
      operatingHours: `${openTime} - ${closeTime} ${shortZone}`,
      description: description.trim() || undefined,
    });

    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      <header className="sticky top-0 z-20 flex h-[64px] items-center justify-between gap-4 border-b border-[#E5E5EA] bg-[#FFFFFF] px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#1D1D1F] text-xs font-bold text-[#FFFFFF]"
          >
            BP
          </span>
          <span className="text-sm font-bold tracking-tight text-[#1D1D1F]">
            BPAI Agent
          </span>
        </Link>

        <ol
          aria-label="Tahap pendaftaran"
          className="hidden items-center gap-3 text-xs font-semibold sm:flex"
        >
          <li className="inline-flex items-center gap-1.5 text-[#1B7A32]">
            <CheckCircle size={16} weight="fill" aria-hidden="true" />
            <span>1. Akun Dibuat</span>
          </li>
          <li aria-hidden="true" className="h-px w-6 bg-[#E5E5EA]" />
          <li className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#E8F2FF] px-2.5 py-1 text-[#0066D6]">
            <span>2. Profil Bisnis</span>
          </li>
        </ol>

        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
        >
          <SignOut size={16} weight="regular" aria-hidden="true" />
          <span>Keluar</span>
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="mb-4 flex items-center gap-2.5 text-xs font-semibold sm:hidden">
          <span className="inline-flex items-center gap-1 text-[#1B7A32]">
            <CheckCircle size={15} weight="fill" aria-hidden="true" />
            <span>1. Akun Dibuat</span>
          </span>
          <span aria-hidden="true" className="text-[#8E8E93]">/</span>
          <span className="rounded-[8px] bg-[#E8F2FF] px-2 py-0.5 text-[#0066D6]">
            2. Profil Bisnis
          </span>
        </div>

        <section className="w-full max-w-[600px] rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-[28px]">
          <h1 className="text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl">
            Lengkapi Profil Bisnis Anda
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73]">
            Kategori usaha akan menyesuaikan template Google Sheets, kolom relasi, dan aturan bawaan AI Agent Anda.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-5">
            <Input
              id="onboarding-business-name"
              label="Nama Usaha"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Contoh: Rental PS Nusantara"
              error={nameError}
              required
            />

            <Select
              id="onboarding-category"
              label="Kategori Usaha"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={CATEGORY_OPTIONS}
              helperText="Menentukan struktur tab spreadsheet dan aturan booking bawaan."
              required
            />

            {/* Field Kondisional khusus Usaha Jasa Lainnya */}
            {isCustomCategory && (
              <div className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-4 sm:grid-cols-2">
                <Input
                  id="onboarding-custom-type"
                  label="Jenis Usaha Spesifik"
                  type="text"
                  value={customBusinessType}
                  onChange={(e) => setCustomBusinessType(e.target.value)}
                  placeholder="Contoh: Studio Foto, Service AC"
                  error={customTypeError}
                  required
                />
                <Select
                  id="onboarding-booking-unit"
                  label="Satuan Booking Utama"
                  value={bookingUnit}
                  onChange={(e) => setBookingUnit(e.target.value as BookingUnitType)}
                  options={BOOKING_UNIT_OPTIONS}
                  required
                />
              </div>
            )}

            {/* Pratinjau Struktur 3 Tab sesuai Kategori */}
            <div className="rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                <Table size={15} weight="regular" aria-hidden="true" className="text-[#007AFF]" />
                <span>Pratinjau 3 tab template: {previewPreset.templateTitle}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  previewPreset.resourceSheetName,
                  previewPreset.customerSheetName,
                  previewPreset.bookingSheetName,
                ].map((tab) => (
                  <span
                    key={tab}
                    className="rounded-[8px] border border-[#E5E5EA] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-medium text-[#1D1D1F]"
                  >
                    {tab}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                id="onboarding-open-time"
                label="Jam Buka"
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                required
              />
              <Input
                id="onboarding-close-time"
                label="Jam Tutup"
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                required
              />
              <Select
                id="onboarding-timezone"
                label="Zona Waktu"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                options={TIMEZONE_OPTIONS}
                required
              />
            </div>

            <Textarea
              id="onboarding-description"
              label="Deskripsi Singkat Usaha (Opsional)"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Melayani booking harian dan per jam melalui Telegram."
            />

            <div className="pt-1">
              <Button type="submit" variant="primary" fullWidth>
                Buat Workspace &amp; Lanjut
              </Button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}