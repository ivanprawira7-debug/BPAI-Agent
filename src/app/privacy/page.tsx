import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Kebijakan Privasi | BPAI Agent",
  description: "Cara BPAI Agent mengakses, menggunakan, dan menyimpan data akun Google, spreadsheet, dan percakapan.",
};

export default function PrivacyPage() {
  return <LegalPage title="Kebijakan Privasi"
    intro="Kebijakan ini menjelaskan pemrosesan data saat pemilik usaha menggunakan BPAI Agent untuk menghubungkan Google Sheets, mengatur AI Agent, dan mengaktifkan bot Telegram.">
    <section>
      <h2>Data yang kami akses</h2>
      <ul>
        <li>Nama, alamat email, dan pengenal akun Google untuk login dan menghubungkan workspace dengan pemiliknya.</li>
        <li>Spreadsheet yang Anda pilih melalui Google Picker: identitas file, nama tab, kolom, dan isi baris yang diperlukan untuk analisis atau menjawab pertanyaan.</li>
        <li>Profil usaha, aturan AI Agent, status koneksi bot Telegram, serta pesan yang Anda kirim dalam Simulasi Chat.</li>
        <li>Pesan pelanggan yang masuk melalui bot Telegram saat webhook aktif untuk menyiapkan balasan.</li>
      </ul>
    </section>
    <section>
      <h2>Cara data digunakan</h2>
      <p>Akses Google Sheets dibatasi pada file yang Anda pilih dan digunakan untuk membaca struktur, memetakan kolom, serta menjawab pertanyaan tentang layanan, harga, atau ketersediaan. Analisis dapat membaca sampel hingga 50 baris per tab dan mengirimkannya ke ai-service. Sampel data pelanggan disamarkan sebelum ringkasan analisis diteruskan ke model AI.</p>
      <p>Saat percakapan diuji atau bot Telegram menjawab pelanggan, bagian data Sheet yang relevan dan isi pertanyaan dapat diproses oleh ai-service serta penyedia model AI yang dikonfigurasi untuk menghasilkan jawaban. Pada versi saat ini, alur tersebut hanya membaca Sheet; pencatatan booking otomatis ke Sheet belum aktif.</p>
    </section>
    <section>
      <h2>Penyimpanan dan pihak yang terlibat</h2>
      <p>Data akun, profil usaha, pemetaan struktur Sheet, dan status integrasi disimpan di database aplikasi. Riwayat Simulasi Chat disimpan terenkripsi di database. Token akses Google dan token bot Telegram disimpan terenkripsi pada penyimpanan privat server. Pesan Telegram diproses untuk membuat balasan; aplikasi menyimpan pengenal pembaruan dan status pemrosesannya untuk mencegah pemrosesan ganda.</p>
      <p>Data yang diperlukan dapat diteruskan ke Google untuk autentikasi dan akses Sheets, ke Telegram untuk pengiriman balasan, serta ke penyedia AI yang dikonfigurasi untuk analisis dan respons. Infrastruktur hosting dan database yang digunakan pengelola aplikasi juga memproses data untuk menjalankan layanan. BPAI Agent tidak menggunakan data Google untuk iklan atau menjualnya.</p>
    </section>
    <section>
      <h2>Kendali dan penghapusan data</h2>
      <p>Anda dapat memutus koneksi Google Sheets atau Telegram dari halaman integrasi. Memutus koneksi menghapus token aplikasi yang terkait, tetapi tidak menghapus spreadsheet asli dari Google Drive. Tombol Percakapan Baru di Simulasi Chat menghapus riwayat simulasi lama untuk workspace Anda. Metadata dan konfigurasi aplikasi lainnya tidak otomatis terhapus saat koneksi diputus; hubungi pengelola melalui kontak di bawah untuk meminta akses, koreksi, atau penghapusan data tersebut.</p>
    </section>
    <section>
      <h2>Keamanan dan perubahan kebijakan</h2>
      <p>BPAI Agent membatasi akses workspace pada pemilik akun, menggunakan koneksi HTTPS pada lingkungan publik, dan mengenkripsi token serta riwayat Simulasi Chat yang disimpan. Kebijakan ini dapat diperbarui ketika cara kerja layanan berubah; versi terbaru akan tersedia di halaman ini.</p>
      <p>Penggunaan informasi yang diterima dari Google API mengikuti Google API Services User Data Policy, termasuk persyaratan Limited Use.</p>
    </section>
  </LegalPage>;
}
