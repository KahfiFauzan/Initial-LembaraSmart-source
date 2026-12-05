# Akun Dummy LembaraSmart (localhost saja)

Akun demonstrasi untuk pengujian **lokal**:

| Hak akses | Email | Perlu setup pertama kali |
| --- | --- | --- |
| Owner | `owner@example.com` | Tidak |
| Admin | `admin@example.com` | Tidak |
| User | `rexxazstore@example.com` | Tidak |

Ketiganya dapat memakai **satu password sementara yang sama** yang kamu pilih
ketika menjalankan seed. Password **tidak** ditulis dalam kode/GitHub.
Akun dummy tidak memerlukan OTP login atau aktivasi profil.

## Memasang akun dummy lokal

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
node scripts/seed-local-accounts.cjs
```

Masukkan password yang sama untuk ketiga akun (minimal 10 karakter).
Script membuat SQL sementara berisi **hash password**, lalu mencetak perintah
`npx wrangler d1 execute ... --local --file "..."`. Jalankan perintah
tersebut. Setelah sukses, hapus berkas SQL sementara dari folder Temp.

**Jika sudah membuat SQL dari versi lama** (yang memaksa aktivasi Owner/Admin)
dan sudah menjalankannya, tidak perlu seed ulang. Ubah hanya status demo
pada database lokal:

```powershell
npx wrangler d1 execute lembarasmart-db --local --command "UPDATE users SET must_complete_setup=0 WHERE email IN ('owner@example.com','admin@example.com','rexxazstore@example.com');"
```

Periksa status akun:

```powershell
npx wrangler d1 execute lembarasmart-db --local --command "SELECT u.email, CASE WHEN o.user_id IS NOT NULL THEN 'owner' ELSE u.role END AS akses, u.must_complete_setup AS perlu_aktivasi FROM users u LEFT JOIN owner_accounts o ON o.user_id=u.id WHERE u.email IN ('owner@example.com','admin@example.com','rexxazstore@example.com');"
```

Semua kolom `perlu_aktivasi` harus **0**. Jika login masih menampilkan
halaman setup, keluar lalu login kembali agar status sesi dimuat ulang.

Keamanan: seed ini **tidak boleh dijalankan ke D1 produksi**.
Backend LembaraSmart memblokir akun dummy dari luar localhost, termasuk
melalui tunnel. Jangan mengekspos server pengembangan langsung ke publik.
Untuk akun sungguhan, OTP dan verifikasi email tetap diwajibkan.
