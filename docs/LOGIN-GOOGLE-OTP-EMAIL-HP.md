# LembaraSmart: Login Google, OTP via Gmail di HP, dan lupa password

Aplikasi menggunakan **dua cara masuk** dengan **satu akun anggota D1**:

1. **Google** melalui Firebase Authentication (OAuth): pilih akun Google.
   Google sendiri dapat meminta verifikasi keamanan, tetapi **tidak ada OTP
   khusus LembaraSmart** untuk login melalui tombol Google.
2. **Email + password** melalui backend LembaraSmart di Cloudflare Workers + D1:
   registrasi membutuhkan OTP, lupa/reset password membutuhkan OTP, dan login
   bisa menggunakan OTP tahap kedua bila diaktifkan.

Kode OTP LembaraSmart dikirim **ke email milik akun pengguna yang
bersangkutan**. Jika emailnya dibuka melalui aplikasi Gmail di HP,
kode akan masuk ke inbox HP tersebut, bukan SMS. Jangan pernah mengalihkan
OTP seluruh pengguna ke inbox Owner.

## Gambaran alur

| Aktivitas | Provider | Kode |
| --- | --- | --- |
| Daftar email/password | Worker + D1 | OTP 6 digit via email, 5 menit |
| Login email/password | Worker + D1 | OTP 6 digit tambahan jika `LOGIN_EMAIL_OTP_ENABLED=true` |
| Lupa password | Worker + D1 | OTP 6 digit via email, 5 menit |
| Login Google | Firebase/Google | Tidak ada OTP buatan LembaraSmart |
| Lupa password Akun Google | Google Account recovery | Dikelola Google, bukan LembaraSmart |

Jika akun user biasa dengan alamat Gmail sudah diverifikasi OTP saat
registrasi, login Google pertama (Google dengan alamat sama) akan memakai
user D1 yang sama. Owner/admin tidak boleh digabung secara otomatis hanya
dengan mencocokkan email; aturan ini mencegah eskalasi hak akses.

## Persiapan Google Login (Firebase)

1. Buka https://console.firebase.google.com dan pilih/buat proyek Firebase.
2. Authentication -> Sign-in method -> Google -> Enable.
3. Authentication -> Settings -> Authorized domains: tambahkan
   hostname yang digunakan untuk login (localhost jika diizinkan,
   domain ngrok HTTPS pengujian, dan domain Cloudflare produksi).
4. Project settings -> Your apps -> Web app: salin `apiKey`,
   `authDomain`, `projectId`, `appId`.
5. Isi file `.env.local` pada root repo tanpa mengunggahnya ke Git:

```dotenv
VITE_FIREBASE_API_KEY=web-api-key-dari-firebase
VITE_FIREBASE_AUTH_DOMAIN=project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=project-id
VITE_FIREBASE_APP_ID=web-app-id-dari-firebase
```

6. Worker lokal `.dev.vars` perlu `FIREBASE_PROJECT_ID="project-id"`;
   Worker produksi perlu `FIREBASE_PROJECT_ID` yang sama pada Variables
   and Secrets. Frontend Cloudflare perlu `VITE_FIREBASE_*` saat build.
7. Restart `npm run dev` setelah mengubah `.env.local`.

**Jangan** menambahkan service-account JSON atau private key ke repo.
Pengaturan Firebase Web API key tidak menggantikan verifikasi token
di backend. Aplikasi tetap mengandalkan sesi cookie D1.

## Persiapan OTP email sungguhan ke Gmail HP

Kode OTP didukung oleh **Resend Email API**: https://resend.com

1. Buat akun di Resend dan API key untuk pengiriman email.
2. Siapkan alamat pengirim. Untuk pengiriman kepada pengguna umum,
   verifikasi **domain pengirim milikmu** pada Resend (SPF/DKIM sesuai
   instruksi Resend). Sender testing dari Resend bisa memiliki
   pembatasan penerima dan tidak cocok sebagai pengiriman publik.
3. Di lokal, salin `.dev.vars.example` ke `.dev.vars` HANYA jika file
   tersebut belum ada. Pertahankan secret lama bila file sudah ada.
   Tambahkan nilai berikut (placeholder harus diganti):

```dotenv
RESEND_API_KEY="re_API_KEY_ASLI_MILIKMU"
MAIL_FROM="LembaraSmart <otp@domainmilikmu.id>"
PASSWORD_RESET_SECRET="secret-random-unik-minimal-32-karakter"
FIREBASE_PROJECT_ID="project-id-firebase"
```

Bila `PASSWORD_RESET_SECRET` sudah ada, jangan menggantinya.
Kode OTP yang diterbitkan memakai secret lama akan menjadi tidak valid
jika secret itu diganti. **Jangan menyalin API key asli ke chat atau GitHub.**

