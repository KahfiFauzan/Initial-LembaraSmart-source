# Hapus database seed LembaraSmart — khusus D1 lokal

Seed LembaraSmart terdiri dari tiga judul contoh migrasi lama, 57 judul
demo opsional, enam rak contoh, tiga akun uji, dan 25 skenario pinjaman.
Setelah update, migrasi awal tidak lagi memasukkan buku apa pun.
File data contoh tetap dipakai oleh tes terisolasi, bukan oleh aplikasi.

## Bersihkan katalog seed yang sudah ada

1. Tarik perubahan repository: git pull --ff-only origin main
2. Buka terminal PowerShell pada root proyek dan jalankan:

```powershell
# Hanya pratinjau; tampilkan buku kandidat dan buku yang dilindungi
npm run seed:clean

# Backup D1 LOCAL terlebih dahulu, lalu hapus kandidat yang aman
npm run seed:clean -- -ConfirmCleanup
```

Backup SQL disimpan dalam Documents/LembaraSmart-D1-Backups. Skrip tidak
menerima parameter remote dan tidak mengubah Cloudflare D1 produksi.

Hanya judul seed yang identitas judul/penulis/ISBN/stoknya tidak berubah,
belum pernah dipinjam, belum ada dalam favorit, belum punya permohonan
perubahan, belum memiliki cover unggahan, serta tidak memiliki eksemplar
yang telah ditempatkan atau ditarik yang akan dihapus.

Rak contoh A-01 s.d. C-02 juga dihapus hanya bila identitasnya masih
sama persis dengan seed dan tidak berisi buku. Jika buku pernah dipakai
REXXAZSTORE, buku dan seluruh transaksinya **dipertahankan**.

## Jika ada 25 skenario pinjaman test

```powershell
npm run seed:testcases:clean
```

Skrip di atas adalah pembersih skenario uji yang terpisah. Jika belum
pernah membuat 25 skenario, jangan jalankan perintah ini.

## Yang tidak dihapus

- Akun Owner, Admin, dan REXXAZSTORE.
- Riwayat transaksi, denda, QRIS, verifikasi pembayaran, dan bukti kasus.
- Buku nyata atau buku contoh yang sudah digunakan/diedit.
- Database remote/produksi.

Git pull saja tidak mengubah isi D1 yang sudah terisi. Perintah cleanup
harus dijalankan **di komputer dengan data lokal tersebut**.
