import type { Metadata } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppToaster } from "@/components/ui/AppToaster";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BPAI Agent | Platform Bot Booking Telegram Berbasis Google Sheets",
  description:
    "Platform pembuat chatbot booking Telegram otomatis berbasis Google Sheets untuk UMKM Indonesia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable} scroll-smooth`}
    >
      <body className="min-h-full bg-[#FFFFFF] text-[#1D1D1F] antialiased">
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
