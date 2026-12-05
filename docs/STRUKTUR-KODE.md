# Struktur kode LembaraSmart

Aplikasi menggunakan React + TypeScript dan Cloudflare Workers. Struktur disusun **per fitur** supaya nama folder langsung menjelaskan fungsinya. Contohnya: **LoginAuth**, **PeminjamanBuku**, **ManajemenBuku**, dan **ProfilAkun**.

## Susunan proyek

```text
src/
  App.tsx                       # Penghubung antarbagian aplikasi
  app/
    AppPages.tsx                # Pengatur tampilan halaman sesuai navigasi
    useAppState.ts              # State dan data bersama
  features/
    LoginAuth/
      LoginAuth.tsx             # Form masuk dan daftar
      loginAuthActions.ts       # Proses login Google/email dan logout
      ForgotPassword.tsx       # Pemulihan password lewat OTP
      VerifyRegistration.tsx   # Verifikasi email saat mendaftar
      VerifyEmailLogin.tsx     # Verifikasi OTP saat login
    Beranda/
      BerandaPage.tsx           # Halaman awal
      SambutanAnggota.tsx       # Pesan selamat datang anggota baru
    KatalogBuku/
      KatalogBukuPage.tsx       # Daftar dan pencarian buku
      DetailBuku.tsx            # Detail judul, stok dan halaman buku
    PeminjamanBuku/
      PeminjamanBukuPage.tsx    # Riwayat dan status peminjaman
      BorrowDialog.tsx         # Form mengajukan pinjaman
      peminjamanBukuActions.ts  # Proses pengajuan pinjaman
      QrCamera.tsx              # Scan barcode/QR lewat kamera
      StaffMemberFlow.tsx      # Proses petugas (ACC, pinjam, kembali)
    ManajemenBuku/
      ManajemenBukuPage.tsx     # Tampilan kelola buku bagi petugas
      manajemenBukuActions.ts   # Simpan, ubah, arsip dan cover buku
    FavoritBuku/
      favoritBukuActions.ts     # Simpan/hapus buku favorit
    ProfilAkun/
      ProfilAkunPage.tsx        # Ubah nama dan password LembaraSmart
    Notifikasi/
      NotificationBell.tsx      # Lonceng notifikasi
    ManajemenPengguna/
      ManajemenPenggunaPage.tsx # Pengaturan akun oleh owner
    RakBuku/
      RakBukuPage.tsx           # Pengaturan rak dan lokasi buku
  shared/
    api.ts                      # Pemanggil backend API
    types.ts                    # Tipe bersama User, Book, View, dll.
worker/
  index.ts                      # API backend Cloudflare Worker
migrations/                     # Migrasi database D1
scripts/                        # Seed dummy, backup dan utilitas lokal
```

## Aturan nama

- **Folder fitur** memakai nama deskriptif seperti `LoginAuth` dan `PeminjamanBuku`.
- **Komponen tampilan** memakai `PascalCase.tsx`, seperti `KatalogBukuPage.tsx`.
- **Logika / handler** memakai `camelCase.ts`, seperti `peminjamanBukuActions.ts`.
- **React hook** diawali `use`, misalnya `useAppState.ts`.
- **CSS** berdekatan dengan komponennya, misalnya `LoginAuth.tsx` dan `LoginAuth.css`.

## Contoh memilih file yang ingin diedit

| Yang ingin kamu ubah | File |
| --- | --- |
| Halaman login | `src/features/LoginAuth/LoginAuth.tsx` |
| Proses login Google | `src/features/LoginAuth/loginAuthActions.ts` |
| Form peminjaman | `src/features/PeminjamanBuku/BorrowDialog.tsx` |
| Halaman daftar pinjaman | `src/features/PeminjamanBuku/PeminjamanBukuPage.tsx` |
| Scan QR buku | `src/features/PeminjamanBuku/QrCamera.tsx` |
| Manajemen buku admin | `src/features/ManajemenBuku/ManajemenBukuPage.tsx` |
| Ubah password dan nama | `src/features/ProfilAkun/ProfilAkunPage.tsx` |
| Pengaturan halaman utama | `src/app/AppPages.tsx` |

Perubahan nama berkas tidak menyentuh database dan tidak mengubah nilai `.env.local` atau `.dev.vars`. Saat mengambil pembaruan di Windows, gunakan `git pull --ff-only origin main` pada folder utama proyek yang sudah terhubung dengan branch `main`.
