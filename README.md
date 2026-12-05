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

## Database tanpa seed otomatis

Instalasi D1 baru dimulai dengan **katalog kosong**. Migrasi hanya membuat
skema; buku contoh disimpan terpisah sebagai fixture pengujian terisolasi.

Seed lama di database D1 lokal dapat diperiksa dan dibersihkan tanpa
menghapus pinjaman, denda, QRIS, atau akun Owner/Admin/REXXAZSTORE.

```powershell
# Preview kandidat; belum menghapus data
npm run seed:clean

# Buat backup lalu hapus buku seed yang aman dihapus
npm run seed:clean -- -ConfirmCleanup
```

Judul yang pernah dipinjam, disimpan sebagai favorit, atau ditempatkan di
rak tidak dihapus. Perintah ini tidak menyentuh database remote.
Lihat [panduan hapus seed lokal](docs/HAPUS-DATA-SEED-LOKAL.md).

Seed opsional 57 judul tetap tersedia hanya jika dijalankan manual dengan
konfirmasi. Tidak ada seed otomatis pada npm run dev atau migrasi baru.

Sambutan Anggota tetap muncul setelah verifikasi akun, terpisah dari seed katalog.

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