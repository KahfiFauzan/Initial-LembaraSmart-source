# Testcase peminjaman otomatis — D1 LOKAL SAJA

Ini adalah **data simulasi**, bukan transaksi atau pembayaran sungguhan.
Satu perintah membuat 25 skenario pada enam anggota TEST dan satu Admin TEST,
tanpa perlu klik tambah pinjaman satu per satu.

## Jalankan di PowerShell Windows

Sebelum menjalankan, lakukan `git pull origin main` dan `npm install`
agar skrip ada di komputermu. Dari folder proyek:

```powershell
npm run seed:testcases
```

Perintah melakukan secara otomatis:
1. Memastikan migrasi **D1 lokal** sudah diterapkan.
2. Membuat **backup D1 lokal** ke Documents/LembaraSmart-D1-Backups.
3. Membuat enam anggota TEST + satu Admin TEST dengan password **acak**;
   password **dicetak di terminal**, bukan disimpan di GitHub.
4. Menambahkan buku berlabel **[TEST]** dan eksemplar fisik yang terpisah
   dari buku asli sehingga stok lama tidak berubah.
5. Menyiapkan semua status pengajuan, ACC, serah-terima, pengembalian,
   denda, buku hilang, kerusakan, dan status pembayaran simulasi.
6. Menampilkan ringkasan jumlah tiap status.

**Catat password dari terminal.** Password itu berlaku untuk semua akun TEST
dan akan diganti saat menjalankan seed ulang. Admin TEST bisa digunakan untuk
melihat meja kerja dan memproses kasus. Owner pribadi yang sudah ada tetap ada
dan tidak diubah.

Atau jalankan skrip PowerShell langsung:
```powershell
.\scripts\seed-local-loan-testcases.ps1 -ConfirmSeed
```

Jangan pernah menambahkan `--remote`. Script memang **hanya** memanggil
`wrangler d1 ... --local`.

## Akun dan contoh yang muncul

Password semua akun berikut sama dengan password random yang dicetak terminal.

| Login email | Isi testcase |
|---|---|
| `ls-test-a@demo.invalid` | Belum ACC, sudah ACC tetapi belum diserahkan, sedang dipinjam normal |
| `ls-test-b@demo.invalid` | Sudah kembali; terlambat 1/3/5/7/11 hari; riwayat dua minggu, bulan lalu, dua bulan lalu, tahun lalu |
| `ls-test-c@demo.invalid` | Sedang dipinjam dan terlambat 1, 3, 5 hari |
| `ls-test-d@demo.invalid` | Sedang dipinjam dan terlambat 7, 11 hari; satu buku jatuh tempo besok |
| `ls-test-e@demo.invalid` | Buku hilang **belum dibayar**, buku rusak belum dibayar, laporan pembayaran rusak masih menunggu verifikasi |
| `ls-test-f@demo.invalid` | Buku hilang **Rp150.000 terverifikasi (SIMULASI)**, buku hilang diganti eksemplar asli, buku rusak sudah dibayar |
| `ls-test-admin@demo.invalid` | Login Admin untuk memeriksa semua laporan di dashboard dan Sirkulasi |

Setiap pengguna yang masih memiliki pinjaman terbuka memiliki **maksimal tiga**;
pinjaman yang sudah dikembalikan tidak dihitung sebagai pinjaman terbuka.

## Perhitungan keterlambatan yang digunakan kode saat ini

> Kebijakan aktif masih **Rp50.000 per blok dua hari** keterlambatan
> (dibulatkan ke atas), dengan batas maksimum Rp250.000.
> Tidak otomatis berubah menjadi Rp50.000 per hari.

| Sudah terlambat | Tagihan contoh |
|---|---:|
| 1 hari | Rp50.000 |
| 3 hari | Rp100.000 |
| 5 hari | Rp150.000 |
| 7 hari | Rp200.000 |
| 11 hari | Rp250.000 (batas) |

Untuk keterlambatan yang **masih aktif**, nominal akan terus dihitung
berdasarkan jam sekarang ketika pengguna membuka halaman Denda. Jika
contoh dibiarkan beberapa hari, angka akan naik sesuai kebijakan, sehingga
angka pada tabel di atas adalah **nominal saat testcase baru dibuat**.

## Di mana memeriksanya?

- **Akun anggota**: menu **Pinjaman Saya**, lalu **Tagihan & Denda Saya**
  (`http://localhost:5173/denda`). Lihat perbedaan pending, ACC,
  aktif, kembali, denda.
- **Akun Admin**: Dashboard Admin → **Denda, buku rusak, dan buku hilang**.
  Lihat tab laporan pembayaran dan kasus yang masih terbuka.
- **Akun Owner**: Dashboard Owner → meja kasus dan **Grafik Peminjaman**.
  Seed menciptakan riwayat 14/35/70/370 hari supaya grafik
  Harian/Mingguan/Bulanan/Tahunan tidak kosong.

## Catatan keamanan

- Semua email dummy menggunakan `.invalid`; tidak ada alamat Gmail nyata.
- Pembayaran berstatus **verified** di sini adalah **rekaman simulasi
  database lokal**, *bukan* hasil transfer GoPay dan *bukan* bukti settlement.
- Script tidak mengunggah QRIS, tidak menyentuh D1 remote, tidak membuat
  pembayaran sungguhan, dan tidak memanggil API untuk mengirim email.
- Tidak menghapus akun, buku, rak, pinjaman, atau riwayat yang sudah ada.
  Jika dijalankan ulang, testcase lama **tidak dibuat ganda dan tidak
  dikembalikan ke status awal**, tetapi password akun TEST di-reset.
- File SQL sementara yang mengandung hash password dihapus setelah
  pemasangan. Backup lokal bersifat sensitif; **jangan commit ke GitHub**.
- Kalau mau testcase kembali ke kondisi awal setelah mengubahnya, gunakan
  cadangan D1 lokal sebelum tester bekerja atau gunakan DB lokal baru.
  Seed ulang tidak menghapus perubahan simulasi yang sudah diproses.


## Menghapus semua testcase setelah mencoba di localhost

Sesudah selesai melihat dashboard User/Admin/Owner, **jangan** reset seluruh
database D1. Perintah di bawah menghapus hanya 25 pinjaman fixture, buku
`[TEST]`, salinan fisiknya, pembayaran simulasi, dan tujuh akun `@demo.invalid`.

```powershell
npm run seed:testcases:clean
```

Sebelum menghapus, skrip membuat **backup D1 lokal** dalam
`Documents/LembaraSmart-D1-Backups`. Ia hanya menggunakan `--local`, dan
menolak cleanup jika akun tester sudah kamu pakai untuk meminjam buku
sungguhan, mengelola transaksi nyata, atau akun asli memiliki pinjaman
pada buku `[TEST]`. Periksa kasus itu secara manual terlebih dulu;
**jangan memaksa penghapusan**.

Backup disimpan, bukan otomatis dihapus. Password dan transaksi nyata
tidak dipindahkan ke backup remote. Setelah selesai, refresh
`http://localhost:5173`. Owner/Admin asli, katalog asli, rak,
dan pinjaman di luar testcase tetap ada.

> Untuk mengisi kembali testcase setelah dibersihkan, jalankan
> `npm run seed:testcases` lagi. Akan dibuat akun dan password TEST baru.

