# BPAI Agent

BPAI Agent adalah prototipe aplikasi web untuk membantu pemilik UMKM merancang dan menguji bot pemesanan Telegram dengan Google Sheets sebagai sumber data. Pemilik usaha dapat mencoba alur pelanggan dari menanyakan ketersediaan sampai membuat atau membatalkan pesanan, lalu melihat dampaknya pada tabel dan riwayat aktivitas.

**Tahap 1 di branch integrasi-backend** menghubungkan halaman Simulasi Chat ke FastAPI. Python menjalankan aturan demo lokal dengan LLM_PROVIDER=mock. Browser menyimpan transaksi. Login Google, sesi, dan profil bisnis menggunakan MySQL. Google Sheets memakai akun pemilik dan file dari Google Picker. Telegram, publikasi bot dan booking simulator masih berupa simulasi.

## Menjalankan kedua layanan di Windows

Gunakan Node.js 24, npm dan Python 3.11+. Dari folder utama di PowerShell, jalankan instalasi berikut satu kali. Jika python menunjuk ke 3.10, gunakan jalur Python 3.13 seperti di bawah ini.

```powershell
npm.cmd ci
npm.cmd run db:generate
& "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe" -m venv ai-service\.venv
ai-service\.venv\Scripts\python.exe -m pip install -e "./ai-service[dev]"
```

### Login Google

Untuk branding OAuth publik, isi `NEXT_PUBLIC_SUPPORT_EMAIL` dengan alamat dukungan yang menerima pertanyaan pengguna. Setelah domain HTTPS siap, gunakan `https://domain-anda.com/privacy` sebagai **Application privacy policy link** dan `https://domain-anda.com/terms` sebagai **Application terms of service link**. Kedua halaman dapat dibuka tanpa login dan ditautkan dari footer halaman utama. Tinjau isi kebijakan agar sesuai dengan praktik operasional dan penyedia layanan yang Anda pilih sebelum diajukan ke Google.

