# Mengapa email OTP LembaraSmart belum masuk?

**Login Google tidak mengirim email reset Google dari LembaraSmart.** LembaraSmart menggunakan Firebase untuk memverifikasi login Google, sementara kode OTP pendaftaran/pemulihan password aplikasi dikirim melalui Resend dari Cloudflare Worker.

## Arti status pada layar reset

- **Permintaan diproses**: endpoint `/api/auth/forgot-password` menerima permintaan. Untuk pengguna anonim, respons sengaja sama baik alamat terdaftar maupun tidak, sehingga tidak bisa dipakai mengumpulkan daftar email anggota.
- **Resend accepted / sent**: provider menerima permintaan pengiriman, **bukan jaminan Gmail menerima email**.
- **Delivered**: server penerima mengonfirmasi penerimaan; tetap cek Inbox, Spam, Promotions, dan filtering.
- **Khusus pengguna yang sedang login dan mereset emailnya sendiri**: jika Resend menolak pengiriman, API mengembalikan kesalahan 502; halaman tidak berpindah ke input OTP palsu. Ini tidak berlaku untuk email milik orang lain.

## Periksa Resend

1. Masuk ke https://resend.com/logs (Logs) segera setelah mencoba meminta kode.
2. Bila ada **403**, periksa `MAIL_FROM`. `onboarding@resend.dev` adalah pengirim **testing** dan hanya dapat mengirim ke alamat email yang mendaftarkan akun Resend. Untuk anggota dengan email lain, verifikasi domain sendiri di https://resend.com/domains lalu ganti `MAIL_FROM` menjadi pengirim dari domain yang terverifikasi.
3. Bila ada **401**, periksa API key Resend. Key harus punya izin mengirim email.
4. Bila ada **429**, periksa rate limit/quota.
5. Jika permintaan berhasil tetapi pesan tetap belum sampai, buka https://resend.com/emails untuk memeriksa status Delivered, Bounced, Delayed atau Suppressed.
6. Jika tidak ada request sama sekali di Logs, pastikan proses LembaraSmart yang sedang berjalan membaca konfigurasi Worker yang benar.

## Konfigurasi lokal

File **`.env.local`** untuk nilai Firebase client; file **`.dev.vars`** untuk kredensial privat Cloudflare Worker. Contoh baris berikut adalah placeholder:

```dotenv
FIREBASE_PROJECT_ID="your-firebase-project"
PASSWORD_RESET_SECRET="secret-lama-atau-random-minimal-32-karakter"
RESEND_API_KEY="re_YOUR_PRIVATE_KEY"
MAIL_FROM="LembaraSmart <onboarding@resend.dev>"
LOGIN_EMAIL_OTP_ENABLED="false"
```

**Jangan salin nilai placeholder ke konfigurasi yang sudah berfungsi.** Setelah mengubah `.dev.vars`, hentikan Vite lalu jalankan `npm run dev` kembali.

Jika tidak punya domain sendiri, pengiriman email nyata kepada semua anggota **belum dapat dilakukan** dengan `onboarding@resend.dev`. Untuk pengujian lokal sementara, saat Resend **tidak dikonfigurasi** dan host adalah `localhost`/`127.0.0.1`, kode reset dicatat pada terminal Worker. Jangan gunakan fallback ini melalui ngrok atau pada server publik.

## Keamanan

- Jangan mengirim isi `.dev.vars`, `.env.local`, API key, atau kode OTP ke GitHub, screenshot, atau orang lain.
- Untuk bantuan debugging, cukup bagikan **status HTTP dan jenis error** dari Logs, setelah menyensor alamat penerima/ID rahasia.
- Perubahan di panduan ini tidak mengubah akun atau data database D1.
