# Beruang — Berkas Antar Ruangan

Aplikasi chat berbasis ruangan untuk tim, pengganti Pidgin, dengan berbagi file
sebagai fitur utama: kirim file ke ruangan, lalu teruskan ke ruangan lain
**tanpa upload ulang**. Nama kode internal: `rakit`.

## Stack

| Lapisan | Pilihan |
| --- | --- |
| App | Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind CSS 4 |
| Database | Neon Postgres + Drizzle ORM (Postgres lokal untuk development) |
| Auth | Better Auth (email + password) |
| File | Vercel Blob **privat**, upload langsung dari browser, unduh lewat URL bertanda tangan 10 menit |
| Realtime | Ably (pub/sub + presence) di balik `src/server/realtime.ts`; tanpa kunci Ably app memakai polling |
| UI | Desktop-first, panduan desain Impeccable (`.claude/skills/impeccable`), animasi dengan `motion` |

## Menjalankan secara lokal

```bash
pnpm install
cp .env.example .env.local      # isi DATABASE_URL, BETTER_AUTH_SECRET, dst.
pnpm db:migrate                 # buat tabel
pnpm admin:create admin "Nama Admin"   # admin pertama, cetak kata sandi sementara
pnpm dev
```

`DATABASE_URL` yang menunjuk ke `localhost` otomatis memakai driver `pg`
biasa, jadi Postgres lokal bisa dipakai tanpa Neon. Upload file butuh
`BLOB_READ_WRITE_TOKEN` dari store Vercel Blob **privat**.

## Deploy ke Vercel

1. Import repo ini di Vercel.
2. Tambahkan integrasi **Neon** (Marketplace) → `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` terisi otomatis.
3. Buat store **Blob** dengan akses *private* → `BLOB_READ_WRITE_TOKEN` terisi otomatis.
4. Tambahkan env: `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL` (URL produksi), `ABLY_API_KEY`, `CRON_SECRET` (`openssl rand -hex 32`), opsional `MAX_UPLOAD_MB` + `NEXT_PUBLIC_MAX_UPLOAD_MB`, `FILE_RETENTION_DAYS`.
5. Jalankan migrasi sekali: `pnpm db:migrate` dengan `DATABASE_URL_UNPOOLED` produksi.
6. Buat admin pertama: `pnpm admin:create <username> "<Nama>"` dengan env produksi. Perintah yang sama me-reset admin yang terkunci.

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
- Kirim file (maks. 500 MB default, bisa coba lagi bila gagal): tombol klip, Ctrl+U, tempel, atau tarik ke chat; tarik file ke ruangan mana pun di sidebar untuk langsung mengirim ke sana. Progress bar dan tombol batal.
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
