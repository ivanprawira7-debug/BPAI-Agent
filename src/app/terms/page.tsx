import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Syarat Layanan | BPAI Agent",
  description: "Ketentuan penggunaan BPAI Agent untuk Google Sheets, AI Agent, dan bot Telegram.",
};

export default function TermsPage() {
  return <LegalPage title="Syarat Layanan"
    intro="Ketentuan ini berlaku ketika Anda memakai BPAI Agent sebagai pemilik workspace untuk menghubungkan spreadsheet dan menyiapkan bot Telegram.">
    <section>
      <h2>Layanan yang tersedia</h2>
      <p>BPAI Agent membantu pemilik usaha menghubungkan Google Sheets, menganalisis struktur data, mengatur AI Agent, menguji percakapan, dan menjawab pertanyaan pelanggan melalui bot Telegram. Fitur jawaban AI dapat membaca data Sheet yang dipilih. Pencatatan booking otomatis ke Sheet belum aktif pada versi ini.</p>
    </section>
    <section>
      <h2>Tanggung jawab pemilik workspace</h2>
      <ul>
        <li>Gunakan hanya akun, spreadsheet, dan bot yang berhak Anda kelola.</li>
        <li>Pastikan data layanan, harga, dan ketersediaan di spreadsheet akurat serta periksa jawaban AI sebelum mengandalkannya untuk keputusan usaha.</li>
        <li>Berikan pemberitahuan yang sesuai kepada pelanggan bila pesan mereka diproses oleh bot dan model AI.</li>
        <li>Jaga kerahasiaan kredensial akun Google dan token bot Telegram.</li>
      </ul>
    </section>
    <section>
      <h2>Integrasi pihak ketiga</h2>
      <p>Penggunaan Google, Telegram, dan penyedia AI mengikuti ketentuan masing-masing layanan. Jika izin dicabut, token tidak berlaku, kuota habis, atau layanan pihak ketiga terganggu, sebagian fungsi BPAI Agent dapat berhenti sementara.</p>
    </section>
    <section>
      <h2>Batasan AI dan ketersediaan layanan</h2>
      <p>Jawaban AI dapat keliru, tidak lengkap, atau terlambat mengikuti perubahan spreadsheet. Pemilik usaha tetap bertanggung jawab memeriksa informasi sebelum menyampaikannya sebagai kepastian kepada pelanggan. Fitur dan ketentuan layanan dapat diperbarui; perubahan akan ditampilkan pada halaman ini.</p>
    </section>
    <section>
      <h2>Data dan penghentian penggunaan</h2>
      <p>Cara data diakses dan disimpan dijelaskan dalam <Link href="/privacy" className="font-semibold text-[#0066D6] hover:underline">Kebijakan Privasi</Link>. Anda dapat berhenti menggunakan layanan dan memutus integrasi melalui aplikasi. Pemutusan integrasi tidak menghapus file asli di Google Drive.</p>
    </section>
  </LegalPage>;
}
