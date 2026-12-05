# Uji peminjaman 2 menit, denda Rp50.000, dan QRIS di localhost

**Opsi sementara**, untuk menguji pengajuan, serah terima, pengembalian,
denda dan QRIS tanpa menunggu 1–7 hari. Setelah pengujian selesai,
opsi dapat dihapus melalui PR kecil. **Tidak berlaku di situs publik.**

## Cara tes end-to-end

1. Jalankan aplikasi di `http://localhost:5173`, login sebagai anggota.
2. Buka **Jelajahi Buku → Pilih buku → Pinjam buku → Lama peminjaman**.
3. Pilih **2 menit (uji lokal · denda Rp50.000 setelah lewat)**. Ini adalah
   **satu** tambahan pilihan uji. Pilihan normal 1, 2, 3, 4, 5, 6, 7 hari
   tidak berubah.
4. Klik **Ajukan buku**, kemudian login sebagai Admin/Owner (browser atau
   tab terpisah) → **Sirkulasi** → pilih anggota → konfirmasi serah-terima
   fisik. **Dua menit baru dimulai saat buku diserahkan**, bukan saat
   diajukan atau disetujui.
5. Di akun anggota **Pinjaman Saya** akan muncul **Durasi 2 menit · UJI
   LOKAL**, tenggat, hitung mundur detik dan estimasi denda Rp0.
6. Setelah waktu jatuh tempo terlewati, estimasi denda menjadi
   **Rp50.000** (tiap dua hari telat yang mulai berjalan, maksimum
   Rp250.000 untuk denda keterlambatan). Jika QRIS tagihan belum
   tampil, klik **Muat ulang** atau refresh browser.
7. Admin/Owner dapat melihat QRIS **Rp50.000** dari tab **Denda & QRIS**
   → kategori **Telat 1–2 hari**, tanpa generate manual. Untuk tagihan
   benar-benar terkait anggota, klik **Lihat QRIS tagihan anggota**.
8. Jika buku diserahkan kembali melalui tab **Kembalikan → Normal**, denda
   Rp50.000 tersimpan menjadi saldo tagihan. Test dengan QRIS static
   asli (nominal diisi manual) atau QR bernominal **MODE UJI**.

## Kenaikan denda **bukan setiap dua menit**

| Waktu relatif terhadap jatuh tempo | Denda |
|---|---:|
| Sebelum atau tepat saat 2 menit berakhir | Rp0 |
| Baru lewat 1 detik atau 5 menit terlambat | Rp50.000 |
| Telat 1 hari | Rp50.000 |
| Tepat 2 hari terlambat | Rp50.000 |
| Lewat 2 hari terlambat | Rp100.000 |
| Lewat 4 hari terlambat | Rp150.000 |
| Lewat 6 hari terlambat | Rp200.000 |
| Lewat 8 hari terlambat | Rp250.000 |

Ini memakai **aturan server yang sudah ada**: Rp50.000 setiap blok
dua hari keterlambatan yang mulai berjalan; maksimal Rp250.000.
Hanya tenggat awal yang dibuat dua menit untuk pengujian.

## Keamanan dan cara menghapus fitur sementara

- Opsi hanya muncul di browser **localhost/127.0.0.1**. API menolak
  request simulasi dari alamat publik, tunnel atau nilai selain 2 menit.
- Database produksi tetap menyimpan aturan durasi 1–7 hari. Untuk kompatibilitas
  CHECK database, pinjaman dua menit menggunakan `duration_days=1` dan
  penanda tersendiri di tabel D1 lokal
  `local_only_two_minute_borrows` yang dibuat hanya saat dipakai.
- Dua jalur serah-terima (QR anggota dan QR eksemplar) sama-sama membaca
  penanda itu. Riwayat pinjaman asli tidak dihapus atau dipercepat.
- Ini bukan seed 25 testcase dan tidak perlu `npm run seed:testcases`.
- Jika uji sudah selesai, **jangan memutar balik jam Windows**. Buat
  pinjaman baru untuk tes ulang. Jika hanya menguji batas waktu pada
  pinjaman aktif, dashboard Admin/Owner juga memiliki **Mode Uji Lokal**
  dengan tombol **Pulihkan tanggal asli** sebelum pengembalian atau
  pencatatan pembayaran. Itu fitur terpisah.
- Penanda dua menit terhapus otomatis bila loan lokalnya dihapus karena
  memiliki foreign key `ON DELETE CASCADE`; jangan menghapus tabel utama
  atau akun nyata untuk membersihkan tes.
- Hapus opsi nanti bersama pembatasan API dan metadata lokalnya, tanpa
  mengubah schema durasi produksi atau histori pembayaran yang sudah ada.
- **QRIS bernominal** yang dihasilkan dari QRIS statis merchant saat ini
  adalah **MODE UJI, bukan QRIS dinamis resmi GoPay**. Jangan melakukan
  pembayaran uang sungguhan menggunakan pratinjau itu. Pembayaran asli
  melalui QRIS statis dengan nominal manual dan verifikasi mutasi merchant.

## Update localhost

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull --ff-only origin main
npm run dev
```

**Tidak diperlukan migrasi D1 baru**, tetapi fitur 2 menit hanya bekerja
di D1 lokal yang dipakai Wrangler/Vite.
