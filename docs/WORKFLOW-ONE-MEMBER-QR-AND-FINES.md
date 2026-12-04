# LembaraSmart — alur satu QR anggota, buku rusak/hilang, denda dan QRIS

## Aturan tester

- Batas **3** pengajuan menunggu atau pinjaman aktif per anggota (gabungan), maksimal **7 hari** per pinjaman.
- Kartu anggota mempunyai satu QR permanen **LSU-...**. Pengajuan buku tidak memerlukan QR baru.
- Scan QR anggota **tidak mengizinkan** transaksi otomatis. Petugas harus login sebagai Owner/Admin, memeriksa nama dan pengajuan, memilih kode eksemplar fisik, lalu menekan **Konfirmasi pinjam & catat kode buku**.
- **QR buku fisik tidak perlu dipindai** untuk checkout. Kode inventaris **LSB-...** tetap dicatat oleh sistem.
- Saat pengembalian, pilih pinjaman dari akun anggota dan cocokkan kode LSB pada fisik. Petugas wajib mengonfirmasi barang diterima.
- Denda terlambat **Rp50.000 per dua hari keterlambatan atau bagiannya**; 1–2 hari = Rp50.000; 3–4 hari = Rp100.000; 5–6 hari = Rp150.000. Batas keterlambatan Rp250.000.
- Buku **rusak**: petugas memeriksa fisik, mencatat deskripsi kondisi, mengenakan harga penggantian yang disimpan di **Kelola Buku** (contoh Rp120.000), terpisah dari denda keterlambatan. Biaya dibekukan pada saat pemeriksaan; eksemplar tidak tersedia kembali dan harus ditarik setelah pelunasan terverifikasi.
- Buku **hilang**: anggota harus menyerahkan buku **asli dengan ISBN/edisi yang sama** dan bukti pembelian, misalnya dari Gramedia. Petugas memeriksa keaslian fisik sebelum menerima. Sistem menyimpan kode LSB buku **hilang → pengganti** (nomor baru), toko, ISBN, nota, petugas dan waktu penerimaan.
- ISBN bukan nomor unik eksemplar; kode **LSB-...** merupakan nomor inventaris setiap buku fisik.
- QRIS: Owner mengunggah gambar **QRIS statis sendiri**, anggota membayar nominal yang dihitung aplikasi dan melaporkan referensi. Petugas memeriksa **mutasi merchant** sebelum mengonfirmasi lunas. Klaim pembayaran tidak otomatis membuat status lunas.
- Jika Owner memiliki aplikasi GoPay Merchant, bisa membuat QRIS **bernominal tetap** melalui menu **Tagih via QRIS** → masukkan angka (misalnya 120000) → **Buat Tagihan QRIS**. Ini tindakan manual di aplikasi merchant; halaman website belum terintegrasi dengan API merchant. Lihat [bantuan resmi GoPay](https://gopay.co.id/bantuan-merchant/qris-merchant/cara-menampilkan-qris).
- Jangan berusaha membuat QRIS dinamis pembayaran riil dengan mengedit gambar statis lalu menganggapnya valid. Jika ingin otomatis dari website, integrasi penyedia pembayaran resmi dan notifikasi/verifikasi transaksi diperlukan.

## Contoh perhitungan

Buku *Atomic Habits*, kode inventaris `LSB-000001-0001`, harga penggantian terdaftar Rp120.000:

- Tepat waktu dan utuh: Rp0
- Terlambat 2 hari, utuh: Rp50.000
- Terlambat 3 hari, utuh: Rp100.000
- Rusak dan tepat waktu: Rp120.000
- Rusak saat terlambat 3 hari: Rp120.000 + Rp100.000 = **Rp220.000**
- Hilang: buku pengganti asli, edisi/ISBN sesuai, plus denda telat yang berlaku

## Reset catatan TEST lokal, bukan database production

**Tidak perlu seed ulang**. Migrations tidak menghapus akun Owner/Admin/User atau judul buku. Perintah berikut hanya berlaku pada laptop lokal; bukan Cloudflare remote:

```powershell
cd "E:\Project\Flutter\LembaraSmart\LembaraSmart-GitHub"
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
# Hentikan npm run dev terlebih dahulu.
powershell -ExecutionPolicy Bypass -File .\scripts\reset-local-test-loans.ps1 -ConfirmReset
npm run dev
```

Script di atas akan melakukan **export backup D1 ke Documents/LembaraSmart-D1-Backups sebelum menghapus data** lalu menghapus semua transaksi pinjam, notifikasi pinjam, laporan kerusakan/kehilangan, dan klaim denda **lokal**. Data anggota, password, Owner, Admin, buku, ISBN, cover, rak dan QRIS tetap dipertahankan. Pada buku pernah hilang/rusak, eksemplar fisik yang sudah pensiun tetap tercatat pensiun; stok disesuaikan ke jumlah eksemplar yang belum pensiun. Jangan pakai `--remote` untuk reset. Backup berisi data pribadi, jangan push ke GitHub.

Perintah ini sengaja tidak dijalankan otomatis oleh migration atau `npm run dev`.
