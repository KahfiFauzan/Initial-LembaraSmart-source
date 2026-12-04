# LembaraSmart

LembaraSmart adalah proyek aplikasi pengelolaan perpustakaan
dan peminjaman buku berbasis web yang dikembangkan sebagai
bagian dari portofolio pengembangan perangkat lunak.

## Tech Stack

- React
- TypeScript
- Vite
- Cloudflare Workers
- Cloudflare D1
- Wrangler

## Fitur

Fitur yang dikembangkan mencakup:

- Login dan registrasi anggota
- Manajemen buku dan stok
- Dashboard perpustakaan
- Hak akses owner, admin, dan anggota
- Pengelolaan profil pengguna

Fitur dalam pengembangan:

- Manajemen rak buku
- Peminjaman dan pengembalian buku
- Barcode scanning
- Riwayat transaksi
- Notifikasi pengingat pengembalian

## Login Google dan OTP email

LembaraSmart mendukung login email/password, OTP pendaftaran dan reset,
serta login Google Firebase. OTP login tambahan melalui email dapat diaktifkan
setelah pengiriman email Resend dikonfigurasi.

Panduan konfigurasi dan tes di HP:
[Google Login, Gmail OTP, dan Password Reset](docs/LOGIN-GOOGLE-OTP-EMAIL-HP.md).

> Jangan menyimpan API key Resend, password, atau .dev.vars di repository.
> Mengubah source di GitHub tidak otomatis mengaktifkan layanan email cloud.

## Instalasi

Pastikan Node.js dan npm sudah terinstal.

Clone repository:

git clone https://github.com/KahfiFauzan/Initial-LembaraSmart-source.git

Masuk ke folder project:

cd Initial-LembaraSmart-source

Instal dependency:

npm install

Jalankan development server:

npm run dev

## Database

Database menggunakan Cloudflare D1.

Terapkan migrasi lokal:

npx wrangler d1 migrations apply lembarasmart-db --local

Konfigurasi binding database harus sesuai dengan
file konfigurasi Wrangler.

## Build

npm run build

## Catatan

Project ini masih dalam tahap pengembangan.
Jangan menggunakan akun atau data sensitif untuk pengujian publik.

## Developer

Kahfi Fauzan Habibi

Portfolio:
https://kahfifauzan.github.io/