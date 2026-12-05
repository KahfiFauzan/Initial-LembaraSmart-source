# Struktur kode LembaraSmart

Frontend menggunakan **React + TypeScript**. Penamaan file bukan aturan bawaan React; ini konvensi agar pengembang mudah mencari fitur dan memahami tanggung jawab setiap bagian.

## Peta frontend

```text
src/
  App.tsx                              # Penghubung utama, bukan tempat semua logika
  app/
    AppPages.tsx                       # Pilih halaman berdasarkan navigasi
    useAppState.ts                     # State bersama, sesi awal, data buku
  components/
    layout/SiteHeader.tsx              # Header, navigasi, menu akun
    books/BookCard.tsx                 # Kartu buku di katalog
  features/
    auth/
      AuthPanel.tsx                    # Form login/daftar
      authActions.ts                   # Proses autentikasi Google, email, logout
      ForgotPassword.tsx              # Reset password dengan OTP
    account/
      ProfilePage.tsx                  # Edit nama dan kelola password
    home/
      HomePage.tsx                     # Beranda
      WelcomePanel.tsx                # Sambutan anggota baru
    catalog/
      CatalogPage.tsx                  # Halaman daftar buku
      BookDetail.tsx                   # Informasi buku
    admin/
      BookManager.tsx                  # Form dan daftar pengelolaan buku
      bookManagementActions.ts        # Menambah, mengedit, mengarsipkan, upload sampul
    circulation/
      LoanDashboard.tsx               # Daftar pinjaman anggota dan proses staf
      LoanDashboard.css               # Desain halaman pinjaman
      BorrowDialog.tsx                # Form ajukan peminjaman buku
      loanRequestActions.ts           # Logika ajukan pinjaman dan buka detail
      QrCamera.tsx                     # Scanner kamera
      StaffMemberFlow.tsx             # Pemrosesan peminjaman oleh petugas
    favorites/
      favoriteActions.ts              # Menyimpan atau menghapus favorit
    owner/
      OwnerUsers.tsx                   # Manajemen pengguna oleh owner
  shared/
    api.ts                             # Fungsi umum memanggil backend
    types.ts                           # Tipe User, Book, View, dll.
worker/
  index.ts                             # API Cloudflare Worker (backend)
migrations/                          # Struktur basis data D1
scripts/                             # Seed buku dummy dan alat pengembangan
```

## Cara membaca nama file

- **PascalCase + .tsx** untuk komponen tampilan React, misalnya `BorrowDialog.tsx` dan `ProfilePage.tsx`.
- **camelCase + .ts** untuk logika dan layanan tanpa JSX, misalnya `loanRequestActions.ts` dan `api.ts`.
- **use... .ts / .tsx** untuk *custom React hook*, misalnya `useAppState.ts`.
- **Nama fitur dalam folder**: login di `features/auth`, peminjaman di `features/circulation`, pengelolaan buku di `features/admin`.
- **.css** sejajar dengan komponen yang memakai gaya tersebut.

## Di mana mengubah fitur?

| Tujuan | Cari file |
| --- | --- |
| Tampilan halaman peminjaman | `src/features/circulation/LoanDashboard.tsx` |
| Form ajukan pinjam (durasi 1–7 hari) | `src/features/circulation/BorrowDialog.tsx` |
| Pengajuan pinjam / pindah ke detail buku | `src/features/circulation/loanRequestActions.ts` |
| Login email/Google | `src/features/auth/authActions.ts` |
| Profil anggota / ganti nama dan password | `src/features/account/ProfilePage.tsx` |
| Kelola koleksi sebagai admin | `src/features/admin/BookManager.tsx` |
| Tambah dan edit buku melalui API | `src/features/admin/bookManagementActions.ts` |
| Menampilkan halaman sesuai menu | `src/app/AppPages.tsx` |
| Tambah field state React | `src/app/useAppState.ts` |
| Validasi dan penyimpanan data backend | `worker/index.ts` atau modul `worker/` terkait |

**Catatan:** Mengganti nama berkas tidak mengganti nama endpoint API, struktur D1, data peminjaman, atau file `.env.local` dan `.dev.vars`. Gunakan **`git pull --ff-only origin main`** setelah commit teruji dan sebelum mengedit lokal lagi.
