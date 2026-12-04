# Cara scan dengan kamera atau alat barcode LembaraSmart

Sirkulasi menyediakan dua cara yang berbeda. **ACC selalu oleh Owner/Admin**; tidak ada scan yang otomatis menyetujui atau menyerahkan buku.

## Kamera HP / webcam

1. Login sebagai Owner/Admin dan buka **Sirkulasi**.
2. Pada tahap **01 ACC**, pilih **Buka kamera / scan QR** untuk membaca QR pengajuan `LSL-...` yang ditampilkan di HP anggota pada **Pinjaman Saya**.
3. Jika di laptop, browser harus menemukan webcam/USB webcam. Kalau webcam tidak terpasang, jangan berharap browser dapat mengambil kamera HP secara otomatis.
4. Saat diminta izin kamera, klik **Allow/Izinkan**. Jika kamera ditolak, di Chrome klik ikon pengaturan situs di kiri alamat -> **Site settings** -> **Camera** -> **Allow** dan muat ulang halaman.
5. Windows 10: **Settings -> Privacy -> Camera**, hidupkan izin akses kamera dan **Allow desktop apps to access your camera**.
6. Tutup Camera, Zoom, Meet, WhatsApp Desktop atau tab browser lain yang sedang memakai webcam.
7. Jika beberapa kamera tersedia, gunakan **Pilih kamera** lalu klik **Buka kamera / scan QR**.
8. Untuk HP yang mengakses server laptop, halaman harus HTTPS (ngrok/Cloudflare). `localhost` aman **hanya pada perangkat itu sendiri**; `http://192.168.x.x:5173` dari HP biasanya tidak diizinkan memakai kamera. Pada localhost di laptop, HTTP tetap boleh.
9. Kalau tidak bisa menggunakan kamera langsung, klik **Scan dari foto** dan pilih gambar QR/barcode yang jelas. Kode yang tidak sesuai tujuan ditolak.

Kode `LSL-` ialah **QR pengajuan**, sedangkan `LSB-` ialah **QR buku fisik**. Yang dipindai pada tahap **02 Serahkan buku** dan **03 Pengembalian** adalah kode `LSB-`.

## Scanner barcode USB/Bluetooth

Alat scanner barcode yang mendukung mode **HID/keyboard wedge** mengetik kode ke input layaknya keyboard, jadi tidak perlu mengakses browser camera API atau menghubungkan API ke scanner.

1. Colok scanner USB atau pasangkan scanner Bluetooth dalam mode Keyboard/HID.
2. Coba scan ke **Notepad**. Scanner seharusnya mengetik `LSL-...` atau `LSB-...` dan (idealnya) mengirim **Enter** di akhir. Atur **suffix CR/Enter** menggunakan buku panduan scanner bila belum aktif.
3. Di **Sirkulasi**, klik **Aktifkan input scanner USB / Bluetooth** di tahap yang tepat. Kolom mendapat fokus.
4. Scan label. Pada tahap 01 transaksi dicari otomatis saat Enter; pada tahap 03 preview pengembalian muncul otomatis saat Enter; pada tahap 02 kode buku terisi dan petugas tetap menekan **Konfirmasi penyerahan**.
5. Scanner **2D/QR imager** bisa membaca QR persegi. Scanner **1D/laser** tidak bisa membaca QR, jadi gunakan **barcode garis Code128** yang kini dicetak bersebelahan dengan QR dan memuat kode yang sama.
6. Di **QR & Label**, cetak label **Sedang (92 × 64 mm)** bila memakai scanner laser 1D agar garis lebih mudah dibaca.

### Contoh

- QR atau Code128 anggota: `LSL-00000003` -> cari pengajuan #3 -> petugas memeriksa nama/judul -> **ACC**
- QR atau Code128 buku: `LSB-000001-0001` -> pilih pengajuan yang sudah ACC -> scan -> **Konfirmasi penyerahan**
- Saat kembali: scan `LSB-000001-0001` -> tampilkan detail pengembalian -> **Selesaikan pengembalian**

## Catatan keamanan dan pengujian

- Kode QR/barcode bukan password atau otorisasi, hanya pengenal. API memverifikasi sesi petugas, status transaksi, dan kecocokan eksemplar.
- Penggunaan scanner HID bergantung pada scanner yang kompatibel serta pengaturan suffix Enter. Tidak semua model Bluetooth/USB berperilaku sama.
- Tes otomatis mengecek build, format kode, pesan kegagalan dan markup. Scanner fisik, izin OS/browser, hasil cetak label dan pembacaan kamera perlu diuji langsung di perangkat.
- Tidak diperlukan migrasi database atau seeding ulang untuk fitur ini.
