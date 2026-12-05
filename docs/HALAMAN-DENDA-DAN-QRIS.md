# Halaman Denda, QRIS Statis, dan QR Buku

LembaraSmart memiliki fitur yang berbeda. **Jangan gabungkan QRIS pembayaran
dengan QR kartu anggota atau QR label buku.**

| URL/browser | Fitur | Siapa yang boleh membuka |
| --- | --- | --- |
| `/denda` | Tagihan pinjaman, QRIS pembayaran anggota, dan verifikasi klaim | Pemilik akun (tagihannya sendiri), Admin dan Owner |
| `/owner/qris-statis` | Pengaturan gambar QRIS merchant statis dan pratinjau nominal Rp150.000 khusus uji | **Owner saja** |
| Sirkulasi (menu utama) | ACC, scan kartu anggota, serah terima, pengembalian | Admin dan Owner |
| QR & Label (menu Lainnya) | Daftar kode/label eksemplar fisik untuk scan | Admin dan Owner |

Dua URL pembayaran di atas sudah didukung oleh SPA fallback Cloudflare
(`wrangler.jsonc`). Bisa dibuka langsung, dimuat ulang, dan tombol browser
back/forward berfungsi. Halaman lain masih menggunakan navigasi internal
aplikasi, bukan otomatis mendapat URL baru dari perubahan ini.

## Peran dan alur
**Anggota:**
1. Meminjam buku di katalog (sistem mencatat transaksi).
2. Jika terlambat/ada biaya buku rusak, buka `/denda`.
3. Pilih transaksi pinjaman, periksa denda dari database.
4. Pembayaran melalui QRIS statis asli yang dipasang Owner, dengan nominal
   dimasukkan manual di aplikasi pembayaran. Opsi QRIS bernominal otomatis
   yang berasal dari kode statis **masih eksperimen dan tidak boleh dipakai
   untuk transfer uang sungguhan tanpa persetujuan penyedia**.
5. Anggota memasukkan referensi setelah benar-benar membayar.
6. Owner/Admin memeriksa mutasi merchant, lalu memverifikasi / menolak laporan.

**Owner:**
1. Buka `/owner/qris-statis` dari menu Lainnya atau Dashboard.
2. Unggah gambar QRIS GoPay Merchant asli maksimal 350 KB.
3. Periksa nama merchant, lihat status gambar.
4. Jika tersedia, uji payload nominal Rp150.000 sebagai **pratinjau saja**.
5. Buka `/denda` untuk melihat laporan dan memverifikasi transaksi.

**Admin:**
- Tidak dapat mengganti gambar QRIS merchant.
- Buka `/denda` untuk memeriksa klaim anggota, **harus cocok dengan
  mutasi merchant** sebelum menandai lunas.
- Tetap menggunakan Sirkulasi untuk peminjaman, pengembalian,
  dan QR & Label untuk eksemplar buku.

## Batas integrasi penting
- QRIS statis bukan notifikasi pembayaran otomatis.
- Preview QR bernominal dibuat dari payload statis **bukan** penerbitan
  QRIS dinamis resmi. Ini tidak membuktikan dana diterima.
- Backend tidak menandai lunas otomatis. Status baru menjadi terverifikasi
  setelah staff memilihnya dan memasukkan bukti pemeriksaan merchant.
- Tidak ada QRIS asli yang diunggah/diganti di database oleh perubahan UI ini.
- Kebijakan denda yang aktif dalam kode per Desember 2026 adalah
  **Rp50.000 per 2 hari, maksimal Rp250.000**. Ini **belum** sama dengan
  permintaan lama Rp50.000 per hari; perubahan tarif harus diputuskan terpisah.

## Menjalankan di lokal
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull origin main
npm install
npm run dev
```

Buka `http://localhost:5173/denda` setelah login untuk memeriksa halaman tagihan.
Untuk Owner, `http://localhost:5173/owner/qris-statis` untuk memasang gambar QRIS.
Aplikasi tetap satu proyek React/Workers, tetapi fitur dan URL pembayaran terpisah.

Tidak ada migrasi baru atau reset peminjaman pada perubahan ini.
