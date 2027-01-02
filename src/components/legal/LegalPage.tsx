import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function LegalPage({ title, intro, children }: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();

  return <main className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
    <header className="border-b border-[#E5E5EA] bg-white">
      <nav aria-label="Navigasi halaman informasi" className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="inline-flex items-center"><BrandLogo variant="dark" size="sm" /></Link>
        <Link href="/" className="text-sm font-semibold text-[#0066D6] hover:underline">Kembali ke Beranda</Link>
      </nav>
    </header>
    <article className="mx-auto max-w-4xl p-4 sm:p-6">
      <div className="rounded-[16px] border border-[#E5E5EA] bg-white p-6 sm:p-10">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-4 text-sm leading-7 text-[#6E6E73]">{intro}</p>
        <div className="mt-8 space-y-8 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_p]:text-sm [&_p]:leading-7 [&_p]:text-[#3A3A3C] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:text-sm [&_ul]:leading-7 [&_ul]:text-[#3A3A3C]">
          {children}
          <section>
            <h2>Kontak</h2>
            {email ? <p>Untuk pertanyaan, permintaan akses, atau penghapusan data, hubungi <a className="font-semibold text-[#0066D6] hover:underline" href={`mailto:${email}`}>{email}</a>.</p>
              : <p>Untuk pertanyaan atau permintaan terkait data, hubungi email dukungan BPAI Agent yang tercantum pada layar persetujuan Google.</p>}
          </section>
        </div>
      </div>
      <nav aria-label="Dokumen lainnya" className="mt-5 flex flex-wrap gap-5 text-sm font-semibold text-[#0066D6]">
        <Link href="/privacy" className="hover:underline">Kebijakan Privasi</Link>
        <Link href="/terms" className="hover:underline">Syarat Layanan</Link>
      </nav>
    </article>
  </main>;
}
