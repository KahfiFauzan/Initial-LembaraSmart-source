# Detail Buku dan Notifikasi Pengajuan ke Owner/Admin

## Fitur

- Sampul, judul, dan tautan di kartu buku sekarang membuka halaman detail.
- Detail menunjukkan sinopsis, penulis, ISBN, kategori, stok, jumlah halaman (jika sudah dicatat), dan tombol Ajukan Peminjaman.
- Jika belum login, tombol peminjaman mengarahkan pengguna ke form login.
- Maksimal peminjaman tetap tujuh hari; konfirmasi penyerahan buku dilakukan petugas dengan scan QR.
- Admin dan Owner dapat mengisi sinopsis serta jumlah halaman dari **Kelola Buku**. Jangan mengisi jumlah halaman berdasarkan tebakan; edisi/cetakan dapat berbeda.
- Tiga judul seed memiliki sinopsis ringkas asli. Buku lainnya yang belum dideskripsikan menampilkan pesan belum tersedia.
- Ketika anggota mengajukan peminjaman, **setiap Owner dan Admin yang sudah aktif** mendapat notifikasi tersendiri pada ikon lonceng; akun dummy staff yang belum diaktivasi tidak menjadi penerima.
- Notifikasi Owner/Admin dapat diklik untuk membuka **Sirkulasi** dengan baris pengajuan disorot dan pilihan pengajuan menunggu terisi.
- Halaman lonceng memeriksa notifikasi berkala setiap **15 detik** ketika tab aktif, juga ketika tab mendapat fokus atau lonceng dibuka; ini polling, bukan push instan.
- Migrasi 0015 menambahkan notifikasi untuk **pengajuan lama berstatus pending** kepada petugas aktif saat migrasi diterapkan. Sudah diproses (active, returned, cancelled, rejected) tidak dianggap pengajuan baru.

## Pembaruan D1 lokal

```powershell
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Migrasi 0015 mengubah kunci unik notifikasi dari `(loan_id,kind)` menjadi `(user_id,loan_id,kind)`, sehingga pemberitahuan yang sama dapat dimiliki beberapa orang tanpa berbagi status baca. Seluruh notifikasi lama disalin dan dipertahankan. Migrasi 0016 menambah metadata buku tanpa menghapus buku atau data pinjaman.

## Uji manual dua akun

1. Buka dua sesi browser yang berbeda (misalnya Chrome normal untuk Owner pribadi dan incognito untuk Rexxaz) pada `http://localhost:5173/`.
2. Dengan **Rexxaz** buka Beranda/Katalog, klik sampul buku, lihat detail, klik **Ajukan peminjaman**, pilih durasi, lalu kirim.
3. Pada akun **Owner pribadi**, buka lonceng. Notifikasi `Pengajuan peminjaman baru` berisi nama peminjam dan judul buku. Klik notifikasi untuk membuka Sirkulasi.
4. Coba juga akun Admin pribadi; masing-masing punya notifikasi dan status dibaca terpisah.
5. Pada **Kelola Buku**, edit sinopsis/jumlah halaman, simpan, lalu buka detail buku dari katalog untuk memverifikasi metadata baru.

**Catatan:** akun Rexxaz dummy hanya boleh digunakan dari localhost. Pengujian dengan ngrok memerlukan akun User bukan dummy.

## Batasan

Integrasi pengiriman email tidak menjadi bagian dari perbaikan ini; semua notifikasi staff dalam fitur ini adalah in-app. CI menguji API, migrasi SQLite, build, SSR escaping, tetapi tidak menggantikan uji browser fisik/produksi. Jangan menjalankan migrasi `--remote` sebelum proses deployment dan backup Cloudflare siap.
