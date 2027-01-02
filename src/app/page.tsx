import { Suspense } from "react";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingMotionWrapper } from "@/components/landing/LandingMotionWrapper";
import { LandingSections } from "@/components/landing/LandingSections";

const loginErrors: Record<string, string> = {
  config: "Login Google belum dikonfigurasi. Periksa konfigurasi server.",
  expired: "Sesi masuk sudah kedaluwarsa. Silakan coba lagi.",
  cancelled: "Login dibatalkan. Anda bisa memilih akun Google lagi.",
  google: "Login Google belum berhasil. Silakan coba lagi.",
  unverified: "Google belum memverifikasi identitas akun ini. Pilih akun lain.",
  blocked: "Akun ini tidak aktif. Hubungi pengelola BPAI.",
  conflict: "Email ini sudah terdaftar dengan identitas lain. Pilih akun Google yang terhubung.",
  failed: "Login belum berhasil. Periksa koneksi ke Google dan database, lalu coba lagi.",
};

async function LoginError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p role="alert" className="mx-auto max-w-6xl px-4 py-3 text-sm text-[#B42318] sm:px-6">
    {loginErrors[error] ?? loginErrors.failed}
  </p>;
}

export default function HomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main className="min-h-screen bg-[#FFFFFF] text-[#1D1D1F]">
      <Suspense fallback={null}><LoginError searchParams={searchParams} /></Suspense>
      <LandingMotionWrapper>
        <LandingHero />
        <LandingSections />
      </LandingMotionWrapper>
    </main>
  );
}
