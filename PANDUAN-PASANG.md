# LembaraSmart v5 — Refaktor React + OTP + QR/Barcode + Peminjaman Buku Fisik

**Sumber:** proyek LembaraSmart yang diunggah pengguna 30 November 2026. Tidak mengganti database, tidak menghapus akun.

## Apa yang berubah

- Kode React sudah dipisahkan ke `src/components`, `src/features`, `src/shared`, dan `src/styles`.
- Header dan katalog mengikuti referensi visual Figma v5: logo monogram v5 asli, navy `#112D46`, biru `#3B779A`, biru lembut `#6CA9C2`, krem `#F6F3EB`.
- Cover mockup asli dari *LembaraSmart Design Kit v5* dipakai sebagai fallback untuk judul yang cocok. Foto upload admin tetap diutamakan.
- Registrasi baru: OTP email 6 digit -> verifikasi -> barulah akun D1 dibuat. Akun D1 lama dan role Owner/Admin dipertahankan.
- Email verifikasi HTML menggunakan logo horizontal asli serta penjelasan tentang peminjaman **buku fisik**.
- Manajemen sirkulasi: pengajuan, persetujuan petugas, QR dan Code128 unik per eksemplar, scan kamera, pengembalian, stok otomatis, status pinjaman, label cetak.
- Migrasi baru `0007_registration_otp.sql` dan `0008_circulation_copies.sql`; tidak menghapus user/books/favorites.

## Cara memasang di Windows (PowerShell VS Code)

1. Simpan backup kode yang sudah dibuat (`LembaraSmart-Kode-Sekarang.zip`). Sebaiknya backup D1 lokal juga menggunakan perintah Wrangler export sesuai versi CLI kamu.
2. Ekstrak isi `LembaraSmart-v5-Upgrade-Patch.zip` **langsung ke folder proyek yang sekarang** (`E:\Project\Flutter\LembaraSmart\lembarasmart`) dengan menimpa file yang namanya sama. Jangan membuat proyek baru.
3. **Jangan menghapus `.env.local`, `.dev.vars`, `.wrangler`, `node_modules`, atau database lokal.** ZIP patch tidak memuat file rahasia ini.
4. Jalankan dari folder proyek:

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run build
npm run dev
```

Jika server Vite lama berjalan, gunakan server yang sudah ada atau hentikan prosesnya sebelum `npm run dev` ulang.

5. Buka `http://localhost:5173/`, lalu Ctrl+Shift+R untuk refresh total.

## Pengujian cepat

- **Catalog:** pastikan logo v5, grid sampul, filter kategori, favorit, dan login tetap muncul.
- **Owner:** login akun Owner lama, cek menu Manajemen Pengguna; admin lama juga tetap dipertahankan.
- **Register:** gunakan email uji yang belum ada di D1. Jika `RESEND_API_KEY/MAIL_FROM` belum diisi, kode OTP lokal terlihat di terminal Vite/Worker pada `[LEMBARASMART LOCAL]`.
- **OTP:** masukkan 6 digit dalam 5 menit untuk mengaktifkan akun. Pendaftaran **tidak** langsung login sebelum diverifikasi.
- **Pinjam:** masuk sebagai anggota, klik Ajukan Peminjaman pada buku yang punya stok. Menu Peminjaman akan menunjukkan status `Menunggu petugas`.
- **Label QR:** masuk Owner/Admin, buka Sirkulasi, pilih buku, cetak label QR + Barcode Code128 yang unik untuk tiap eksemplar. Tempel pada buku fisik.
- **Serahkan:** pilih pengajuan dan scan/ketik `LSB-000001-0001` sesuai label buku. Stok berkurang setelah dikonfirmasi petugas.
- **Kembali:** scan/ketik label yang sama di bagian pengembalian. Stok bertambah, status berubah menjadi dikembalikan.
- **Forgot Password:** login lama dan pemulihan berbasis OTP D1 tetap ada.

## Email sungguhan

Perlu `RESEND_API_KEY` dan `MAIL_FROM` dari sender domain yang sudah diverifikasi oleh layanan email (Resend). Jangan letakkan token rahasia di `src/firebase.ts` atau `.env.local`; gunakan secret Worker. Logo email menggunakan URL publik `/lembarasmart-horizontal.png` dari situs yang sudah dideploy. Gambar dari localhost tidak akan dapat dimuat Gmail dari perangkat lain.

## Perhatian

- Kebijakan lama pinjam pada kode contoh dibatasi ke 1 atau 2 hari. Simulasi denda saat telat = Rp50.000/hari (maksimal Rp250.000). **Ini hanya placeholder kebijakan, bukan tarif otomatis yang harus dibayar.** Sesuaikan setelah diputuskan secara eksplisit.
- Status `pending` tidak mengunci stok fisik; stok berkurang saat petugas menyerahkan buku. Jika stok habis saat konfirmasi, petugas harus menolak/menunda pengajuan.
- Mengurangi stok lewat form Admin tidak otomatis menghapus label QR lama; buat proses pensiun eksemplar bila diperlukan.
- Register via OTP D1 **terpisah** dari akun Firebase Authentication; Google sign-in/Firebase token verification belum diintegrasikan. Jangan menghapus Firebase konfigurasi sebelum memutuskan arsitektur akhir.
- Paket ini adalah **kode siap diintegrasikan**, tetapi saya tidak dapat menjalankan `npm run build` terhadap dependency asli di sandbox karena instalasi npm tidak berhasil. Parsing TS/TSX dan pengujian SQL berhasil. Verifikasi end-to-end harus dilakukan di Windows milikmu sebelum deploy.
- Belum ada folder Flutter dalam ZIP sumber yang diunggah. Flutter Android/iOS membutuhkan proyek tersendiri yang memakai API Worker sama. Backend ini disiapkan agar UI Flutter dapat menggunakan kontrak endpoint yang sama.
- Ada 4 laporan kerentanan npm pada hasil `npm install` sebelumnya; tinjau lewat `npm audit`. Hindari `npm audit fix --force` sebelum memahami perubahan versinya.
- `index.html` tidak ada dalam backup ZIP yang diunggah. Jika favicon browser masih Vite, pastikan file lokal `index.html` menunjuk ke `/favicon.svg`, yang sudah berisi monogram v5.

## Endpoint yang ditambahkan

| Method | Endpoint | Pengguna |
|---|---|---|
| POST | `/api/auth/register` | Publik, meminta OTP |
| POST | `/api/auth/verify-registration` | Publik, validasi kode |
| POST | `/api/auth/resend-registration` | Publik, kirim ulang (cooldown) |
| POST | `/api/loans` | Anggota, buat pengajuan |
| GET | `/api/loans` | Anggota melihat pinjaman sendiri |
| GET | `/api/loans?scope=all` | Admin/Owner melihat semua |
| POST | `/api/loans/:id/cancel` | Anggota untuk pengajuan sendiri |
| POST | `/api/loans/:id/reject` | Admin/Owner |
| POST | `/api/loans/:id/checkout` | Admin/Owner dengan kode eksemplar |
| POST | `/api/loans/return` | Admin/Owner dengan kode eksemplar |
| GET | `/api/book-copies?book_id=:id` | Admin/Owner untuk label |

**Jangan langsung jalankan migrasi `--remote` atau deploy sebelum aplikasi lokal lulus pengujian.**
