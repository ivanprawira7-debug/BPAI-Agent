"use client";

import { Toaster } from "sonner";

export function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      duration={3200}
      toastOptions={{
        style: {
          background: "#FFFFFF",
          color: "#1D1D1F",
          border: "1px solid #E5E5EA",
          borderRadius: "12px",
          boxShadow: "0 10px 30px rgba(29, 29, 31, 0.10)",
          fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
          fontSize: "13px",
          fontWeight: 500,
        },
      }}
    />
  );
}