# Arsip diagnosis Resend 403 (integrasi lama)

**LembaraSmart sekarang menggunakan EmailJS**, bukan Resend, untuk OTP
registrasi, login password, pemulihan password, aktivasi staf, undangan
admin, dan pengingat peminjaman.

Panduan yang aktif: [EMAILJS-SETUP.md](./EMAILJS-SETUP.md).

## Mengapa dulu Resend 403?

Pengirim uji `onboarding@resend.dev` hanya dapat mengirim ke alamat email
akun Resend sendiri. Untuk mengirim ke Gmail berbeda dibutuhkan domain
pengirim terverifikasi pada Resend.

## Keamanan dan mode lokal

- Jangan pernah mengirim kode OTP, `.dev.vars`, atau private keys ke chat.
- EmailJS menerima satu template dengan `{{to_email}}`, `{{subject}}`,
  dan `{{message}}` yang disusun oleh Cloudflare Worker.
- Bila provider belum dikonfigurasi pada localhost, OTP bisa dicatat
  di terminal hanya untuk pengujian. Bukan untuk ngrok/produksi.
- Tidak ada perubahan pada user, password, atau peminjaman D1.
