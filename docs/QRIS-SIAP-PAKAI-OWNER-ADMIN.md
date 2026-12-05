# QRIS kategori siap pakai di Dashboard Owner dan Admin

Kamu tidak perlu masuk ke Pengaturan QRIS, memilih nominal dan menekan
**Generate** berulang-ulang untuk setiap denda. **Katalog QRIS sudah siap
otomatis ketika membuka Meja Kerja** pada Dashboard Owner maupun Admin.

## Alur penggunaan

1. Masuk ke Dashboard **Owner** atau **Admin**.
2. Buka **Denda, buku rusak, dan buku hilang** → **Buka meja kerja**.
3. Pilih tab **Denda & QRIS**, **Buku Rusak**, atau **Buku Hilang**.
4. Bagian **QRIS siap pakai** memuat semua contoh tarif sekali. Pilih jenis
   denda di kiri; QR sesuai nominal langsung muncul di kanan tanpa Generate.
   Ganti tab tidak melakukan pembuatan QR berulang atau mengubah D1.
5. Untuk kasus anggota sesungguhnya, cari transaksi dan klik **Lihat QRIS
   tagihan anggota**. Sistem mengambil **sisa tagihan dari database**,
   termasuk denda telat, kerusakan dan penggantian hilang, bukan sekadar
   menyamakan tarif contoh. Ada tombol **Perbarui saldo** sebelum mengurus
   pembayaran.
6. Pada tab Denda & QRIS, halaman **Verifikasi pembayaran anggota** tetap
   tersedia. Owner/Admin hanya boleh verifikasi setelah benar-benar
   mengecek mutasi transaksi di merchant GoPay.

## Kategori yang sudah tersedia

| Tab | Kategori | Nominal contoh |
| --- | --- | ---: |
| Denda & QRIS | Telat 1–2 hari | Rp50.000 |
| Denda & QRIS | Telat 3–4 hari | Rp100.000 |
| Denda & QRIS | Telat 5–6 hari | Rp150.000 |
| Denda & QRIS | Telat 7–8 hari | Rp200.000 |
| Denda & QRIS | Telat 9+ hari | Rp250.000 (maksimum denda telat) |
| Buku Rusak | Buku rusak tanpa telat | Rp150.000 |
| Buku Rusak | Rusak + telat 1–2/3–4/5–6/7–8/9+ hari | Rp200.000/Rp250.000/Rp300.000/Rp350.000/Rp400.000 |
| Buku Hilang | Buku hilang | Rp150.000 tetap (atau diganti buku asli) |

Dua hal yang harus dibedakan:

- **QRIS katalog tarif** adalah contoh tanpa identitas transaksi; cocok
  untuk demonstrasi membaca kategori/nominal dan memeriksa QR. Katalog ini
  **hanya mode uji**. QR payload berisi merchant dan nominal, **bukan**
  identitas buku, anggota, jenis denda, atau ID invoice.
- **QRIS tagihan anggota** memanggil
  `GET /api/loans/:id/fine-summary` serta
  `GET /api/loans/:id/qris-preview`. Sistem hanya menunjukkan QR bila
  ada **saldo positif**, tidak ada klaim pembayaran pending, dan laporan
  kerusakan sudah disetujui Owner. Saldo tersisa dapat berbeda dari kategori
  tarif, misalnya pembayaran sebagian atau kasus historis.

## Penyimpanan & keamanan

- Katalog tarif adalah **template deterministik** yang dibuat dari QRIS
  statis merchant aktif. Semua kategori dibaca dalam **satu permintaan**
  pada saat Meja Kerja dibuka, lalu dipakai ulang selama halaman terbuka.
  Tidak perlu menambah 12 baris QR baru ke D1 dan **tidak perlu seed**.
- Bila Owner mengganti QRIS di `/owner/qris-statis`, klik **Muat ulang QRIS**
  pada katalog untuk menampilkan QR merchant yang baru. Setiap tagihan
  anggota juga mengambil QR merchant terbaru dari Worker.
- Endpoint katalog hanya untuk **Owner/Admin**. Anggota tidak bisa
  mengambil katalog semua kategori; anggota hanya bisa membuka tagihan
  miliknya sendiri.
- QRIS bernominal ini **pratinjau eksperimental**, bukan QRIS dinamis
  resmi GoPay. Jangan lakukan transfer sungguhan melalui QR mode uji;
  belum ada jaminan penerimaan oleh penerbit.
- QRIS statis asli merchant selalu disediakan melalui bagian yang dapat
  dibuka (nominal **diisi manual** di aplikasi pembayaran). Pembayaran
  tidak otomatis lunas. Cocokkan nama merchant, mutasi dan nominal sebelum
  memverifikasi.

## Coba di localhost

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull --ff-only origin main
npm run dev
```

Login Owner atau Admin, lalu buka Meja Kerja. Katalog QRIS bisa diuji
bahkan **tanpa database testcase** dan tanpa peminjaman aktif. QRIS untuk
**transaksi anggota** baru muncul jika memang ada saldo denda/kasus aktif.
