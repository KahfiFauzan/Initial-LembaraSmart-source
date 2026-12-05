# Pengembalian buku — kondisi, denda, dan QRIS bernominal

Alur untuk Admin/Owner di **Sirkulasi → Scan Kartu Anggota → Kembalikan**.

## Satu proses, tiga pilihan kondisi
- **Normal**: petugas terima buku fisik, cocokkan kode eksemplar. Bila tepat waktu total Rp0 dan QRIS tidak dibuat. Jika terlambat, denda Rp50.000 tiap **dua hari** (dibulatkan ke atas; maksimum Rp250.000) dan QR nominal uji dibuat berdasarkan tagihan yang tersimpan.
- **Rusak**: petugas terima dan inspeksi fisik, tulis alasan (min. 5 karakter). Untuk kasus **baru** biaya kerusakan tetap **Rp150.000**, **ditambah denda telat** sampai saat pemeriksaan. Jika Admin melapor, Owner **wajib menyetujui** sebelum tagihan rusak aktif dan QR tagihan tampil. Jika Owner bertugas langsung, biaya berlaku setelah inspeksi disimpan.
- **Hilang**: tidak ada buku kembali; sistem membuat kompensasi tetap **Rp150.000** dan QR untuk tagihan. Sesuai kebijakan yang telah disepakati, **tidak ditambah denda terlambat lagi** untuk kasus hilang. Sebagai alternatif, anggota dapat mengganti dengan **buku asli, ISBN dan edisi sama**, diverifikasi petugas; kompensasi uang dibatalkan, bukan keduanya.

## Contoh perhitungan

| Kondisi saat diperiksa | Telat | Total |
| --- | ---: | ---: |
| Normal | 0 hari | Rp0 |
| Normal | 1 hari | Rp50.000 |
| Normal | 3 hari | Rp100.000 |
| Normal | 5 hari | Rp150.000 |
| Rusak | 0 hari | Rp150.000 |
| Rusak | 1 hari | Rp200.000 |
| Rusak | 3 hari | Rp250.000 |
| Rusak | 5 hari | Rp300.000 |
| Hilang | berapa pun | Rp150.000 |

Nominal di panel adalah **estimasi live** sebelum konfirmasi. Setelah server mencatat kasus/pengembalian, sistem memuat tagihan yang sebenarnya dari D1 untuk menghasilkan QR bernominal.

## QRIS statis vs QR dengan nominal otomatis

LembaraSmart telah memakai QRIS statis asli GoPay Merchant **REXXAZ STORE** dari poster Owner sebagai default. Saat tagihan terbentuk:
1. Sistem menampilkan **QR dengan nominal otomatis (MODE UJI)** yang dibentuk dari payload statis dengan tag nominal dan checksum EMV/QRIS.
2. Nominal berasal dari *database* pada endpoint `/api/loans/:loanId/qris-preview`, bukan dari input bebas di browser.
3. QRIS statis **asli** tetap tersedia pada panel terpisah untuk pembayaran sungguhan, dengan **nominal dimasukkan manual** di aplikasi pembayaran.
4. **Kode QR mode uji bukan QRIS dinamis resmi/terbitan GoPay.** Uji pembacaan merchant dan nominal boleh dilakukan tanpa transfer uang. Jangan membayar lewat QR mode uji sampai dukungan resmi penyedia dikonfirmasi.
5. Tidak ada mutasi, verifikasi dana masuk, atau pelunasan otomatis. Anggota hanya bisa melapor sesudah benar-benar membayar, dan Admin/Owner wajib memeriksa **mutasi merchant** sebelum verifikasi.

Apabila sudah ada laporan pembayaran yang menunggu verifikasi, QR nominal baru **tidak** diterbitkan. Apabila laporan rusak menunggu Owner, QR tagihan juga **ditahan**. Kedua pengaman mencegah tagihan prematur dan pembayaran ganda.

## Coba di localhost

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull --ff-only origin main
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Login sebagai Owner/Admin, buka **Sirkulasi**, cari kartu anggota yang mempunyai buku aktif, lalu **Kembalikan**. Pilih Normal/Rusak/Hilang dan baca estimasi. Setelah konfirmasi, panel hasil menampilkan rincian tagihan dan QR nominal otomatis mode uji jika nominal positif. **Normal tepat waktu** langsung selesai tanpa tagihan; untuk Admin yang memilih **Rusak**, minta Owner menyetujui laporan sebelum QR aktif. Anggota dapat melihat QR dan tagihan yang sama pada `http://localhost:5173/denda`.

Untuk membuat 25 contoh pinjaman lokal (opsional) gunakan `npm run seed:testcases`. Untuk menghapusnya sesudah pengujian gunakan `npm run seed:testcases:clean`. Tidak memerlukan seed untuk QRIS default. **Jangan** melakukan pembayaran sungguhan dengan akun/skenario simulasi atau QR mode uji.

Kasus rusak historis tetap memakai nominal yang tersimpan sebelumnya, tidak diubah secara retroaktif. Migrasi database baru **tidak** diperlukan untuk pilihan ini.
