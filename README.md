# Beruang — Berkas Antar Ruangan

Aplikasi chat berbasis ruangan untuk tim, pengganti Pidgin, dengan berbagi file
sebagai fitur utama: kirim file ke ruangan, lalu teruskan ke ruangan lain
**tanpa upload ulang**. Nama kode internal: `rakit`.

## Stack

| Lapisan | Pilihan |
| --- | --- |
| App | Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind CSS 4 |
| Database | Neon Postgres + Drizzle ORM (Postgres lokal untuk development) |
| Auth | Better Auth (username + kata sandi, akun dibuat admin) |
| File | Google Drive admin (OAuth `drive.file`) atau Vercel Blob **privat**; unduhan selalu lewat cek akses ruangan |
| Realtime | Ably (pub/sub + presence status online) di balik `src/server/realtime.ts`; tanpa kunci Ably app memakai polling |
| Notifikasi | Web Push (VAPID) lewat service worker `public/sw.js` |
| Error | Sentry (opsional, aktif bila DSN diisi) |
| UI | Desktop-first, panduan desain Impeccable (`.claude/skills/impeccable`), animasi dengan `motion` |

## Menjalankan secara lokal

```bash
pnpm install
cp .env.example .env.local      # cukup isi DATABASE_URL
pnpm db:migrate                 # buat tabel (juga otomatis saat pnpm build)
pnpm dev                        # buka /setup untuk membuat admin pertama
```

`DATABASE_URL` yang menunjuk ke `localhost` otomatis memakai driver `pg`
biasa, jadi Postgres lokal bisa dipakai tanpa Neon. Upload file butuh
`BLOB_READ_WRITE_TOKEN` dari store Vercel Blob **privat**.

## Deploy ke Vercel

Yang wajib hanya **`DATABASE_URL`**.

