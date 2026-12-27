# MySQL BPAI Agent · satu pemilik per usaha

Gunakan MySQL 8.0.16+ dan Node.js 24. Skema mencakup 29 tabel aplikasi versi 3. Data unit, tarif, pelanggan dan pesanan tetap berada di Google Sheets.

## Instalasi awal di Windows

Dari root proyek jalankan `npm.cmd ci` setelah clone. Siapkan database kosong dan akun MySQL yang memiliki izin migrasi pada database itu. Contoh di MySQL Workbench:

```sql
CREATE DATABASE bpai_agent CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
```

Di PowerShell, salin templat jika belum ada file lokal. Jika sudah punya .env, tambahkan DATABASE_URL secara manual.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Sesuaikan pengguna, sandi, port dan nama database. Gunakan percent-encoding pada karakter khusus di nama pengguna dan sandi. Contohnya, @ menjadi %40. Prisma CLI membaca .env di root melalui prisma.config.ts. Simpan kredensial hanya di server.

```dotenv
DATABASE_URL="mysql://bpai_user:GANTI_PASSWORD@127.0.0.1:3306/bpai_agent"
```

```powershell
npm.cmd run db:validate
npm.cmd run db:deploy
npm.cmd run db:status
npm.cmd run db:generate
```

Hasil awal adalah 29 tabel aplikasi dan satu tabel riwayat _prisma_migrations. Perintah deploy berikutnya menerapkan migrasi yang belum tercatat. Prisma Client dihasilkan di src/generated/prisma. Login dashboard dan operasi data memerlukan kode aplikasi serta adapter runtime MySQL tersendiri.

## Database yang sudah berisi tabel

Jika skrip BPAI-sheets-v3-owner.sql sudah pernah dijalankan, bandingkan dahulu database tujuan dengan skema menggunakan perintah berikut.

```powershell
npx.cmd prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```

Hanya untuk database yang sudah dibuat persis dari SQL v3 dan belum memiliki riwayat Prisma, periksa juga CHECK, kolasi, ON UPDATE dan kolom GENERATED lewat SHOW CREATE TABLE. Jika sesuai dan tidak ada selisih, catat migrasi awal sebagai sudah diterapkan.

```powershell
npx.cmd prisma migrate resolve --applied 20261227000000_init_owner
npm.cmd run db:status
```

Jika masih menggunakan v1 atau v2, siapkan pemindahan data terpisah. Migrasi awal ini membuat tabel baru. Hindari menjalankan SQL v3 secara manual setelah deploy. Gunakan migrasi SQL agar CHECK, kolom terhitung, kolasi per kolom, dan ON UPDATE tetap terpasang. Periksa SQL untuk perubahan berikutnya sebelum melakukan deploy.