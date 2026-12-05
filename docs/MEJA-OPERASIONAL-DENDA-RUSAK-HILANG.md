# Meja Operasional Denda · Buku Rusak · Buku Hilang

Perubahan ini menambah **satu panel kerja yang sama pada Dashboard Admin dan
Dashboard Owner**, bukan membuat URL baru untuk setiap kasus. Owner dapat
menggantikan Admin menjaga meja sirkulasi. Hak tambahan Owner untuk menyetujui
pengajuan buku dan laporan kerusakan tetap hanya untuk Owner.

## Menemukan menu
1. Login sebagai Admin atau Owner.
2. Pada dashboard, cari **Denda, buku rusak, dan buku hilang**.
3. Tiga ringkasan memperlihatkan tagihan perlu tindak lanjut, kasus rusak
   yang belum ditutup, dan kasus hilang yang belum ditutup.
4. Tekan **Buka meja kerja** atau ringkasan terkait.
5. Pilih **Denda & QRIS**, **Buku Rusak**, atau **Buku Hilang**.
6. Untuk membuat kasus baru, tekan **Scan kartu & catat kerusakan/hilang**.
   Sirkulasi membutuhkan QR kartu anggota untuk memastikan pinjaman dan
   kode eksemplar yang tepat.

## Denda keterlambatan
Aturan yang sudah berjalan tidak diubah oleh perubahan ini:
Rp50.000 per **blok dua hari** keterlambatan (maksimal Rp250.000).
Kasus kerusakan memakai harga penggantian yang disimpan Owner pada
data judul buku. Setelah Admin mencatat kondisi fisik, Owner menyetujui
sebelum tagihan kerusakan aktif. Admin atau Owner boleh memeriksa
mutasi QRIS dan menyelesaikan kasus setelah pembayaran terverifikasi.

## Buku hilang: pilihan penyelesaian
Untuk kasus kehilangan **baru** setelah migrasi 0028:
- Saat Admin atau Owner menekan **Catat buku hilang**, sistem menambah
  tagihan **kompensasi tetap Rp150.000** untuk ID pinjaman tersebut.
- Tagihan kehilangan **tidak ditambah** denda telat berulang. Pengguna
  memilih **salah satu dari dua opsi**, bukan keduanya.
- **Opsi A — kompensasi uang**: peminjam melihat tagihan Rp150.000 di
  `/denda` dan menggunakan QRIS statis sesuai petunjuk. Setelah
  melaporkan referensi pembayaran, Admin atau Owner harus memverifikasi
  mutasi GoPay Merchant. Tombol **Selesaikan kompensasi** hanya
  mengaktifkan penyelesaian setelah pembayaran penuh terverifikasi.
  Eksemplar hilang diarsipkan, pinjaman ditutup, **stok tidak bertambah**.
- **Opsi B — penggantian buku fisik**: petugas memeriksa buku pengganti asli,
  edisi/ISBN yang sama dan bukti pembelian. Setelah dicatat, sistem membuat
  kode eksemplar baru, menonaktifkan kode yang hilang dan mengembalikan
  stok satu eksemplar. Tagihan kompensasi **dibatalkan/waived**.
- Selama laporan pembayaran masih menunggu atau sudah diverifikasi,
  opsi ganti buku asli sementara ditolak untuk menghindari penagihan
  ganda atau pemberian buku pengganti setelah uang diterima.
- Riwayat kasus dan pembayaran tetap tersimpan sebagai audit. Kasus
  kehilangan lama **tidak otomatis dibebani Rp150.000 secara retroaktif**.

## QRIS GoPay
Pengaturan gambar QRIS Merchant masih ada di `/owner/qris-statis`.
Tagihan pembaca dan referensi berada di `/denda`.
Tidak ada koneksi settlement otomatis maupun QRIS dinamis resmi:
validasi mutasi diperlukan untuk menandai lunas.
Kebijakan Rp150.000 adalah keputusan aplikasi LembaraSmart, bukan
tarif hukum nasional.

## Menguji secara lokal
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull origin main
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```
Migrasi 0028 bersifat tambahan; tidak menghapus pinjaman, akun, atau stok.
Backup D1 remote harus dibuat dan uji semua alur sebelum migrasi remote
atau publikasi ke website online.
