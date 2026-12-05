# Setup EmailJS untuk OTP LembaraSmart

LembaraSmart membuat, menyimpan hash, membatasi percobaan, dan memeriksa
kode OTP 6 digit **di Cloudflare Worker + D1**. EmailJS hanya mengirim pesan
ke email pengguna. Pengirim memakai Gmail yang sudah terhubung di EmailJS;
email penerima boleh berbeda.

## 1. Periksa layanan Gmail

Di https://dashboard.emailjs.com/admin -> Email Services, buka Gmail service
dengan **Service ID `lembarasmart`**.

- Jika **Send test email** berhasil, lanjut.
- Jika menerima **412 Gmail_API**, coba Disconnect lalu Connect kembali;
  saat Google meminta izin, centang **Send email on your behalf**.
- Jika masih 412, buat ulang Gmail service dan coba kembali.
- Periksa kuota EmailJS, Gmail dan anti-spam. Hasil tes pengiriman dari
  EmailJS harus berhasil **sebelum** tes OTP aplikasi.

## 2. Buat SATU EmailJS template untuk semua jenis pesan

Buka **Email Templates**: https://dashboard.emailjs.com/admin/templates,
buat template LembaraSmart, lalu catat **Template ID persis** dari dashboard.

| Field template | Nilai yang dimasukkan |
|---|---|
| To Email | `{{to_email}}` |
| Subject | `{{subject}}` |
| From Name | `LembaraSmart` |
| From Email | Gmail pengirim yang terhubung (bukan onboarding@resend.dev) |

Isi body template (mode HTML):

```html
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:25px;color:#112D46">
  <h2>LembaraSmart</h2>
  <p style="white-space:pre-line;line-height:1.7">{{message}}</p>
  <p style="font-size:12px;color:#6b7280">Pesan otomatis dari LembaraSmart. Jangan bagikan OTP.</p>
</div>
```

Wajib **`{{message}}`** dengan dua kurung (EmailJS meng-escape HTML dari
nama pengguna/judul buku agar tidak dieksekusi). Hindari tiga kurung
(`{{{message}}}`). **To Email** harus dinamis `{{to_email}}`, **bukan**
Gmail pemilik proyek, sehingga setiap pengguna menerima email miliknya sendiri.

## 3. Ambil API keys

Buka **Account**: https://dashboard.emailjs.com/admin/account.
Di sana ada **Public Key** dan **Private Key**. Private Key disimpan
di backend untuk pemanggilan server-to-server; bila perlu aktifkan fitur
otorisasi private key pada **Account > Security**. Jangan kirim key ke chat
atau commit key di GitHub.

## 4. Isi .dev.vars milikmu (lokal, rahasia)

Jangan menimpa file `.dev.vars` yang sudah berisi konfigurasi Firebase dan
PASSWORD_RESET_SECRET. Tambahkan empat variabel:

```dotenv
EMAILJS_SERVICE_ID="lembarasmart"
EMAILJS_TEMPLATE_ID="template_ISI_SESUAI_DASHBOARD"
EMAILJS_PUBLIC_KEY="ISI_PUBLIC_KEY"
EMAILJS_PRIVATE_KEY="ISI_PRIVATE_KEY"

# Aktifkan setelah tes email OTP berhasil.
LOGIN_EMAIL_OTP_ENABLED="false"
```

Baris lama `RESEND_API_KEY` dan `MAIL_FROM` tidak lagi digunakan; sebaiknya
hapus dari `.dev.vars` setelah berhasil migrasi. Ini tidak memengaruhi
password akun dan D1.

**Tidak ada** variabel `VITE_EMAILJS_*` karena OTP dan private key
diproses di Cloudflare Worker, bukan browser. Pastikan file
`.dev.vars` termasuk `.gitignore`.

## 5. Jalankan dan tes

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git pull --ff-only origin main
npm run dev
```

Uji pendaftaran email/password baru (email bebas), lupa password (email
akun yang sudah terdaftar), dan login email/password. Jika EmailJS belum
dikonfigurasi dan aplikasi berjalan **langsung di localhost**, OTP boleh
muncul di terminal untuk tes saja, bukan Gmail. Tidak ada fallback terminal
saat provider telah dikonfigurasi tetapi menolak pengiriman.

Setelah tes email **benar-benar masuk**, ubah `LOGIN_EMAIL_OTP_ENABLED`
menjadi `"true"` lalu restart server untuk mengaktifkan OTP tahap kedua
pada setiap login password (selain akun demo). Google OAuth tetap memakai
verifikasi Google sendiri.

**Troubleshooting:** bila EmailJS merespons sukses tetapi Gmail belum
menerima email, lihat Inbox/Spam dan **EmailJS > Email History**.
Kode berlaku 5 menit; minta ulang setelah cooldown. API sukses bukan
jaminan email diterima di Inbox.

## 6. Produksi Cloudflare Workers

Sebelum deploy, pasang empat variabel EmailJS pada **Settings > Variables
and Secrets** Worker yang aktif: Service ID, Template ID (variables);
Public Key dan **Private Key** (secrets). Salin PASSWORD_RESET_SECRET
lama secara aman; jangan membuat key baru yang akan membatalkan OTP.
Pastikan migrasi D1 produksi sudah tersedia sebelum mengaktifkan login OTP.

**Catatan kuota:** EmailJS REST API membatasi 1 request per detik;
plan gratis dan Gmail memiliki batas pengiriman. Ini cocok untuk
pengujian proyek portofolio, belum cocok untuk beban OTP besar.
Jangan gunakan template ini untuk pemasaran massal.
