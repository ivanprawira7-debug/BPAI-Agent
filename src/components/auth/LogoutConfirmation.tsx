"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";

export function LogoutConfirmation({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1D1D1F]/40 p-4"
    role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title" onClick={onClose}>
    <div className="w-full max-w-md rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 shadow-sm"
      onClick={event => event.stopPropagation()}>
      <h2 id="logout-confirm-title" className="text-lg font-bold text-[#1D1D1F]">Keluar dari BPAI Agent?</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
        Sesi Anda akan diakhiri dan Anda akan kembali ke halaman utama. Konfigurasi usaha tetap tersimpan.
      </p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <Button ref={cancelRef} type="button" variant="secondary" onClick={onClose}>Batal</Button>
        <form action="/api/auth/logout" method="post">
          <Button type="submit" variant="danger">Ya, Keluar</Button>
        </form>
      </div>
    </div>
  </div>;
}
