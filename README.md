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

## Konfigurasi lokal tanpa membocorkan API key

Repository **hanya** menyimpan dua template dummy:
- `.env.example` untuk Firebase Web (React/Vite)
- `.dev.vars.example` untuk Firebase Project ID, Resend OTP, dan Worker

Nilai aslinya berada di `.env.local` dan `.dev.vars`, yang sudah
dikecualikan oleh `.gitignore`. Jangan mengganti file asli dengan contoh
setiap kali melakukan `git pull`. Jika sudah ada, biarkan apa adanya.

**Perbarui kode dengan aman** melalui PowerShell di folder proyek:

```powershell
.\scripts\safe-pull.ps1
```

Skrip mem-backup konfigurasi lokal ke folder Documents di luar repo, mengecek
agar branch remote tidak melacak file rahasia, kemudian melakukan fast-forward
ke `main`. Alternatif biasa adalah `git pull --ff-only origin main`
jika working tree bersih dan rahasia sudah diabaikan Git.

Untuk menguji aturan ignore:

```powershell
git check-ignore .env.local .dev.vars
```

Kedua nama file seharusnya tampil. **Jangan** gunakan `git add -f` untuk
file rahasia. Jika suatu secret pernah terunggah pada riwayat Git, menghapus
file saat ini tidak menghapus secret dari riwayat: rotasi/revoke secret itu.

## Buku dummy dan sambutan anggota baru

Ada seed **LOKAL** terpisah untuk 60 judul pada database tester baru:
3 buku awal, 9 contoh tambahan, dan 48 judul fiksi orisinal untuk simulasi.
Judul fiksi tersebut bukan publikasi nyata; ISBN 9780000001xxx adalah
identitas simulasi yang lolos pemeriksaan digit tetapi bukan ISBN terdaftar.
Harga penggantian dan jumlah halaman fiksi juga ilustrasi tester.

Setelah menarik perubahan repository, jalankan pada PowerShell:

```powershell
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
.\scripts\seed-local-demo-books.ps1 -ConfirmSeed
npm run dev
```

Skrip seed membuat backup D1 di `Documents\LembaraSmart-D1-Backups`
sebelum menyisipkan judul baru. Tidak mereset akun, riwayat peminjaman,
saldo denda, atau QRIS. Menjalankan ulang skrip tidak menggandakan
buku berdasarkan ISBN ataupun menambah stok buku lama yang telah berubah.

Ketika akun baru selesai verifikasi OTP (atau akun Google baru
pertama kali dibuat), halaman Beranda menampilkan sambutan
"Selamat bergabung di LembaraSmart" dengan tombol menuju katalog
dan rak tersimpan. Tampilan ini bisa ditutup dan tidak muncul
berulang kali pada setiap login.

## Profil dan keamanan akun

Klik avatar/ikon akun di kanan atas, pilih **Edit profil & keamanan**:
- Ubah nama tampilan tanpa mengubah alamat email, ID, atau hak akses.
- Ubah password LembaraSmart dengan memasukkan password lama.
- Untuk akun yang dibuat langsung dari Google, buat password
  LembaraSmart **terpisah** dengan verifikasi OTP melalui email.
  Ini tidak mengubah password akun Google.
- "Lupa password" menggunakan Resend jika `RESEND_API_KEY`
  dan `MAIL_FROM` benar-benar termuat oleh Worker. Saat membuka
  website lewat ngrok, kredensial email harus tersedia; fallback
  kode OTP di terminal hanya untuk host localhost/127.0.0.1.
- Setelah mengubah/reset password, semua sesi akun di D1 dicabut,
  dan pengguna perlu masuk lagi.

Semua API Key Resend dan secret OTP hanya untuk `.dev.vars`
atau Cloudflare Worker secrets. Template `.dev.vars.example`
sengaja dummy dan tidak mengirim email.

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