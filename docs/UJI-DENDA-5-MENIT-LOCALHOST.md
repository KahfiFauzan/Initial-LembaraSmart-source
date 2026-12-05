# Uji denda Rp50.000 dalam 5 menit (LOCALHOST SAJA)

Fitur ini khusus **Owner dan Admin yang login di localhost** untuk memeriksa
pinjaman aktif, estimasi denda, QRIS sesuai saldo tagihan, dan alur
pengembalian. Tidak perlu memajukan jam Windows atau membuat 25 testcase.

## Langkah pengujian buku asli di database lokal

1. Jalankan `npm run dev`, buka `http://localhost:5173`, dan login Owner/Admin.
2. Pastikan ada **pinjaman berstatus Aktif** (sudah serah terima oleh Admin).
   Contoh: `#28 — Laut Bercerita` jika masih aktif di database lokal.
3. Buka **Dashboard Owner/Admin → Denda, buku rusak, dan buku hilang →
   Buka meja kerja → Mode Uji Lokal · Percepat waktu peminjaman**.
4. Pilih pinjaman tersebut dan opsi **Jatuh tempo 5 menit lagi** lalu
   **Terapkan simulasi**. Sistem menyimpan tenggat semula dan mengubah
   `due_at` hanya untuk transaksi yang kamu pilih di D1 **lokal**.
5. Penghitung waktu mundur berjalan. Sesudah 5 menit berlalu, estimasi
   denda pertama otomatis menjadi **Rp50.000**. Pada akun anggota, klik
   **Muat ulang** di **Pinjaman Saya** agar tanggal dan denda baru tampil.
6. Di **Meja kerja → Denda & QRIS** langsung tersedia kartu QRIS kategori
   **Telat 1–2 hari → Rp50.000** (tanpa menekan Generate). Untuk QR yang
   tepat milik transaksi #28, temukan pinjaman terlambat dan klik
   **Lihat QRIS tagihan anggota**. Saldo tagihan diambil dari D1 oleh
   server, tidak diinput bebas oleh Admin.
7. Untuk langsung mengetes tanpa menghitung mundur, pilih
   **Sudah telat 5 menit**. Estimasi akan menjadi Rp50.000 saat itu juga.
8. Jika **belum mengembalikan buku dan belum membuat klaim pembayaran**,
   klik **Pulihkan tanggal asli** untuk mengembalikan due_at sebelumnya.
   Setelah itu cek di akun anggota bahwa tagihan kembali sesuai kondisi
   aslinya.

Untuk variasi tes, pilihan tambahan adalah tepat waktu, telat 1/3/5/7/11
hari dengan denda 0/Rp50k/Rp100k/Rp150k/Rp200k/Rp250k.

## Penting: bedakan simulasi tanggal dengan transaksi pengembalian

- Ini **bukan** mengubah waktu asli di PC atau mengubah tanggal sistem.
  Hanya tenggat transaksi pinjaman aktif di database **lokal** yang
  diubah untuk menghitung denda.
- **Jangan lakukan pengembalian atau klaim pembayaran jika ingin memulihkan
  pinjaman aslinya**. Setelah transaksi dikembalikan atau memiliki
  pembayaran/kasus rusak/hilang, tombol pemulihan akan menolak secara
  sengaja agar tidak memalsukan riwayat transaksi dan mutasi.
- Untuk mengetes pengembalian sungguhan di localhost, kamu boleh
  mengembalikan buku sesudah lewat 5 menit dan memastikan dendanya Rp50k,
  tetapi setelah itu **pengembalian tidak bisa dibatalkan** dengan
  tombol Pulihkan tanggal asli. Gunakan pinjaman uji terpisah atau backup
  database lokal bila butuh reset seluruh transaksi.
- Snapshot tenggat asli disimpan di tabel lokal
  `local_only_loan_time_snapshots`, dibuat saat pemakaian pertama.
  Row snapshot otomatis terhapus jika loan uji memang dihapus melalui
  pembersihan D1 lokal. Tidak ada migrasi atau perubahan pada remote D1.
- Hanya pengguna Owner/Admin yang login **langsung ke localhost** dapat
  mengakses API simulator. Request remote, tunnel dan akun anggota ditolak.
  Halaman fitur disembunyikan di domain publik.
- Tidak menyentuh QRIS statis merchant, akun, izin, histori pembayaran,
  denda lain, atau stok fisik.
- QRIS bernominal otomatis di Meja Kerja masih **MODE UJI** dan **bukan
  QRIS dinamis resmi GoPay**. Jangan kirim uang sungguhan melalui kode
  QR eksperimen. QRIS statis asli tetap tersedia untuk nominal manual,
  dan Admin harus memverifikasi mutasi merchant sebelum menyatakan lunas.

## Mengambil pembaruan

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull --ff-only origin main
npm run dev
```
