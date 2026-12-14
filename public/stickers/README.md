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

Di `pack.json` juga bisa ditambahkan `"stickers": ["otw", "siap", ...]` untuk urutan di
pemilih (sisanya menyusul A–Z), dan `"aliases": { "nama-lama": "nama-baru" }` supaya stiker
yang sudah dihapus tetap tampil di pesan lama sebagai stiker penggantinya.

Paket `beruang` berisi 16 stiker maskot kurir beruang (WebP 512×512, latar transparan).
