# Alur Tambah Buku, Rak Fisik, dan Grafik Owner

## Bedakan tiga hal penting
- **Katalog Buku**: daftar judul buku yang dilihat anggota. Katalog bukan formulir tambah buku.
- **Kelola Buku**: formulir judul, penulis, ISBN, jumlah eksemplar (stok),
  sampul, kategori, dan harga penggantian.
- **Rak Fisik**: lokasi penyimpanan nyata sebuah eksemplar. Contoh A-01
  (Pengembangan Diri) atau B-02 (Teknologi). Owner dan Admin memakai
  **data rak yang sama**, bukan memiliki rak masing-masing.
- **Rak Digital Saya**: daftar favorit personal, bukan lokasi buku asli dan
  bukan file e-book.

## Owner: langkah menambah buku baru
1. Login sebagai Owner → Dashboard Owner.
2. Pada bagian **Alur koleksi**, tekan **Tambah Buku**. Ini langsung
   membuka formulir baru di halaman manajemen.
3. Masukkan judul, penulis, ISBN-10/ISBN-13, kategori, jumlah eksemplar
   fisik, dan informasi opsional (sampul, sinopsis, harga penggantian).
4. Tekan **Simpan Buku**. Judul tampil di katalog. Menyimpan judul
   **belum berarti sudah punya lokasi rak fisik**.
5. Tekan **Lanjut ke Rak Fisik** atau buka Lainnya → Rak Fisik.
6. Klik **Buat Rak** (misal kode B-02, nama Teknologi, Ruang Referensi),
   atau gunakan lokasi yang sudah ada.
7. Di **Penempatan eksemplar buku ke rak**, pilih judul, lalu pilih rak
   pada setiap kode salinan fisik seperti `LSB-000001-0001`.
8. Buka **QR & Label** untuk melihat/mencetak identitas salinan.
9. Anggota mengajukan pinjaman. Admin menyetujui dan melakukan serah
   terima dengan QR. Hanya pinjaman yang benar-benar diserahkan
   masuk dalam statistik Owner.

## Admin: langkah mengajukan buku baru
1. Login sebagai Admin → Dashboard Admin.
2. Klik **Ajukan Buku Baru** pada bagian Alur koleksi.
3. Isi data judul, penulis, ISBN, stok, dan informasi yang diperlukan;
   klik **Ajukan buku baru**.
4. Owner membuka Dashboard Owner → Pengajuan dari Admin → **Setujui**.
5. Setelah disetujui, Admin bisa membuka **Rak Fisik** dan memilih
   lokasi setiap eksemplar fisik. Admin tidak dapat langsung menambahkan
   judul ke katalog tanpa persetujuan Owner.
6. Saat anggota meminjam, petugas mencatat salinan yang diserahkan.

## Kapan menggunakan tombol Tambah Rak?
- **Tambah Buku** = menambah judul pada katalog, contohnya `Clean Code`.
- **Buat Rak** = menambah lokasi penyimpanan, contohnya `B-02 · Teknologi`.
- **Penempatan eksemplar** = menetapkan `LSB-...` tertentu ke `B-02`.
- Tidak perlu membuat rak baru untuk setiap judul: satu rak bisa berisi
  banyak judul dan banyak eksemplar.

## Grafik Owner ada di mana?
- Dari Dashboard Owner: pilih **Lihat Grafik Peminjaman**.
- Dari menu Lainnya: buka **Grafik Peminjaman**.
- Pilih empat periode saja: **Harian**, **Mingguan**, **Bulanan**, **Tahunan**.
  Setiap tab memperlihatkan grafik serta tabel jumlah peminjaman.
- Angka berasal dari waktu **buku diserahkan**, bukan jumlah pengajuan.
  Jika semua angka 0, berarti belum ada transaksi serah terima pada
  periode tersebut. Jangan menggunakan data dummy untuk analitik produksi.

## Bila fitur baru tidak terlihat di komputer
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull origin main
npm install
npm run dev
```
Buka `http://localhost:5173` lalu refresh paksa dengan `Ctrl+Shift+R`.
Tidak perlu mereset database atau migrasi baru untuk perubahan alur UI ini.
