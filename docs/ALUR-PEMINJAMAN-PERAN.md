# Alur LembaraSmart — Anggota, Admin dan Owner

Anggota mengajukan buku melalui Katalog, kemudian melihat status dan denda
melalui Pinjaman Saya. Hanya Anggota (role user) dapat melakukan POST /api/loans.
Durasi normal maksimal tujuh hari, maksimal tiga pinjaman/pengajuan aktif.

Admin menggunakan Layanan Peminjaman untuk scan kartu anggota, menemukan
pengajuan, mencatat serah terima kode eksemplar LSB, lalu menerima
pengembalian dalam kondisi Normal, Rusak atau Hilang. Admin memeriksa mutasi
merchant sebelum memverifikasi pembayaran; laporan rusak butuh Owner.

Owner membuka Pantau Pinjaman, bukan halaman operasional Admin.
Owner bisa mencari transaksi semua anggota lewat nama, email, judul,
nomor transaksi, atau kode LSB. Sistem menampilkan lokasi rak asal,
jatuh tempo, denda keterlambatan, sisa tagihan, dan status verifikasi.
Dashboard Owner memakai hitungan seluruh database, bukan hanya 150 transaksi.
Owner mengurus tim, persetujuan, dan laporan.

Pengamanan: tombol Ajukan tidak tersedia bagi Owner dan Admin, dan API
menolak role staff dengan HTTP 403. Endpoint monitoring hanya bisa dibuka
Owner; tidak mengubah transaksi, pembayaran, atau database.

## Cara uji lokal
1. git pull --ff-only origin main; npm run dev
2. Login sebagai Anggota REXXAZSTORE. Ajukan buku dari Katalog.
3. Login Admin pada browser lain. Buka Layanan Peminjaman,
   scan kartu anggota, konfirmasi serah terima dan kode LSB.
4. Login Owner pada browser lain. Buka Pantau Pinjaman,
   cari REXXAZSTORE lalu cocokkan buku, tenggat, dan lokasi rak.
5. Uji dummy 2 menit di localhost: setelah lewat, denda Rp20.000.
6. Pastikan akun Owner/Admin tidak menampilkan Ajukan Peminjaman.
7. Jangan memakai QRIS mode uji untuk pembayaran uang sungguhan.

Perbedaan data bisa terjadi jika Owner dan Anggota memakai database D1
yang berbeda (localhost versus Cloudflare remote). Tidak ada reset atau
migrasi D1 yang diperlukan untuk fitur ini.
