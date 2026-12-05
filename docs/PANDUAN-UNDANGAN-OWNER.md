# Undangan Owner melalui Email — LembaraSmart

## Kenapa bukan password akun anggota?
Halaman **Tim & Akses → Undang Owner lewat email** hanya meminta:
1. Pilih akun anggota atau Admin **yang sudah terdaftar dan aktif**.
2. Masukkan **password LembaraSmart milik akun Owner yang sedang login**, untuk memastikan yang mengundang adalah Owner sah.
3. Klik **Kirim link undangan Owner**.

**Jangan masukkan password saat mendaftar akun anggota yang akan diundang.**
Penerima tidak pernah menyerahkan password miliknya ke Owner lain.

Jika Owner login menggunakan Google atau lupa password lokal, buka menu akun
**Edit profil & keamanan → buat/reset password melalui OTP email**, lalu login kembali.
Password Google berbeda dari password LembaraSmart.

## Alur keamanan
- Server memeriksa sesi Owner + password Owner saat ini; percobaan salah dibatasi.
- Calon Owner harus akun **terdaftar dengan email yang sama**, aktivasi selesai, bukan akun dummy.
- Server membuat token undangan acak 256-bit; **hanya SHA-256 token** tersimpan di D1.
- Undangan berlaku **24 jam**, bisa dibatalkan, dipakai hanya sekali.
- Penerima membuka link email `/#owner_invite=...`, login dengan akun miliknya,
  dan menekan **Terima undangan Owner**.
- D1 dalam satu transaksi menambah hak Owner, menghabiskan undangan, mencatat audit,
  serta menutup sesi penerima. Penerima login ulang untuk melihat Dashboard Owner.
- Slot Owner awal 1 dan 2 tidak ditimpa; kapasitas maksimal 10 Owner dipertahankan.
- Mengirim email **bukan** berarti penerima sudah mendapat akses Owner.
- Verifikasi email pengguna tetap mengikuti proses registrasi/aktivasi yang ada.

## Menjalankan secara lokal (PowerShell)
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git fetch origin
git switch improve/rak-owner-admin-usability
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Jika EMAILJS_* belum tersedia saat **localhost**, tautan undangan tester dicetak
di terminal Worker, bukan benar-benar masuk Gmail. Ini mode simulasi lokal.

Untuk kirim Gmail sungguhan gunakan konfigurasi EmailJS Worker yang sudah dipakai
aplikasi untuk email OTP, yakni `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`,
`EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`. Template perlu
`To Email = {{to_email}}`, `Subject = {{subject}}`,
`Content = {{message}}`. Simpan secret hanya di lingkungan Worker, jangan
menulis ke repository.

Di server **non-localhost**, endpoint menolak pengiriman jika EmailJS belum
dikonfigurasi. Respons sukses berarti penyedia email menerima permintaan, tidak
menjamin pesan tiba di Gmail; periksa EmailJS History, spam, dan koneksi Gmail.

**Jangan** menjalankan perintah `--remote` atau men-deploy ke produksi sebelum
PR lolos pemeriksaan dan backup D1 produksi dibuat.