4. Di Cloudflare Workers & Pages -> `lembarasmart` -> Settings ->
   Variables and Secrets: tambahkan `RESEND_API_KEY` (Secret),
   `MAIL_FROM` (Variable), `PASSWORD_RESET_SECRET` (Secret), dan
   `FIREBASE_PROJECT_ID` (Variable/Secret). Jangan masukkan
   `RESEND_API_KEY` ke variable Vite yang diawali `VITE_`.
5. Dengan Resend yang siap, daftar email dan forgot password akan
   menggunakan email, bahkan jika diuji melalui localhost.
   Pendaftaran di ngrok/Cloudflare tidak menampilkan OTP di terminal.
6. Periksa inbox dan Spam di aplikasi Gmail HP penerima. Periksa log
   pengiriman pada Resend Dashboard jika email belum masuk.

Perhatian: Resend mengembalikan status ketika email **diterima oleh API**.
Itu tidak selalu berarti sudah masuk inbox; email bisa tertunda/bounce.
Pengguna tetap harus mengecek inbox/Spam dan pengelola bisa memeriksa
delivery log/webhook pada Resend.

## Mengaktifkan OTP saat login dengan email/password

Setelah pengiriman kode registrasi dan reset benar-benar bisa diterima,
terapkan migrasi berikut (jangan hilangkan migrasi sebelumnya):

```powershell
npx wrangler d1 migrations apply lembarasmart-db --local
```

Agar **setiap login password untuk akun bukan dummy** membutuhkan
OTP email kedua, tambahkan ke `.dev.vars`:

```dotenv
LOGIN_EMAIL_OTP_ENABLED="true"
```

Kemudian restart `npm run dev`. Login email/password akan meminta
6 digit dari inbox/Spam. Google OAuth tetap langsung memverifikasi
identitas melalui Firebase, tanpa OTP LembaraSmart.

**Produksi:** sebelum mengaktifkan variabel `LOGIN_EMAIL_OTP_ENABLED=true`
pada Cloudflare Worker produksi, lakukan migrasi D1 remote sebagai
operasi terpisah dan pastikan Resend telah berhasil mengirim email nyata.
Aktifkan variabel hanya setelah pengujian selesai. Jika belum, biarkan
variabel tidak disetel supaya login lama tidak tiba-tiba terkunci.

Mekanisme keamanan email OTP login: kode 6 digit acak (tidak disimpan
dalam teks biasa), HMAC, berlaku 5 menit, pembatasan percobaan,
jeda kirim 60 detik, sekali pakai, dan **cookie sesi hanya diterbitkan
setelah kode diverifikasi**.

## Menjalankan web lokal dan membuka dari HP

```powershell
git pull origin main
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Jika ingin membuka dari HP lewat internet, gunakan domain deployment
HTTPS atau tunnel HTTPS ke Vite/Worker lokal yang sudah berjalan.
Tambahkan hostname publik tersebut ke Firebase Authorized domains.

**Jangan melakukan reset D1 remote** untuk pengujian.
Jika perlu menghapus histori peminjaman hanya di database lokal:

```powershell
.\scripts\reset-local-test-loans.ps1 -ConfirmReset
```

Data pinjaman pengguna produksi tidak boleh dihapus.

## Troubleshooting

- **OTP hanya muncul di terminal:** `RESEND_API_KEY` atau `MAIL_FROM`
  belum lengkap di environment Worker. Jika localhost, itu adalah mode
  tester; untuk email HP, konfigurasi Resend terlebih dahulu.
- **Halaman mengatakan kode dikirim tapi belum terlihat:** cek Inbox,
  Spam, kebenaran alamat email, log Resend, status verifikasi domain
  dan batas kuota. Kode reset memberi respons generik untuk email
  terdaftar/tidak agar alamat akun tidak bisa ditebak.
- **Login OTP meminta kode tapi pengguna tidak menerima:** periksa
  layanan Resend; untuk keamanan, sistem tidak mengeluarkan sesi
  ketika OTP login aktif dan email gagal dikirim.
- **Google login gagal di HP:** cek provider Google aktif,
  authorized domain benar, `VITE_FIREBASE_*` saat build,
  dan `FIREBASE_PROJECT_ID` di Worker.
- **Reset password Google:** akun Google dikelola di
  https://accounts.google.com/signin/recovery. Halaman Lupa Password
  LembaraSmart hanya mengubah password **LembaraSmart**, bukan password Google.

## Keterbatasan operasional

Commit kode GitHub **tidak** membuat akun Firebase, API key Resend,
verifikasi domain, atau menambah Cloudflare Secrets dengan sendirinya.
Konfigurasi layanan milik pemilik proyek tetap diperlukan.