1. Siapkan [MySQL dengan Prisma](prisma/README.md) dan pastikan `npm.cmd run db:status` menunjukkan migrasi lengkap.
2. Buat OAuth Client jenis **Web application** di Google Auth Platform. Daftarkan `http://localhost:3000/api/auth/callback/google` di **Authorized redirect URIs**. Jika aplikasi masih dalam pengujian, pastikan akun pemilik diizinkan pada Audience.
3. Isi DATABASE_URL, GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di .env pada root. APP_URL bawaan http://localhost:3000. Jika domain berubah, sesuaikan APP_URL dan callback Google. Gunakan HTTPS untuk produksi.
4. Jalankan `npm.cmd run dev` dari root. Buka [halaman utama](http://localhost:3000/) dan pilih **Masuk** atau **Mulai Gratis** untuk langsung menuju login Google. Akun dibuat otomatis. Lengkapi profil usaha, cek email di Pengaturan, lalu keluar dan masuk kembali. Sesi berlaku tujuh hari atau sampai logout. Login hanya meminta openid, email dan profile.
5. Setelah login, buka [Simulasi Chat](http://localhost:3000/simulator). Periksa [health](http://127.0.0.1:8001/health) dan [Swagger UI](http://127.0.0.1:8001/docs) jika perlu. Ctrl+C menghentikan kedua layanan. Mulai ulang setelah mengubah kode Python atau .env.

### Google Sheets milik pemilik

- Gunakan proyek OAuth yang sama dengan login. Aktifkan Google Sheets API dan Google Picker API. Daftarkan origin JavaScript situs (contoh `http://localhost:3000`). Koneksi memakai callback login yang sudah terdaftar, yaitu `/api/auth/callback/google`. Akun Google harus sama dengan identitas login.
- Buka [Integrasi Google Sheets](http://localhost:3000/integrations/sheets), tekan **Hubungkan Google Sheets**, setujui akses, lalu tekan **Pilih Google Sheets**. Izin drive.file berlaku untuk file yang dipilih atau dibuat lewat aplikasi. Pratinjau membaca metadata dan baris pertama setiap tab. Gunakan **Baca Ulang** setelah mengubah judul kolom. Pilih Ganti Spreadsheet untuk mengganti file aktif.
- Di [Struktur Data](http://localhost:3000/schema/default), tekan **Analisis Struktur Sheet**. Next.js membaca maksimal 50 baris sampel per tab dan mengirimnya hanya ke Python AI Service melalui server. Python membuat profil, menyamarkan contoh data pelanggan sebelum mengirim ringkasannya ke Gemini, lalu mengembalikan usulan pemetaan. Hasil disimpan sebagai draft di MySQL (`schema_versions`, `worksheets`, `sheet_columns`, `sheet_relationships`). Owner dapat mengubah peran tab, makna kolom dan tipe data, lalu menyetujui. Persetujuan memeriksa ulang hash struktur Sheet. Analisis dan persetujuan tidak menulis ke Google Sheet; izin tulis per kolom tetap nonaktif.
- Progres **Status Bot** membaca persetujuan skema dari MySQL untuk spreadsheet aktif. Sesudah disetujui, langkah Review Struktur Data bertambah menjadi selesai (2/4 bila Sheets sudah terhubung). Label bot tetap Draft sampai integrasi agen dan Telegram benar-benar siap.
- Di [AI Agent](http://localhost:3000/agents/default), owner memilih nama, gaya bahasa, pesan sapaan, aturan, dan kemampuan baca yang didukung skema approved. Next.js mengirim konfigurasi ke `/ai/v1/compile-agent`, lalu menyimpan versi hasil kompilasi dan tool binding di `agent_versions` dan `agent_tools`. Progres menjadi 3/4 setelah versi berstatus compiled tersimpan. Buka [Simulasi Chat](http://localhost:3000/simulator) dan pilih **Google Sheet asli** untuk uji chat dengan Gemini melalui ai-service (`dry_run=true`, hanya tool baca). Pesan user dan AI pada mode ini disimpan terenkripsi di MySQL (`conversations`, `messages`) dan dimuat kembali saat halaman dibuka. **Percakapan Baru** menutup sesi aktif tanpa menghapus pesan lama; hingga 10 sesi lama dapat dibuka dari **Riwayat percakapan tersimpan**. Mode **Demo lokal** tetap memakai data contoh di browser. Tidak ada penulisan booking pada tahap ini.
- Nomor proyek diambil dari awalan numerik GOOGLE_CLIENT_ID. Jika perlu, tentukan NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER. Untuk konfigurasi Google Picker sesuai [panduan Google](https://developers.google.com/workspace/drive/picker/guides/overview), gunakan NEXT_PUBLIC_GOOGLE_PICKER_API_KEY. Batasi key browser ke Google Picker API dan origin HTTP/HTTPS BPAI. Client secret tetap di server. Bila browser menolak Picker tanpa key, buat browser key dari proyek yang sama dan restart Next.js.
- MySQL menyimpan referensi koneksi dan file per workspace. Refresh token tersimpan terenkripsi dengan AES-256-GCM di direktori privat `.bpai-private` yang diabaikan Git. Mode development membuat kunci lokal otomatis. Untuk produksi, gunakan GOOGLE_TOKEN_ENCRYPTION_KEY berupa 32 byte acak dalam Base64 dan volume privat persisten yang tersedia pada semua instance Next.js. Jangan letakkan direktori tersebut di public atau membagikannya. Jika token hilang, lakukan Perbarui Izin.
- **Putuskan Koneksi** menghapus token tersimpan BPAI dan menonaktifkan file yang dipilih. File asli tetap berada di Google. Untuk menghapus grant Google secara menyeluruh gunakan [izin akun Google](https://myaccount.google.com/connections). Penghapusan menyeluruh dapat memengaruhi koneksi lain dari aplikasi yang sama.
- Uji pada spreadsheet dengan beberapa tab, termasuk tab kosong. Periksa hasil pratinjau dan muat ulang halaman, lalu coba login kembali. Coba batalkan Picker dan pastikan pilihan lama bertahan. Status Google aktif disimpan di server. Kedua mode Simulasi Chat tidak menulis ke file operasional.

### Koneksi bot Telegram

#### Mengelola spreadsheet lewat chat owner

Setelah bot aktif, tautkan akun Telegram pribadi melalui **Akses Owner melalui Telegram (/admin)** di halaman integrasi. Akun yang terverifikasi dapat menanyakan isi seluruh tab yang disetujui serta meminta penambahan, perubahan, atau penghapusan satu baris. Contoh: `Tambahkan pengeluaran listrik Rp150.000 tanggal 5 Januari ke tab Pengeluaran` atau `Ubah status pesanan dengan kode ABC-123 menjadi selesai`.

AI hanya menyusun usulan berdasarkan nama tab dan kolom pada struktur yang disetujui. Saat menambah data, server menyisipkan satu baris tepat di bawah header sehingga baris lama bergeser turun. Booking baru dari pelanggan Telegram menggunakan aturan posisi baris yang sama. Jika tab memiliki kolom ID, server membuat ID otomatis mengikuti pola ID yang seragam (angka atau awalan dengan angka); bila tidak ada pola, dipakai UUID. ID baru ditampilkan dalam pratinjau. Server memeriksa kolom dan baris target, lalu mengirim pratinjau ke chat owner. Balas **YA** untuk menyimpan atau **TIDAK** untuk membatalkan dalam 10 menit. Pesan lain membatalkan usulan yang tertunda. Ubah/hapus memerlukan nilai identitas yang cocok dengan tepat satu baris; kolom rumus dan ID utama tidak dapat diubah. Booking yang dicatat mesin BPAI tetap diputuskan melalui tombol **Setujui/Tolak** agar MySQL dan Sheet sinkron. Rencana perubahan disimpan terenkripsi di MySQL dan setelah konfirmasi struktur serta isi baris diperiksa ulang. Jika respons Google Sheets tidak jelas, periksa baris langsung di Sheet sebelum mengulang.

Fitur ini menambah tabel `telegram_owner_sheet_changes`. Setelah mengambil perubahan, jalankan `npm.cmd run db:deploy` dan `npm.cmd run db:generate`, lalu mulai ulang web dan AI Service.

1. Buka [@BotFather](https://t.me/BotFather), kirim `/newbot`, isi nama dan username unik berakhiran `bot`, lalu salin token yang diberikan.
2. Buka `/integrations/telegram`, tempel token, dan pilih **Verifikasi dan hubungkan**. Server memanggil Telegram `getMe`, lalu menampilkan identitas bot yang sebenarnya. Token disimpan terenkripsi di `.bpai-private`, terikat pada workspace, dan tidak dikirim kembali ke browser. Tidak perlu menambahkan token ke `.env`.
3. Untuk menerima pesan, siapkan URL HTTPS publik (misalnya tunnel untuk demo), isi `APP_URL` dengan URL tersebut, daftarkan callback Google `APP_URL/api/auth/callback/google` di Google Cloud, lalu mulai ulang aplikasi dan login melalui URL publik. Di halaman Telegram pilih **Aktifkan penerimaan pesan**. BPAI memasang webhook dengan secret Telegram dan perintah `/start`, `/layanan`, `/harga`, `/tersedia`. Jika URL tunnel berubah, nonaktifkan lalu aktifkan kembali webhook dengan `APP_URL` baru.
4. Uji lewat chat pribadi bot. Pertanyaan layanan, harga, dan ketersediaan diteruskan ke AI Agent yang membaca Sheet aktif. Owner yang sudah ditautkan melalui `/admin` dapat meminta perubahan data dengan pratinjau dan konfirmasi. Gunakan **Nonaktifkan penerimaan pesan** untuk menghentikan webhook, atau **Putuskan koneksi** untuk menghapus token dari BPAI.

Jalankan `npm.cmd run db:deploy` dan `npm.cmd run db:generate` setelah mengambil perubahan ini. Produksi memerlukan `GOOGLE_TOKEN_ENCRYPTION_KEY` 32 byte Base64 dan penyimpanan privat persisten untuk berkas token Telegram maupun Google.

### Alur pesan

1. Browser mengirim pesan, maksimal 30 pesan sebelumnya, instruksi, fitur aktif, data unit dan ringkasan booking tanpa identitas pelanggan ke POST /api/chat.
2. Server Next.js di src/app/api/chat/route.ts membentuk permintaan dan menambahkan X-Internal-Service-Key untuk POST /ai/v1/chat/turn. Selama demo, rute meneruskan snapshot lokal tanpa token Google.
3. FastAPI memeriksa kunci dan menjalankan ai-service/app/demo.py untuk permintaan demo. Aturan Python memeriksa fitur aktif, durasi, tarif dan status unit. Mode mock tidak menafsirkan instruksi bebas atau menghubungi penyedia model eksternal.
4. Browser menerapkan hasil ke WorkspaceContext dan memperbarui tabel serta log. dry_run pada log berarti Python tidak menulis ke Google Sheets. Jika Python mati, pesan gagal muncul tanpa transaksi lokal baru.

Untuk menjalankan layanan secara terpisah di Windows, gunakan `npm.cmd run dev:ai` dan `npm.cmd run dev:web` di dua terminal setelah mengatur kunci yang sama. Jalankan pengujian dari root dengan `ai-service\.venv\Scripts\python.exe -m pytest ai-service/tests -q` dan `node_modules\.bin\tsc.cmd --noEmit`.

### Layanan Python lainnya

Layanan juga menyediakan endpoint untuk analisis tabel, deteksi perubahan struktur, kompilasi agen dan evaluasi. Lihat [kontrak integrasi](ai-service/docs/FULLSTACK_CONTRACT.md) dan [panduan Python](ai-service/README.md). Analisis, persetujuan skema, dan kompilasi agen baca saja sudah terhubung ke UI. Telegram, booking asli, dan simulator utama masih terpisah dari alur produksi.

## Alur pemilik usaha

1. **Masuk atau daftar** — Tombol di halaman utama membuka login Google. Pengguna tanpa profil usaha diarahkan ke /onboarding/business, pemilik dengan profil aktif menuju /dashboard. Logout kembali ke halaman utama.
2. **Buat profil** — Di /onboarding/business, isi nama, kategori, satuan pemesanan dan zona waktu. Pilihan kategori mencakup rental PlayStation, lapangan atau ruang, barbershop atau salon, kamera atau alat, dan jasa lainnya. Kategori menentukan istilah tabel, awalan kode booking dan contoh yang ditampilkan.
3. **Pilih sumber data** — Di /integrations/sheets, setujui akses akun pemilik lalu pilih satu spreadsheet dengan Google Picker. Aplikasi membaca nama tab dan header dari baris pertama.
4. **Analisis dan tinjau kolom** — Di /schema/default analisis spreadsheet nyata, periksa dan koreksi pemetaan AI, lalu setujui draft skema.
5. **Atur agen** — Di /agents/default simpan konfigurasi agen berbasis skema approved, lalu uji pertanyaan ketersediaan terhadap Google Sheet asli. Halaman /simulator masih memakai data contoh di browser.
6. **Coba publikasi** — Di /integrations/telegram, gunakan data uji untuk mencoba verifikasi dan publikasi. Status publikasi ditampilkan di aplikasi. Tautan t.me membuka Telegram sesuai nama bot yang dimasukkan. Publikasi lokal belum mendaftarkan webhook Telegram.
7. **Pantau hasil** — Kembali ke /dashboard untuk melihat progres konfigurasi, aktivitas dan notifikasi. Gunakan /settings untuk mengubah profil, memutus integrasi demo atau mengatur ulang ruang kerja.

## Mencoba satu transaksi

Pilih kategori Rental PlayStation dan buka [Simulasi Chat](http://localhost:3000/simulator). Perhatikan balasan, detail operasi (trace) dan tabel di samping percakapan.

| Pesan contoh | Cara simulator memprosesnya | Hasil yang dapat diperiksa |
| --- | --- | --- |
| Berapa tarif sewa PS5? | Memeriksa unit tersedia tanpa booking aktif | Kode unit dan tarif |
| Booking PS5 2 jam | Memilih PS5 yang tersedia | Kode baru, status Aktif, unit Disewa dan biaya sesuai tarif |
| Batalkan SW-004 | Memeriksa kode aktif yang ditulis pengguna. Ganti SW-004 dengan kode balasan sebelumnya | Status Dibatalkan dan unit tersedia lagi |

Mode demo mengenali perintah langsung seperti Booking, Pesan dan Sewa dengan durasi sesuai kategori. Gunakan nama Pelanggan Demo, waktu bawaan pukul 19.00 dan tanggal lokal hari ini. Kata “besok” menggeser tanggal satu hari. Booking aktif memblokir unit sampai dibatalkan, termasuk untuk tanggal berbeda. Demo ini belum menghitung slot jadwal lintas tanggal.

Sistem mencari pelanggan berdasarkan nama tanpa membedakan huruf besar dan kecil. Jika belum ada, sistem menambahkan pelanggan. Kode transaksi memakai awalan kategori dan jumlah transaksi ditambah satu. Total biaya dihitung dari tarif unit dikali durasi. Misalnya, tarif Rp15.000 per jam selama tiga jam menghasilkan Rp45.000.

## Cara data disimpan

Identitas Google, pemilik dan profil inti disimpan di MySQL. Data demo dan jam operasional disimpan terpisah untuk setiap workspace di browser. Perubahan demo disimpan di browser dan disinkronkan antartab pada alamat situs yang sama.

Profil, konfigurasi, status integrasi, unit, pelanggan, transaksi, aktivitas, dan notifikasi dapat bertahan setelah halaman dimuat ulang. Riwayat uji baca Sheet asli tersimpan terenkripsi di MySQL; pesan dan trace demo lokal tetap berada di browser. Mereset percakapan berbeda dari mereset seluruh ruang kerja. Gunakan reset demo di pengaturan untuk kembali ke data awal. Browser lain atau port berbeda memiliki penyimpanan demo yang terpisah.

## Konfigurasi lingkungan

Login memerlukan kredensial Google dan MySQL di .env. Simulator menggunakan mock secara bawaan. Untuk mengatur nilainya sendiri, salin .env.example ke .env.local di samping package.json jika file lokal belum ada.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

| Variabel | Nilai bawaan | Fungsi |
| --- | --- | --- |
| NEXT_PUBLIC_USE_MOCK | true | Nilai false mengaktifkan klien HTTP lama untuk API yang belum dihubungkan ke UI. |
| NEXT_PUBLIC_API_URL | http://localhost:4000/api | Alamat dasar backend yang diakses browser. Sesuaikan jika backend tersedia. |

Mulai ulang server setelah mengubah .env.local. Nilai NEXT_PUBLIC terlihat di browser. Gunakan data uji dan simpan token rahasia di backend.

Simulator selalu memanggil /api/chat. AI_SERVICE_URL bawaan http://127.0.0.1:8001. npm run dev menghasilkan INTERNAL_SERVICE_KEY acak bersama saat startup jika kosong. Jika menjalankan layanan terpisah, atur kunci privat yang sama minimal 16 karakter di .env.local dan ai-service/.env. Analisis nyata menggunakan provider dari ai-service/.env; untuk Gemini isi `LLM_PROVIDER=gemini`, `LLM_DEFAULT_MODEL=gemini-3.5-flash-lite`, dan `GEMINI_API_KEY`. Google OAuth login dan kunci Gemini adalah kredensial terpisah.

## API lain

Alamat port 4000 mengacu pada API perantara lama yang belum tersedia di branch ini. Kontrak dan autentikasi FastAPI di port 8001 berbeda. Simpan INTERNAL_SERVICE_KEY di sisi server. Halaman pengelolaan API Key telah dihapus dari UI.

Fungsi lain yang sudah didefinisikan di klien lama untuk pengembangan backend berikutnya meliputi GET /workspace/overview, GET /sheets/schema, POST /sheets/schema/approve, dan PUT /agents/{id}. Semua jalur relatif terhadap NEXT_PUBLIC_API_URL.

## Panduan kode

| Lokasi | Tanggung jawab |
| --- | --- |
| src/app | Rute Next.js, formulir dan interaksi tiap halaman |
| src/app/simulator/page.tsx | Pemilihan tindakan dari pesan, respons dan trace |
| src/context/WorkspaceContext.tsx | Penyimpanan browser, perubahan status unit dan transaksi |
| src/lib/category-presets.ts | Istilah dan contoh per kategori bisnis |
| src/lib/mock-data.ts | Tipe data, data awal dan skenario contoh |
| src/components | Navigasi dashboard, formulir autentikasi, halaman pemasaran dan komponen UI |

Proyek menggunakan Next.js 16, React 19, TypeScript dan Tailwind CSS 4. Jalankan `npm.cmd run lint` untuk pemeriksaan ESLint, `npm.cmd run build` untuk membuat build produksi dan `npm.cmd start` untuk menjalankan hasil build.
