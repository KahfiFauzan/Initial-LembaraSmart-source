# URL halaman LembaraSmart

Setiap fitur memakai komponen halaman React tersendiri dan alamat browser yang dapat
dibuka langsung, di-refresh, serta diakses dengan tombol Back/Forward. Implementasinya
**SPA dengan client-side routing**, bukan file HTML berbeda untuk setiap layar.

| Halaman | URL |
| --- | --- |
| Beranda | `/` |
| Login | `/login` |
| Daftar akun | `/daftar` |
| Lupa password | `/lupa-password` |
| Katalog Buku | `/buku` |
| Detail Buku | `/buku/:id` |
| Pinjaman Saya (Anggota) | `/pinjaman` |
| Layanan Peminjaman (Admin) | `/admin/peminjaman` |
| Pantau Peminjaman (Owner) | `/owner/pinjaman` |
| Tagihan & Denda | `/denda` |
| Dashboard Admin | `/admin/dashboard` |
| Dashboard Owner | `/owner/dashboard` |
| Grafik Owner | `/owner/laporan` |
| Profil Akun | `/profil` |
| Rak Digital | `/rak-digital` |
| Rak Fisik | `/rak-fisik` |
| QR & Label | `/label-buku` |
| Tim & Akses | `/owner/tim` |
| Kelola Buku | `/owner/kelola-buku` |
| QRIS Statis | `/owner/qris-statis` |

## Pengalaman Anggota

Pinjaman Saya dan Tagihan & Denda adalah **dua halaman dan dua URL berbeda**,
tetapi memiliki dua tab navigasi yang sama pada bagian atas.
Tab Tagihan mendapat penanda visual lebih kuat, dan diberi tulisan "Periksa"
bila ada potensi keterlambatan atau kasus buku yang masih perlu dicek.
Penanda "Periksa" **tidak berarti pasti belum bayar**; nominal dan status
lunas yang sebenarnya dihitung dari endpoint rincian denda di server.

Riwayat peminjaman tidak memuat formulir bayar atau QRIS. Anggota berpindah
ke /denda untuk melihat jumlah, QRIS, dan proses verifikasi.

## Alur pengujian

1. `git pull --ff-only origin main` lalu `npm run dev`.
2. Buka `http://localhost:5173/login` dan coba login.
3. Anggota: buka `/pinjaman`, lihat tab di atas; klik Tagihan & Denda.
   URL berpindah menjadi `/denda`. Klik Pinjaman untuk kembali.
4. Refresh kedua alamat; halaman harus tetap sesuai URL.
5. Coba tombol Back dan Forward, pastikan halaman kembali sesuai riwayat URL.
6. Owner: buka `/owner/dashboard` lalu `/owner/pinjaman`.
7. Admin: buka `/admin/dashboard` lalu `/admin/peminjaman`.
8. Buka `/buku` lalu pilih satu sampul; detail memiliki URL `/buku/:id`
   yang dapat di-refresh.
9. Coba alamat Owner dengan akun Anggota: akses ditolak/diarahkan ke halaman
   yang sesuai role. API tetap memeriksa role pada server.

Tidak ada migrasi D1 baru. Routing juga tidak memengaruhi tarif
denda uji 2 menit Rp20.000 atau pembayaran QRIS.
