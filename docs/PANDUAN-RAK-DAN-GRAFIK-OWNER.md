# Rak Fisik dan Grafik Owner — LembaraSmart

## Dashboard Owner
Pada **Dashboard Owner**, bagian **Statistik peminjaman** ditampilkan sebelum
daftar persetujuan perubahan buku agar grafik mudah ditemukan.

Grafik mempunyai **tepat empat pilihan**:
- **Harian** — 7 hari terakhir, jumlah buku diserahkan per tanggal.
- **Mingguan** — 8 minggu terakhir, jumlah buku diserahkan per minggu.
- **Bulanan** — 12 bulan terakhir, jumlah buku diserahkan per bulan.
- **Tahunan** — 5 tahun terakhir, jumlah buku diserahkan per tahun.

Di bawah grafik ada **tabel rekap** dengan jumlah peminjaman setiap periode
serta jumlah total. Angka dihitung hanya dari transaksi dengan `issued_at`
(buku betul-betul diserahkan kepada anggota). Pengajuan yang belum diserahkan
tidak dihitung. Waktu menggunakan zona WIB.

Jika grafik kosong atau bernilai 0, berarti belum ada serah-terima buku
tercatat untuk periode tersebut. **Tidak ada peminjaman dummy yang dibuat**.

> Rentang laporan berbeda dari jangka waktu pinjam buku.
> Anggota tetap maksimal meminjam selama 7 hari per transaksi.

## Rak Fisik ketika masih kosong
Halaman **Rak Fisik** kini menampilkan enam contoh lokasi:
- A-01: Fiksi dan Novel
- A-02: Pengembangan Diri
- B-01: Sejarah dan Referensi
- B-02: Teknologi
- C-01: Bisnis dan Keuangan
- C-02: Pendidikan

Keenam kartu ini pada awalnya adalah **pratinjau**, bukan data rak tersimpan.
Untuk menggunakan contoh itu:

1. Buka aplikasi lokal di `http://localhost:5173` dan masuk sebagai **Owner**.
2. Masuk menu **Rak Fisik**.
3. Tekan **Isi 6 rak contoh di database lokal** lalu konfirmasi.
4. Rak contoh disimpan di D1 **lokal**. Beberapa eksemplar buku contoh
   yang belum punya lokasi otomatis ditempatkan sesuai jenisnya.
5. Admin dan Owner selanjutnya dapat mengubah lokasi setiap eksemplar.

Tombol ini secara sengaja ditolak oleh server di website online dan untuk
akun Admin/Anggota. Di server publik, tambah rak yang nyata secara manual
melalui tombol **Tambah rak**.

Mekanisme ini tidak menghapus peminjaman, tidak mengubah stok, tidak memindah
eksemplar yang sudah ditempatkan, dan tidak memindahkan buku yang sedang dipinjam.

### Menjalankan update di komputer
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull origin main
npm install
npm run dev
```
