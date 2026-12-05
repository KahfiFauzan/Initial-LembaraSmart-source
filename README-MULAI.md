# LembaraSmart v5 — Website + Figma FINAL

Sumber: salinan dari ZIP LembaraSmart-Kode-Sekarang yang diberikan, digabungkan dengan refaktor serta pembaruan navigasi terbaru.

## Navigasi
- Beranda: tampilan editorial, sampul pilihan, kategori cepat. Data diambil dari D1; bukan katalog demo statis.
- Jelajahi Buku: semua judul, filter kategori, pencarian judul/penulis/ISBN, hanya yang tersedia, urutkan.
- Pinjaman Saya (Anggota) / Layanan Peminjaman (Admin) / Pantau Pinjaman (Owner): terhubung ke Worker dan database D1; akun petugas tidak dapat mengajukan buku.
- Rak Tersimpan: memakai API favorit D1 yang sebelumnya.
- Kelola Buku dan Pengguna: ditampilkan sesuai role D1.

## Branding
Logo v5 ASLI (monogram + wordmark) disimpan di `public/lembarasmart-horizontal.svg`, dan varian gelap di `public/lembarasmart-horizontal-dark.svg`.
Tema: Otomatis mengikuti perangkat / Terang / Gelap (navy) melalui `src/theme/ThemeProvider.tsx`.
Font: DM Sans untuk UI, Instrument Serif untuk headline editorial.

## Struktur kode
Header: src/components/layout/SiteHeader.tsx + CSS
Beranda: src/features/home/HomePage.tsx + CSS
Jelajahi: src/features/catalog/CatalogPage.tsx + CSS
Kartu buku: src/components/books/BookCard.tsx + CSS
Autentikasi, peminjaman, dan Admin ada di src/features masing-masing, bukan di satu App.tsx.
Backend Cloudflare: worker/*.ts; migrasi database di migrations/*.sql.

## Cara memasang
Buka ZIP patch dan ekstrak ISINYA di dalam folder proyek React yang sudah ada. Pastikan backup kode dan D1 lokal dibuat sebelumnya. JANGAN hapus `.env.local`, `.dev.vars`, `.wrangler`, atau `node_modules`.
Buka PowerShell di proyek, jalankan:
    npm install
    npx wrangler d1 migrations apply lembarasmart-db --local
    npm run build
    npm run dev
Buka http://localhost:5173 dan tekan Ctrl+Shift+R.
Jangan jalankan `--remote` atau deploy sebelum diuji akun Owner/Admin, stok, register OTP, dan QR di localhost.

## Firebase & email
Firebase email/Google tidak otomatis menjadi akun D1. Kode dari refaktor sebelumnya menambahkan Google Sign-In yang memverifikasi Firebase ID token di Worker dan menghubungkan identitas ke akun D1. Perlu konfigurasi Firebase yang benar, dan perlu diuji end-to-end.
OTP enam digit tetap memakai Worker/D1. Gmail sungguhan membutuhkan RESEND_API_KEY dan MAIL_FROM/domain pengirim terverifikasi; tanpa itu kode OTP hanya dapat diuji lokal. Jangan menyimpan secret di VITE_*.

## Batasan verifikasi
LULUS: parsing sintaks TS/TSX/Worker dari 29 berkas; parsing JS importer Figma; logo SVG asli terverifikasi.
BELUM TERVERIFIKASI: npm run build dengan dependency terpasang (npm install timeout pada lingkungan pengujian), browser React + D1 end-to-end, Gmail sungguhan, kamera HP, dan Flutter native.

Figma online lama tidak diubah otomatis: konektor Figma memberi error batas kuota Starter.
Untuk menambah frame EDITABLE ke file Figma lama gunakan paket `LembaraSmart-Figma-v5-Update-Existing.zip`, buka panduan di dalamnya.
