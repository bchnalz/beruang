# Stiker

Satu folder = satu paket stiker. Taruh gambar (`.webp`, `.png`, `.gif`, atau `.svg`,
idealnya persegi 512×512 dengan latar transparan) di `public/stickers/<paket>/`,
lalu jalankan:

```bash
pnpm stickers
```

Perintah itu menulis `src/config/stickers.generated.json`, yang dipakai pemilih
stiker dan validasi server. Nama file menjadi id stiker; label diambil dari nama
file (`terima-kasih.webp` → "terima kasih"). Opsional: `public/stickers/<paket>/pack.json`
berisi `{ "name": "Nama Paket", "order": 1 }`.

Paket `beruang` berisi 16 stiker maskot kurir beruang (SVG orisinal, teks sudah
diubah jadi path sehingga tampil sama di semua perangkat). Id lama (`oke`, `siap`,
dst.) tetap dipakai, jadi stiker di pesan lama ikut berganti ke gambar baru.