1. Di [console.neon.tech](https://console.neon.tech), buat project, lalu klik **Connect** dan salin connection string-nya.
2. Di Vercel → project → **Settings → Environment Variables**, tambahkan `DATABASE_URL` dengan nilai tadi.
   (Atau pasang integrasi Neon dari Marketplace; variabelnya terisi sendiri.)
3. Penyimpanan file: hubungkan **Google Drive** (lihat bagian di bawah), atau di Vercel → **Storage** buat store
   **Blob** dengan akses *private* (`BLOB_READ_WRITE_TOKEN` terisi sendiri). Tanpa salah satunya chat jalan, tapi upload file tidak.
4. **Redeploy.** Tabel dibuat otomatis saat build (`scripts/migrate.mjs`).
5. Buka situsnya. Karena belum ada akun, Anda diarahkan ke **/setup** untuk membuat admin pertama
   (username dan kata sandi pilihan sendiri). Halaman ini tertutup begitu admin pertama ada.

Otomatis tanpa env tambahan: secret login diturunkan dari `DATABASE_URL`, URL situs diambil dari
domain produksi Vercel, migrasi dari connection string pooled memakai host langsung Neon.

Opsional:
- `ABLY_API_KEY` untuk realtime instan (tanpa ini pesan datang lewat polling beberapa detik).
- `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) bila ingin secret terpisah dari database. Mengubahnya membuat semua orang keluar.
- `BETTER_AUTH_URL` bila memakai domain lain dari domain produksi Vercel.
- `CRON_SECRET` (`openssl rand -hex 32`) untuk pembersihan harian, `FILE_RETENTION_DAYS`, `MAX_UPLOAD_MB` + `NEXT_PUBLIC_MAX_UPLOAD_MB`.
- `VAPID_*` untuk push notif dan `SENTRY_*` untuk pemantauan error (lihat di bawah).

Catatan: migrasi berjalan di setiap build, termasuk preview. Bila preview dan produksi memakai
`DATABASE_URL` yang sama, preview ikut memigrasi database produksi. Integrasi Neon dari Marketplace
membuat branch database terpisah untuk preview.

Admin terkunci? `pnpm admin:create <username> "<Nama>"` dengan `DATABASE_URL` produksi membuat atau
me-reset admin dan mencetak kata sandi sementara.

## Simpan file di Google Drive

File bisa disimpan di Google Drive milik admin (misalnya akun pribadi dengan kuota 1 TB) sebagai ganti
Vercel Blob. Anggota tidak perlu akses Drive: unduhan tetap lewat Beruang dengan cek ruangan yang sama.
Beruang hanya memakai izin `drive.file`, jadi aplikasi hanya melihat file yang ia buat di folder **Beruang**.

Ganti `<domain>` dengan domain produksi, misalnya `beruang.vercel.app`.

1. Buka [console.cloud.google.com](https://console.cloud.google.com), buat project baru (misalnya "Beruang").
2. **APIs & Services → Library**, cari **Google Drive API**, klik **Enable**.
3. **Google Auth Platform → Branding**: isi nama aplikasi, email dukungan, email developer,
   homepage `https://<domain>`, dan privacy policy `https://<domain>/privasi`.
4. **Google Auth Platform → Audience**: pilih **External**, lalu klik **Publish app** (status *In production*).
   Jangan biarkan di *Testing*: di mode itu koneksi Drive kedaluwarsa setiap 7 hari.
5. **Google Auth Platform → Data Access → Add or remove scopes**: centang
   `https://www.googleapis.com/auth/drive.file`, simpan.
6. **Google Auth Platform → Clients → Create client**: tipe **Web application**, tambahkan
   **Authorized redirect URI** `https://<domain>/api/admin/drive/callback`. Salin **Client ID** dan **Client secret**.
7. Di Vercel, tambahkan env `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`, lalu redeploy.
8. Masuk sebagai admin → **Admin → Penyimpanan → Hubungkan Google Drive**, pilih akun Google pemilik Drive,
   izinkan. Bila muncul peringatan "Google belum memverifikasi aplikasi ini", klik **Lanjutan → Buka Beruang**
   (aman: aplikasi ini milik Anda sendiri).

Setelah terhubung, semua file baru masuk ke folder **Beruang** di Drive tersebut. File lama di Vercel Blob tetap
bisa diunduh selama `BLOB_READ_WRITE_TOKEN` masih ada. Upload dikirim per potongan 4 MB lewat server dan unduhan
di-stream lewat server, jadi batas 15 MB tetap berlaku. Jangan hapus atau pindahkan file di folder itu secara manual:
pesan yang menunjuk ke file tersebut tidak bisa diunduh lagi.

## Push notifikasi

Push membuat notifikasi tetap muncul walau tab Beruang ditutup (browser tetap harus berjalan).

1. Buat kunci sekali saja: `pnpm push:keys`.
2. Isi `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` dari hasilnya, dan `VAPID_SUBJECT` dengan `mailto:` email admin.
   Jangan ganti kunci setelah dipakai: semua langganan lama akan berhenti.
3. Deploy. Push menyala sendiri saat orang mengizinkan notifikasi (diminta pada klik pertama), dan bisa
   dimatikan atau dinyalakan lagi di menu status (klik nama di kiri bawah).

Bunyi dan notifikasi desktop juga jalan tanpa push, selama Beruang terbuka di browser (tab boleh di belakang
atau diminimalkan, atau dipasang sebagai aplikasi lewat "Install"). Tanpa realtime (server lokal), halaman tetap
memeriksa pesan baru tiap 10 detik walau tabnya tidak terlihat. Bunyi bisa dimatikan per browser, dan tombol
"Tes notifikasi" ada di menu status.

**Server lokal tanpa internet.** Web Push selalu lewat layanan push milik browser (Chrome/Edge: Google dan
Microsoft, Firefox: Mozilla), jadi server Beruang harus bisa membuka HTTPS keluar ke `fcm.googleapis.com`,
`*.notify.windows.com` dan `updates.push.services.mozilla.com`, dan komputer pengguna juga harus terhubung
ke internet. Kalau jaringan rumah sakit tertutup, kosongkan `VAPID_*`: notifikasi tetap muncul dan berbunyi
selama Beruang terbuka, hanya saja tidak saat browser ditutup. Halaman harus dibuka lewat HTTPS (atau
`localhost`), kalau tidak browser menolak notifikasi.

Yang menerima push: lawan bicara DM, anggota ruangan dengan notifikasi "Semua pesan", dan yang di-@mention
(atau `@semua`) kecuali yang mematikan notifikasi ruangan itu. Mode "Jangan ganggu" menahan semua push.

## Pemantauan error (Sentry)

Tanpa DSN, Sentry mati dan tidak mengirim apa pun.

1. Buat akun di [sentry.io](https://sentry.io), lalu buat project dengan platform **Next.js**.
2. Salin DSN dari *Project Settings → Client Keys (DSN)* ke `SENTRY_DSN` dan `NEXT_PUBLIC_SENTRY_DSN` (nilai sama).
3. Agar stack trace terbaca (source map), isi juga `SENTRY_ORG`, `SENTRY_PROJECT`, dan `SENTRY_AUTH_TOKEN`
   (*Settings → Auth Tokens*, scope `project:releases`). Tanpa ketiganya build tetap jalan, hanya tanpa upload source map.
4. Opsional: `SENTRY_TRACES_SAMPLE_RATE` (mis. `0.1`) untuk data performa server. Default `0`.
5. Redeploy.

Yang dikirim hanya error dan stack trace. Isi pesan, nama file, cookie, header, dan IP tidak dikirim.

## Akun

Tidak ada pendaftaran mandiri. Admin membuat akun di **/admin** (satu per satu atau import CSV:
`username,nama,email,peran`), lalu memberikan kata sandi sementara. Setiap orang wajib menggantinya
saat pertama masuk, dan masuk memakai **username**. Admin juga bisa reset kata sandi, menonaktifkan
akun (langsung keluar dari semua perangkat), mengatur peran, menghapus ruangan, dan melihat log
aktivitas (unduh, teruskan, hapus, perubahan akun).

## Tes

```bash
pnpm test        # Playwright: API (akses, admin, auth, pesan) + alur UI. MENGHAPUS isi DATABASE_URL.
```

CI (GitHub Actions) menjalankan lint, typecheck, migrasi, build, dan tes di setiap PR dengan Postgres sementara.

## Fitur saat ini

- Ruangan publik/privat, pesan langsung (DM), undang anggota.
- Chat realtime, indikator koneksi, pesan belum dibaca, notifikasi browser untuk DM dan @mention.
- **Balas pesan** (kutipan bisa diklik untuk lompat ke pesan asli) dan **reaksi emoji**.
- **Status online** (online, idle setelah 5 menit, offline), teks status, dan mode *Jangan ganggu*.
- **Push notifikasi** saat tab tertutup; tingkat notifikasi per ruangan: semua, hanya mention, mati.
- Autocomplete `@username` saat mengetik, plus `@semua` untuk seluruh ruangan.
- Pemantauan error dengan Sentry (opsional).
- Kirim file (maks. 15 MB default; file lebih besar diarahkan untuk dibagikan lewat link Google Drive, bisa coba lagi bila gagal): tombol klip, Ctrl+U, tempel, atau tarik ke chat; tarik file ke ruangan mana pun di sidebar untuk langsung mengirim ke sana. Progress bar dan tombol batal.
- **Teruskan file** ke banyak ruangan sekaligus (Shift+F untuk file terbaru), dengan animasi file "terbang" ke ruangan tujuan.
- Panel file per ruangan dengan filter jenis dan urutan.
- Pencarian pesan dan nama file lintas ruangan (Ctrl+K), termasuk bergabung ke ruangan publik.
- Akses file dicek per ruangan: file hanya bisa diunduh anggota ruangan tempat file itu dikirim atau diteruskan.
- Stiker: tombol senyum di kolom pesan, paket stiker dari `public/stickers/` (lihat README di folder itu).
- Edit (24 jam) dan hapus pesan; hapus pesan file ikut menghapus blob jika tidak dipakai ruangan lain.
- Keluar ruangan, keluarkan anggota, hapus ruangan.
- Judul tab menampilkan jumlah belum dibaca; bunyi untuk DM dan @username.
- Pembersihan harian (cron): blob yatim, file tanpa pesan, masa simpan opsional.
- Layar pembuka 1,5 detik sekali per tab.

## Struktur

```
src/config/app.ts        nama produk (NEXT_PUBLIC_APP_NAME), batas upload
src/db/                  skema Drizzle + koneksi
src/server/              akses, query, mutasi, realtime (server-only)
src/app/api/             route handler
src/components/chat/     UI aplikasi
src/components/brand/    layar pembuka
drizzle/                 migrasi SQL
```
