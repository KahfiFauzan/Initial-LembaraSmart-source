# LembaraSmart — Owner, Admin, undangan lewat Gmail

Paket ini dibuat dari source code LembaraSmart yang diunggah pengguna, **bukan proyek baru**. Tidak perlu menghapus database, pengguna, buku, stok, maupun peminjaman lama.

## Cara memasang PATCH ke proyek yang sekarang (Windows PowerShell)

1. Backup folder proyek terlebih dahulu.
2. Ekstrak `LembaraSmart-Owner-Admin-Undangan-Patch.zip` ke folder proyek `E:\Project\Flutter\LembaraSmart\lembarasmart`. Izinkan penggantian file yang sama. **Jangan timpa `.env.local`, `.dev.vars`, dan konfigurasi resource asli `wrangler.jsonc`.** File pribadi itu tidak ada di patch.
3. Dari terminal VS Code, jalankan:

```powershell
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
```

Jika `wrangler.jsonc` yang asli belum memiliki pemicu jadwal untuk pengingat peminjaman, tambahkan secara manual `"triggers": {"crons": ["0 1 * * *"]}` di level utama JSONC, tanpa mengganti binding D1/KV yang sudah ada. Tidak perlu perubahan untuk menguji undangan Admin secara lokal.

## Akun contoh (hanya untuk localhost, jangan untuk website publik)

`owner@example.com` = Owner dummy, `admin@example.com` = Admin dummy, `rexxazstore@example.com` = User dummy.

**Bila database belum berisi akun demo**, jalankan seed sekali saja:

```powershell
node scripts/seed-local-accounts.cjs
```

Jangan mengulang seed jika akun pribadi sudah ada, karena seed mereset password akun demo dan kepemilikan slot utama. Migrasi terbaru menambah slot Owner pribadi tanpa menghapus akun dummy. Akun contoh otomatis ditolak jika login dilakukan melalui ngrok, proxy, atau Cloudflare publik.

Masukkan password contoh yang kamu inginkan saat diminta, misalnya `1234567890` **hanya untuk pengujian lokal**. Skrip akan membuat file SQL sementara dan, bila belum ada, file `.dev.vars` yang berisi secret OTP lokal acak. Skrip **tidak membaca atau menimpa** `.env.local` / `.dev.vars` yang sudah ada.

```powershell
npx wrangler d1 execute lembarasmart-db --local --file "$env:TEMP\lembarasmart-seed-local.sql"
Remove-Item "$env:TEMP\lembarasmart-seed-local.sql"
npm run dev
```

- Dari **localhost** (`http://localhost:5173`) login dengan `owner@example.com` dan password seed lokal.
- Halaman **Pendaftaran Owner Pribadi** otomatis muncul. Isi **nama lengkap, Gmail pribadi, dan kode OTP 6 digit**, kemudian buat password baru 10–128 karakter dengan huruf dan angka.
- Jika pengiriman email belum dikonfigurasi, **kode OTP hanya ditampilkan di terminal `npm run dev`**, bukan di Gmail. Verifikasi ini untuk pengujian lokal, bukan bukti kepemilikan email.
- Setelah berhasil, login dengan email dan password baru. Akun **Owner pribadi terpisah** memperoleh hak Owner. Akun `owner@example.com` tetap ada dan dapat login kembali **hanya dari localhost**.
- `admin@example.com` dapat membuat akun Admin pribadi yang terpisah dengan mekanisme lokal yang sama, tanpa menghapus Admin dummy. `rexxazstore@example.com` tetap menjadi User dummy lokal.
- Slot Owner pribadi hanya satu. Setelah terisi, akun dummy Owner tidak boleh membuat Owner pribadi kedua.
- **Jangan gunakan halaman onboarding dummy melalui ngrok.** Buat akun Owner pribadi dari localhost terlebih dahulu; barulah coba login Owner pribadi lewat URL ngrok.

Sebelum `npm run dev`, jalankan `node scripts/ensure-local-otp-secret.cjs`. Skrip menambahkan `PASSWORD_RESET_SECRET` acak ke `.dev.vars` bila belum ada, tidak menimpa secret yang sudah ada, dan tidak mencetak nilainya. Setelah itu restart Vite. Jangan kirim isi `.dev.vars` ke chat atau GitHub.

## Owner mengundang Admin menggunakan Gmail

1. Login sebagai Owner. Buka menu **Pengguna**.
2. Isi kolom **Tambah Admin lewat email** dengan alamat Gmail calon Admin, lalu tekan **Kirim Undangan**.
3. Admin menerima tautan undangan lewat Gmail. Dalam mode lokal tanpa layanan pengiriman email, tautan hanya muncul pada **terminal Worker**, bukan Gmail.
4. Calon Admin login atau mendaftar dan **memverifikasi email yang sama dengan undangan**.
5. Setelah menekan **Terima undangan Admin**, peran akunnya menjadi Admin. Owner tetap bisa mencabut Admin melalui daftar pengguna.
6. Undangan kedaluwarsa setelah 48 jam. Owner bisa membatalkan undangan yang belum diterima.

Tautan undangan menggunakan token sekali pakai yang disimpan sebagai hash di D1 dan membutuhkan sesi login yang cocok dengan alamat undangan. Undangan tidak memberikan akses Admin sebelum diterima.

## Saat LembaraSmart dipublikasikan

**JANGAN jalankan seed lokal pada database `--remote`.** Akun contoh dengan password diketahui umum tidak boleh dipasang di produksi.

1. `npx wrangler d1 migrations apply lembarasmart-db --remote`
2. Daftarkan Gmail Owner yang benar melalui website publik dan selesaikan OTP.
3. Jika belum ada Owner di remote, setelah memeriksa email dan role calon Owner, tetapkan Owner pertama secara administratif dengan SQL yang terbatas:

```powershell
npx wrangler d1 execute lembarasmart-db --remote --command "INSERT INTO owner_accounts (slot,user_id) SELECT 1,id FROM users WHERE email='kahfifauzan@gmail.com' AND NOT EXISTS (SELECT 1 FROM owner_accounts);"
```

Ini hanya **contoh**. Pastikan email tersebut benar-benar telah terdaftar dan kamu menguasainya. Perintah tidak mengganti Owner lama; jika sudah ada Owner, jangan memindahkan kepemilikan tanpa memeriksa data terlebih dahulu.

4. Konfigurasikan penyedia email (kode menggunakan **Resend**) dengan secret `RESEND_API_KEY` dan `MAIL_FROM` (alamat domain pengirim yang terverifikasi) melalui Cloudflare Workers secrets. Jangan menaruh key di source code atau commit GitHub.
5. Login Owner dan kirim undangan ke Admin yang menggunakan Gmail sungguhan. Admin perlu login/mendaftar dan menerima undangan.

Akun User publik harus mendaftar sendiri; registrasi umum tidak dapat memilih role Admin/Owner. Jangan bagikan email/password Owner ke Admin.

## Pengujian yang sudah dilakukan

- Seluruh TypeScript/TSX pada paket lolos parsing sintaks; pengujian build penuh masih memerlukan paket NPM yang benar di komputer pengguna.
- SQL migrations 0001–0012 diuji di SQLite tanpa kehilangan riwayat buku, stok, atau pengguna.
- Alur pengiriman undangan localhost, pembatasan Owner, pencegahan undangan ganda, penerimaan oleh email yang cocok, kenaikan role, dan token sekali pakai diuji dengan database mock SQLite.
