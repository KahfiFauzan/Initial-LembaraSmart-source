# QRIS bernominal otomatis — mode uji (tanpa Midtrans)

**Penting:** ini adalah eksperimen EMV/QRIS, bukan QRIS dinamis resmi yang dikeluarkan GoPay Merchant. Meskipun QRIS memiliki nominal pada tag `54` dengan CRC valid, GoPay/aplikasi pembayaran dapat menolak QR yang dimodifikasi di luar sistem penerbit. Jangan menggunakan hasil pratinjau untuk menerima pembayaran asli sebelum GoPay memastikan mekanismenya didukung.

Referensi resmi:
- Bank Indonesia, QRIS statis dan dinamis: https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx
- GoPay Merchant: https://gopay.co.id/bantuan-merchant/pembayaran-qris/cara-menampilkan-kode-qris-di-aplikasi

## Alur untuk Owner (sekali konfigurasi)

1. Login Owner pribadi pada LembaraSmart lokal.
2. Buka **Sirkulasi → Denda & QRIS**.
3. Unggah foto asli QRIS statis GoPay Merchant milik sendiri (PNG/JPG/WebP, maksimal 350 KB).
4. Browser membaca data dari QR yang ada pada foto. Backend memvalidasi format EMV, checksum CRC, mata uang IDR, negara ID, dan nama merchant sebelum menyimpan secara lokal.
5. Setelah sukses, klik **Uji generate nominal Rp150.000**.
6. Periksa apakah pratinjau menampilkan merchant yang benar, dan *hanya untuk tes tanpa membayar*, pastikan nominal QR terbaca seperti yang diharapkan. Jika tidak, gunakan QRIS asli statis atau fitur QRIS dinamis resmi aplikasi GoPay Merchant.

Gambar QRIS dan payload mentah tidak di-commit ke GitHub; keduanya berada di D1 pada lingkungan tempat diunggah. Migrasi `0021` hanya menambah kolom data (tanpa seed, tanpa reset).

## Tagihan otomatis anggota

- Admin menambahkan **harga penggantian eksemplar rusak** di pengelolaan buku. Misalnya harga buku yang benar-benar tercatat adalah **Rp150.000**, bukan harga default semua buku.
- Ketika petugas melaporkan buku rusak, biaya penggantian mengacu ke harga yang tersimpan. Denda keterlambatan dihitung terpisah.
- Di **Pinjaman Saya → Denda & QRIS**, anggota memilih pinjaman terkait. Frontend meminta pratinjau QR ke endpoint `/api/loans/:id/qris-preview`; backend menghitung nominal dari D1, mengurangi pembayaran yang sudah diverifikasi dan yang masih menunggu konfirmasi, lalu menghasilkan QR.
- Browser **tidak bisa memilih nominal seenaknya**. Tagihan Rp150.000 akan mengisi field EMV `54` sebagai `150000`, bukan `150`.
- Jika sedang ada laporan transfer yang menunggu verifikasi, pratinjau baru diblokir untuk mengurangi risiko pembayaran ganda.
- Jika gambar QRIS belum diunggah ulang atau tidak dapat dibaca, sistem menampilkan QRIS statis asli sebagai fallback dengan nominal yang tetap perlu diisi manual.

## Buku hilang vs. buku rusak

- **Hilang:** anggota wajib mengganti **buku fisik asli, edisi/ISBN sama**, dan menyerahkan nota pembelian dari toko tepercaya, misalnya Gramedia. Sistem menyimpan **kode LSB lama → LSB pengganti** dan identitas ISBN serta nomor nota. Harga katalog Rp150.000 dapat digunakan sebagai perkiraan harga buku yang harus dibeli, tetapi tidak otomatis ditagihkan sebagai biaya kedua karena penggantian fisik tetap wajib.
- **Rusak:** petugas dapat mengenakan biaya penggantian berdasarkan harga yang terdaftar, misalnya Rp150.000, ditambah denda keterlambatan sesuai aturan bila ada. Nominal yang harus dibayar muncul di pratinjau QR.
- **Terlambat:** denda dihitung dari kebijakan yang saat ini diterapkan di proyek (Rp50.000 per blok 2 hari keterlambatan, maksimal Rp250.000). Periksa kembali kebijakan ini jika perpustakaan ingin mengubahnya.
- **Verifikasi pembayaran:** QR yang tampil **bukan bukti lunas**. Peminjam melaporkan nomor referensi; Owner/Admin memverifikasi uang benar-benar masuk ke merchant GoPay sebelum menandai terverifikasi. Tidak ada webhook settlement GoPay di mode ini.

## Jalankan lokal

Hentikan `npm run dev` dengan Ctrl+C. Lalu:

```powershell
cd "E:\Project\Flutter\LembaraSmart\LembaraSmart-GitHub"
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Jangan jalankan skrip seed ulang, jangan reset D1 lokal, dan jangan memakai `--remote` untuk uji pembayaran.

## Pengujian otomatis

- QR EMV asli wajib checksum valid, static `01=11`, negara ID, mata uang IDR.
- Output uji mengubah `01` menjadi `12`, menambahkan nominal `54`, mempertahankan identitas merchant, menghitung CRC16.
- Pengujian nilai Rp150.000 dan penolakan payload rusak, mata uang salah, nominal tidak wajar.
- API memastikan hanya Owner bisa mengganti QRIS, hanya pemilik tagihan/petugas yang bisa meminta nominal, serta nominal tidak boleh ditentukan lewat URL.
- Ini **tidak menguji kemampuan QR hasilnya menyelesaikan pembayaran ke GoPay**; pengujian tersebut memerlukan dukungan penerbit dan uji perangkat/aplikasi nyata.
