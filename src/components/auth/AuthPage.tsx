import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentOwner } from "@/lib/server/session";
import { AuthSplitCard } from "./AuthSplitCard";

const errors: Record<string, string> = {
  config: "Login Google belum dikonfigurasi. Periksa konfigurasi server.",
  expired: "Sesi masuk sudah kedaluwarsa. Silakan coba lagi.",
  cancelled: "Login dibatalkan. Anda bisa memilih akun Google lagi.",
  unverified: "Google belum memverifikasi identitas akun ini. Pilih akun lain.",
  blocked: "Akun ini tidak aktif. Hubungi pengelola BPAI.",
  conflict: "Email ini sudah terdaftar dengan identitas lain. Pilih akun Google yang terhubung.",
  failed: "Login belum berhasil. Periksa koneksi ke Google dan database, lalu coba lagi.",
};

type Props = {
  mode: "login" | "register";
  searchParams: Promise<{ error?: string }>;
};

async function Account({ mode, searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) {
    const owner = await currentOwner();
    if (owner) redirect(owner.workspace ? "/dashboard" : "/onboarding/business");
  }
  const message = error && Object.hasOwn(errors, error) ? errors[error] : error ? errors.failed : undefined;
  return <AuthSplitCard mode={mode} error={message} />;
}

export function AuthPage(props: Props) {
  return <Suspense fallback={null}><Account {...props} /></Suspense>;
}
