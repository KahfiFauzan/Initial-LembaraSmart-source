# Sirkulasi, ACC, Scan QR, dan Cetak Label Buku

## Alur final

1. **Anggota:** pilih buku -> Ajukan Peminjaman (1 sampai 7 hari). Status internal `pending`, belum disetujui.
2. **Owner/Admin:** menu **Sirkulasi** -> **01 Persetujuan pengajuan** -> klik **ACC pengajuan** atau **Tolak**. QR pengajuan dari anggota bisa dipindai terlebih dahulu untuk mencari transaksi, tetapi **scan tidak wajib**.
3. **Owner/Admin:** di **02 Serahkan buku fisik**, pilih pengajuan yang sudah di-ACC, lalu **scan label QR fisik** pada eksemplar yang diserahkan dan klik **Konfirmasi penyerahan**. Sistem memastikan kode cocok dengan judul dan eksemplar tidak sedang dipinjam. Baru di tahap ini status berubah menjadi `active`, stok berkurang, dan waktu pengembalian dihitung.
4. **Owner/Admin:** di **03 Pengembalian buku**, scan kode QR -> klik **Periksa transaksi** -> lihat nama peminjam, judul, tenggat, dan estimasi denda -> **Selesaikan pengembalian**. Setelah konfirmasi, status berubah menjadi `returned` dan stok bertambah.

> Catatan teknis: `approved` **bukan** status SQL yang baru. Rekam tetap berstatus `pending` dengan `approved_at` dan `approved_by` terisi. Ini mempertahankan relasi, indeks, histori, serta data pinjaman lama. UI menampilkan `Disetujui, tunggu QR`.

ACC bukan reservasi buku yang sudah diserahkan. Backend membatasi jumlah ACC pending terhadap stok tersedia dan melakukan validasi ulang stok/identitas copy saat checkout.

## QR pengajuan untuk anggota (baru)

- **Anggota** membuka menu **Pinjaman Saya**. Pada pengajuan yang masih menunggu ACC, sudah disetujui, atau sedang dipinjam, muncul **QR Peminjaman Saya** ukuran kecil yang langsung dapat dipindai.
- Tombol **Perbesar & tampilkan QR** membuka QR besar di layar HP, berikut nama, judul buku, durasi dan status. Di riwayat juga ada tombol **Lihat QR**.
- QR pengajuan berisi **referensi transaksi saja** dengan format `LSL-00000001` (contoh untuk ID pengajuan 1). Tidak berisi email, sandi, token atau link login.
- **Owner/Admin** membuka Sirkulasi -> **01 Persetujuan pengajuan** -> **Scan QR pengajuan dari anggota**. Petugas dapat memindai kamera atau memasukkan kode `LSL-...` untuk mencari transaksi, melihat nama peminjam/judul/status, lalu klik **ACC pengajuan ini** bila layak.
- **Scan QR pengajuan tidak otomatis melakukan ACC**, dan tidak bisa dipakai oleh user biasa untuk melihat transaksi orang lain.
- Sesudah ACC, tahap penyerahan tetap harus **scan QR buku fisik** (`LSB-000001-0001` misalnya), bukan QR pengajuan.
- Untuk kembali, gunakan **QR buku fisik** dan lakukan preview transaksi sebelum menyelesaikan pengembalian.

**Tips tes dua perangkat:** untuk pengujian lokal, login Rexxaz pada incognito `localhost`, tampilkan QR pengajuan. Login Owner pribadi pada browser/sesi lain untuk scan QR tersebut. Jika memakai dua HP dan ngrok, gunakan akun non-dummy; akun dummy sengaja ditolak lewat tunnel. Webcam pada satu PC tidak dapat memindai QR yang tampil di layar yang sama tanpa kamera/perangkat kedua, jadi gunakan kode `LSL-...` secara manual sebagai alternatif.

## Halaman QR & Label Buku

Menu **QR & Label** hanya terlihat oleh Owner/Admin aktif.

- Daftar setiap eksemplar dengan judul, kode unik seperti `LSB-000001-0001`, rak, dan status tersedia/dipinjam/ditarik
- Filter judul dan status; preview QR ukuran besar
- Cetak **satu label** atau **semua hasil filter** ke A4 (maksimal 150 per batch)
- Pilih label kecil **62 × 46 mm** (3 kolom A4) atau sedang **92 × 64 mm** (2 kolom A4)
- QR berisi **kode eksemplar**, bukan link login/identitas pengguna dan tidak memuat token
- **Default satu QR kotak per label**. Barcode garis Code128 hanya ditambahkan bila petugas mencentang **Tambahkan barcode garis (opsional, scanner laser 1D)** sebelum mencetak
- Kode copy **tidak berubah** ketika buku dipindahkan ke rak lain
- Cetak melalui browser `window.print()`: jika tidak memiliki printer, gunakan **Save as PDF**; lembar cetak terpisah dari navbar, daftar, dan dark mode

## Jalankan pada database lokal

Hentikan server development dengan `Ctrl + C`, lalu:

```powershell
cd "E:\Project\Flutter\LembaraSmart\LembaraSmart-GitHub"
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Migrasi terbaru adalah `0017_two_step_loan_approval.sql`: hanya menambah kolom ACC dan memperkuat trigger checkout. **Tidak melakukan seed ulang**, tidak menghapus akun maupun riwayat. Jangan gunakan `--remote` sebelum strategi backup/deployment Cloudflare selesai.

## Skenario uji manual

1. Chrome biasa: login **Owner pribadi**; Chrome Incognito: login **User dummy Rexxaz** pada `http://localhost:5173`.
2. User buka detail buku, ajukan peminjaman. Owner menerima lonceng (hingga 15 detik) dan melihat **Menunggu ACC** di Sirkulasi.
3. Owner coba scan/checkout sebelum ACC -> ditolak; lalu klik **ACC**. User mendapat notifikasi pengajuan disetujui.
4. Owner buka **QR & Label** -> pilih judul -> **Cetak label ini** -> pada dialog Chrome pilih **Save as PDF** -> pastikan hanya label yang tampil dan QR bisa dibaca.
5. Owner kembali ke **Sirkulasi** -> pilih pengajuan ACC -> scan kode pada label tercetak (atau ketik kode yang benar) -> **Konfirmasi penyerahan**. Tanggal pengembalian dan stok berubah.
6. Untuk pengembalian, scan QR -> **Periksa transaksi** -> cocokkan nama dan judul -> **Selesaikan pengembalian**. Stok kembali.
7. Coba **Cetak semua label (A4)** di halaman QR. Periksa posisi, ukuran, teks judul, dan rak.
8. Coba metode dari HP via ngrok menggunakan akun **bukan dummy**, di HTTPS untuk mengizinkan kamera. Jangan menguji dengan data asli saat mengakses dev server melalui tunnel.

## Yang otomatis diuji

- SQL migrasi menjaga histori, mewajibkan ACC sebelum checkout, stok tetap atomik
- API: autentikasi dan otorisasi ACC, penolakan checkout langsung tanpa ACC, pemberitahuan pengguna, peran staff, preview pengembalian, dan pembacaan inventaris
- QR label: render SVG dan escaping metadata, aturan CSS print terpisah
- Build TypeScript/React, lint dan audit npm dependency

**Batas:** pengujian otomatis bukan bukti bahwa dialog cetak Chrome, scanner kamera HP, atau hasil kertas fisik sudah diverifikasi; ketiganya tetap membutuhkan uji perangkat lokal sesuai langkah di atas.
