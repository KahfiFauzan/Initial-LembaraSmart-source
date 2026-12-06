# LembaraSmart - Blueprint Redesign Total v2.0

Status: spesifikasi desain untuk implementasi, bukan klaim bahwa redesign sudah selesai.
Baseline: branch `redesign/shadcn-workspace`, commit `285a78da5fbcba64e3da95f278155b7e27c45ce5`, diperiksa 6 Desember 2026.

## 1. Tujuan dan batasan

LembaraSmart adalah sistem peminjaman buku fisik. Tampilan harus membantu anggota menemukan buku, Admin melayani transaksi, dan Owner mengawasi perpustakaan. Redesign membangun ulang lapisan presentasi; kontrak API, autentikasi, otorisasi, data D1, penyimpanan sampul, dan aturan transaksi tidak diganti tanpa persetujuan terpisah.

- Anggota: pola Apple Books - koleksi visual, sampul asli, ruang baca yang nyaman, navigasi sederhana.
- Admin: pola Shopify Admin - antrean, tabel, filter, detail transaksi, dan aksi operasional yang cepat.
- Owner: pola Linear - informasi ringkas, daftar pengawasan, status, pencarian, dan laporan tanpa dekorasi berlebihan.
- Ketiganya memakai merek LembaraSmart yang sama. Jangan menyalin warna oranye Apple Books, hijau Shopify, ungu Linear, logo, atau seluruh UI produk referensi.
- Jangan memulai dengan mengganti library UI lagi. Pertahankan React, TypeScript, Vite, Tailwind CSS v4, komponen shadcn/ui yang sudah ada, Radix UI, dan Lucide. Cloudflare Workers/D1/KV dan Firebase mengikuti implementasi yang ada.
- Jangan menambah fitur palsu, angka dashboard dummy di lingkungan nyata, atau mengubah business rule diam-diam.

## 2. Design system yang menjadi sumber kebenaran

Palet ini adalah **usulan yang harus dirender dan disetujui**, bukan palet yang sudah diuji pada aplikasi terbaru. Identitas logo yang ada tetap dipakai. Gunakan satu set semantic tokens untuk semua role, termasuk komponen portal, dialog, menu dan notifikasi.

| Token | Light | Dark | Fungsi |
|---|---|---|---|
| Brand navy | `#112D46` | `#112D46` | Identitas merek, logo |
| Brand blue | `#3B779A` | `#3B779A` | Warna merek sekunder |
| Brand soft blue | `#6CA9C2` | `#6CA9C2` | Detail visual merek |
| Canvas | `#F7F9FC` | `#101923` | Latar halaman |
| Surface | `#FFFFFF` | `#17222E` | Tabel, dialog, panel |
| Surface subtle | `#F0F4F8` | `#1B2836` | Header tabel, hover |
| Selection | `#E8F1FC` | `#243B52` | Menu aktif, baris terpilih |
| Border | `#DCE4ED` | `#344354` | Pemisah dan batas |
| Text | `#172D45` | `#E7EFF7` | Informasi utama |
| Text muted | `#53667B` | `#A9BACC` | Metadata dan bantuan |
| Primary action | `#235E99` | `#2864A8` | Tombol utama, teks putih |
| Link/focus | `#215E9E` | `#9BC8FA` | Tautan, focus ring |
| Success | `#276C51` | `#8ED8B2` | Lunas, berhasil |
| Warning | `#805900` | `#F3C877` | Menunggu, perlu diperiksa |
| Danger | `#B42318` | `#F2A5A5` | Terlambat, ditolak, aksi berisiko |

Dark mode: bukan seluruh halaman biru pekat, bukan hitam rata, dan bukan warna baru per role. Gunakan navy-slate netral, dengan aksen biru seperlunya. Sidebar mengikuti surface yang tenang; boleh memakai navy merek sebagai penanda kecil di logo, bukan blok biru yang mendominasi semua layar. Status tidak hanya dibedakan melalui warna.

### Tipografi dan ukuran

Gunakan satu keluarga font utama yang memang tersedia (Inter bila dipasang dengan benar; fallback Segoe UI/system-ui). Jangan mengganti font tiap fitur.

| Elemen | Ukuran sasaran | Bobot |
|---|---|---|
| Judul halaman desktop | 26-28 px | 600-650 |
| Judul halaman mobile | 22-24 px | 600-650 |
| Judul bagian | 17-18 px | 600 |
| Body/form | 14 px | 400-500 |
| Tabel | 13-14 px | 400-550 |
| Metadata | 12 px | 400-500 |
| Angka utama | 26-30 px | 600, tabular nums |

Gunakan skala spacing 4, 8, 12, 16, 20, 24, 32 px. Radius panel 6-8 px; input 6 px; tombol 6-8 px. Satu tombol utama per konteks. Tombol desktop sekitar 36-40 px; sasaran sentuh mobile minimal 44 px bila memungkinkan. Focus ring tunggal 2 px, jelas, tanpa halo bertumpuk. Kontras teks normal minimal 4.5:1 dan batas komponen/focus yang relevan minimal 3:1. Verifikasi di browser; jangan hanya menghitung token terisolasi.

## 3. Shell dan layout

- Desktop: sidebar 224-240 px, topbar 52-56 px, area konten fleksibel, gutter 24-32 px. Gunakan satu definisi grid shell; tidak boleh ada padding-left kedua, offset ganda, atau CSS role yang mengubah geometri dasar.
- Topbar: nama halaman atau breadcrumb singkat, pencarian halaman bagi staff, notifikasi, tema, akun. Tidak ada breadcrumb ganda. Judul halaman berada di konten; tidak perlu judul panjang berulang di header.
- Sidebar: kelompok menu sesuai role, ikon 16-18 px, label terbaca, indikator aktif satu warna, scrollbar tipis hanya jika dibutuhkan. Menu tidak hilang ketika tinggi layar pendek.
- Anggota desktop: grid sampul 4-6 kolom sesuai lebar konten; tablet 3-4; ponsel 2. Sampul 2:3, tidak dipotong atau diregangkan.
- Admin desktop: area kerja utama 65-75%, konteks/aksi sekunder 25-35% bila diperlukan. Gunakan master-detail untuk transaksi aktif, bukan form yang diulang setiap baris.
- Owner desktop: ringkasan, laporan, daftar transaksi dan pengawasan. Panel detail sekunder ditampilkan hanya jika membantu. Gunakan container query berdasarkan area konten, bukan lebar viewport saja.
- Mobile: drawer menu untuk staff; navigasi bawah untuk anggota (Beranda, Jelajahi, Koleksi, Pinjaman, Tagihan). Semua aksi tetap dapat diakses. Tabel responsif menampilkan kolom utama; detail lain tersedia tanpa kehilangan data. Tidak ada scroll horizontal halaman.
- Jangan menetapkan tinggi panel supaya kosong hanya demi simetri. Grafik menyesuaikan volume data. Hapus footer marketing di workspace.

## 4. Hak akses dan peta halaman

Role `user` ditampilkan sebagai Anggota. Route berikut berasal dari `src/app/paymentRoutes.ts` pada baseline. Perubahan label menu tidak boleh mengubah URL tanpa strategi kompatibilitas. Rute langsung, refresh, back/forward, dan backend authorization tetap harus diperiksa. Matriks ini menetapkan pengalaman yang dituju, bukan pengganti pemeriksaan otorisasi server.

| Halaman | URL yang ada | Role utama |
|---|---|---|
| Masuk | `/login` | Publik |
| Daftar | `/daftar` | Publik/anggota |
| Lupa kata sandi | `/lupa-password` | Publik |
| Beranda | `/` | Anggota/publik sesuai akses saat ini |
| Katalog | `/buku` | Anggota dan staff sesuai akses |
| Detail buku | `/buku/:id` | Anggota dan staff sesuai akses |
| Rak Digital Saya | `/rak-digital` | Anggota (pengalaman utama) |
| Pinjaman Saya | `/pinjaman` | Anggota |
| Tagihan & Denda | `/denda` | Anggota; tampilan staff berbeda |
| Profil | `/profil` | Pengguna terautentikasi |
| Dashboard Admin | `/admin/dashboard` | Admin |
| Layanan Peminjaman | `/admin/peminjaman` | Admin |
| Pengajuan Buku | `/admin/pengajuan-buku` | Admin |
| Dashboard Owner | `/owner/dashboard` | Owner |
| Laporan Peminjaman | `/owner/laporan` | Owner |
| Manajemen Buku | `/owner/kelola-buku` | Owner |
| Persetujuan Buku | `/owner/persetujuan-buku` | Owner |
| Pantau Pinjaman | `/owner/pinjaman` | Owner, pemantauan |
| Tim & Akses | `/owner/tim` | Owner |
| Pengaturan QRIS | `/owner/qris-statis` | Owner |
| Rak Fisik | `/rak-fisik` | Owner/Admin |
| QR & Label | `/label-buku` | Owner/Admin |
| Kasus Buku | `/kasus-buku` | Owner/Admin |

Owner tidak mengajukan pinjaman pribadi dan tidak menggantikan halaman layanan Admin dengan dashboard operasional. Admin mengajukan penambahan/perubahan koleksi kepada Owner; Owner melakukan pengelolaan langsung. Hak akses endpoint tetap mengikuti backend yang ada; jangan menganggap menyembunyikan menu sebagai keamanan.

## 5. Spesifikasi setiap halaman

### 5.1 Autentikasi dan profil

- Masuk: satu kolom, logo asli, judul Masuk, email, kata sandi, tampil/sembunyikan, error di dekat field. Pertahankan Google login/Firebase, registrasi, OTP dan reset password sesuai fitur yang tersedia. Tidak ada panel promosi kosong atau login sosial baru yang tidak didukung.
- Daftar: langkah yang memang dibutuhkan server, termasuk nama tampilan dan verifikasi bila diwajibkan. Tampilkan langkah aktif, bukan ilustrasi onboarding dekoratif.
- Lupa kata sandi: instruksi jelas dan hasil permintaan, tanpa membocorkan informasi akun yang tidak diperlukan.
- Profil: identitas, email, pengaturan akun dan tindakan yang didukung. Jangan mengarang fitur foto profil atau pengaturan yang belum ada.
- Notifikasi: daftar kronologis, status belum dibaca, tautan ke transaksi terkait jika didukung. Loading/error/empty state jelas.

### 5.2 Anggota

| Halaman | Susunan | Aksi utama | Ketentuan |
|---|---|---|---|
| Beranda | Judul ringkas; pinjaman berjalan jika ada; rak buku tersedia; koleksi tersimpan; kategori | Jelajahi buku | Jangan membuat progres membaca palsu atau hero marketing |
| Katalog | Pencarian; kategori; grid sampul asli; ketersediaan | Buka detail buku | Filter mudah direset, hasil sesuai data; pertahankan favorit |
| Detail buku | Sampul besar 2:3; judul, penulis, ISBN, kategori, stok; sinopsis | Pinjam buku | Favorit sebagai aksi sekunder; staff tidak dapat mengajukan |
| Rak digital | Koleksi tersimpan berbentuk grid; pencarian | Buka buku | Jelaskan bahwa ini daftar buku fisik yang disimpan, bukan e-book |
| Pengajuan | Dialog fokus: sampul, judul, durasi, ringkasan aturan | Ajukan pinjaman | Durasi 1-7 hari; cek batas tiga aktif/pending dari server |
| Pinjaman saya | Kapasitas; tab berjalan/menunggu/riwayat; daftar sampul, status dan jatuh tempo | Buka detail | Kartu LSU dalam dialog; pembatalan hanya sesuai status |
| Detail pinjaman | Judul, kode eksemplar, status, tanggal serah terima/tenggat, riwayat, biaya jika ada | Tampilkan QR anggota atau lihat tagihan | Jangan memperkirakan tagihan akhir sendiri; gunakan saldo server |
| Tagihan | Saldo perlu tindakan; menunggu verifikasi; lunas; daftar transaksi | Buka tagihan | Status menunggu Owner dan menunggu verifikasi dipisahkan |
| Pembayaran | Nominal, rincian tagihan, QRIS asli sesuai konfigurasi, referensi transaksi | Kirim laporan pembayaran | QRIS statis memerlukan nominal manual; laporan bukan status lunas |

### 5.3 Admin

| Halaman | Susunan | Aksi utama | Ketentuan |
|---|---|---|---|
| Dashboard | Antrean pengajuan/pengembalian; jumlah per tab; daftar pekerjaan; akses inventaris | Layanan peminjaman | Tidak ada enam kartu KPI yang menduplikasi isi antrean |
| Layanan peminjaman | Pencarian LSU/scan; daftar anggota atau antrean; detail satu transaksi | Konfirmasi serah terima | Kamera, foto dan scanner USB tetap tersedia sesuai implementasi |
| Serah terima | Identitas anggota, buku, pilihan eksemplar LSB dan alamat rak, konfirmasi fisik | Catat serah terima | Tidak memilih otomatis eksemplar tanpa konfirmasi; stok dan tenggat berubah setelah sukses server |
| Pengembalian | Pilih satu buku yang sedang dipinjam; kondisi Normal/Rusak/Hilang; ringkasan hasil | Konfirmasi kondisi buku | Normal/rusak hanya dicatat diterima jika buku fisik benar-benar diterima; kehilangan tidak berpura-pura diterima |
| Pengajuan buku | Daftar status; tombol pengajuan; detail form perubahan | Kirim pengajuan | Tidak melakukan edit langsung yang melewati persetujuan Owner |
| Katalog staff | Tabel thumbnail, judul, ISBN, kategori, stok, status | Buka detail | Tidak menggunakan grid katalog anggota untuk pekerjaan inventaris |
| Denda & pembayaran | Antrean laporan; filter; referensi; detail mutasi | Verifikasi atau tolak | Catatan dan pengecekan dana masuk; cegah pengajuan ulang saat pending |
| Kasus buku | Tab Terlambat/Rusak/Hilang; nomor pinjaman, anggota, status, detail | Proses kasus sesuai kewenangan | Pembayaran dan penggantian mengikuti status kasus yang sebenarnya |

### 5.4 Owner

| Halaman | Susunan | Aksi utama | Ketentuan |
|---|---|---|---|
| Dashboard | Ringkasan jumlah yang relevan; transaksi terbaru; antrean keputusan; tautan laporan dan tim | Buka pekerjaan prioritas | Angka hanya dari backend; tidak ada dummy trend atau KPI dekoratif |
| Laporan | Pilih Harian/Mingguan/Bulanan/Tahunan; total; grafik; rincian tabel; buku populer | Ganti periode | Label WIB, integer ticks, nol sebagai empty state atau nol yang jelas, nilai tidak diubah demi estetika |
| Manajemen buku | Tab Semua/Aktif/Arsip/Belum unggah sampul; search; sort; satu tabel | Tambah buku | Thumbnail, judul/penulis, ISBN, kategori, stok, harga tercatat, status dan aksi |
| Tambah/edit buku | Kolom informasi + inventaris; panel sampul; tombol simpan/batal | Simpan buku | Semua field lama dan validasi dipertahankan; preview sampul; gagal unggah tidak membuat duplikat |
| Persetujuan buku | Antrean; jenis; pemohon; tanggal; perbandingan sebelum/sesudah; keputusan | Setujui/tolak | Alasan penolakan wajib; perubahan baru berlaku sesuai respons server |
| Pantau pinjaman | Tabel transaksi; pencarian; filter status/tanggal sesuai dukungan; rincian | Buka detail | Pengawasan; bukan pengajuan pinjaman pribadi |
| Denda & pembayaran | Ringkasan tagihan dan klaim; detail; riwayat | Periksa transaksi | Jangan membuat laporan dana masuk dari data simulasi |
| Tim & akses | Daftar akun, role, status/aksi yang memang didukung | Kelola akses | Owner-only; tidak mengekspos password atau data rahasia; konfirmasi tindakan sensitif |
| Pengaturan QRIS | Gambar merchant, status konfigurasi, instruksi, pengaturan yang didukung | Simpan QRIS | QR eksperimen/test tidak dianggap QRIS dinamis resmi |

### 5.5 Halaman koleksi dan kasus yang dipakai staff

**Rak Fisik**: satu halaman dengan tab Daftar Rak dan Penempatan Buku. Tabel rak berisi kode dan lokasi, sesuai data yang tersedia. Penempatan buku: pilih judul melalui pencarian sampul dan ISBN; daftar kode LSB setiap eksemplar; pilih rak; simpan lokasi dengan aksi eksplisit. Buku dipinjam atau eksemplar retired tidak dipindah jika backend mengunci. Tampilkan lokasi belum ditetapkan sebagai keadaan nyata, bukan rak palsu.

**QR & Label**: header ringkas, pencarian, filter, tabel eksemplar, checkbox seleksi, jumlah terpilih, pratinjau, cetak. Pertahankan batas batch dan ukuran cetak saat ini. Bedakan QR LSU (identitas anggota) dari kode LSB (eksemplar). Cetak hanya pilihan yang dikonfirmasi, bukan seluruh data secara tidak sengaja.

**Kasus Buku**: list/detail, bukan kartu kasus berulang. Header detail berisi anggota, judul, nomor pinjaman, LSB, kondisi dan status. Bagian kronologi, keputusan, biaya, tindakan yang tersedia. Tombol penyelesaian hanya aktif setelah syarat backend terpenuhi. Penggantian buku dan kompensasi uang tidak menjadi dua kewajiban sekaligus.

## 6. Business rules yang tidak boleh berubah karena UI

Baseline merujuk pada DESIGN.md, worker/circulation.ts, worker/member-circulation.ts, worker/library-payments.ts dan worker/book-approvals.ts. Backend adalah sumber kebenaran jika ada perbedaan dengan dokumentasi.

| Aturan | Baseline yang ditemukan |
|---|---|
| Durasi pinjaman | 1-7 hari; tenggat dimulai dari serah terima, bukan pengajuan |
| Kapasitas anggota | Maksimal tiga pinjaman aktif/pending |
| Keterlambatan produksi | Rp50.000 per 2 hari, maksimum Rp250.000; gunakan perhitungan server |
| Kerusakan baru | Rp150.000 ditambah denda telat bila berlaku; persetujuan Owner sesuai backend |
| Kehilangan baru | Rp150.000 atau pengganti buku asli; kasus lama mengikuti nominal tersimpan |
| Uji lokal | Mode 2 menit, denda uji Rp20.000 sekali setelah tenggat pada UI baseline; jangan kirim dana nyata |
| Pembayaran | QRIS statis merchant; laporan referensi; verifikasi mutasi sebelum lunas |
| Pengajuan koleksi | Admin mengajukan, Owner memutuskan |
| Lokasi fisik | Buku memiliki eksemplar LSB; rak menyimpan lokasi; LSU mengidentifikasi anggota |

Jangan ubah jadwal reminder, kebijakan email, atau penanganan kasus lama dalam redesign tanpa audit backend terpisah. Tidak ada fitur auto-settlement baru. Satu sumber perhitungan server, bukan formula berbeda di tiap komponen.

### Alur anggota -> Admin -> Owner

1. Anggota memilih buku, durasi, mengajukan. Status menunggu; belum menghitung tenggat.
2. Admin mencari LSU atau membuka antrean, memilih pengajuan dan LSB fisik yang tepat, mencocokkan label, mengonfirmasi serah terima.
3. Server memvalidasi stok, role, status, dan eksemplar. Setelah sukses, pinjaman aktif dan tenggat tampil di anggota.
4. Pengembalian: Admin memilih transaksi dan kondisi. Normal dicatat sesuai backend; rusak diteruskan untuk keputusan Owner jika diperlukan; hilang menjadi kasus terpisah. Jangan menyatakan kasus selesai sebelum server mengonfirmasi.
5. Jika ada tagihan, tampilkan perincian server dan aksi sesuai status. Anggota membayar melalui merchant dan melapor. Staff memeriksa mutasi lalu memverifikasi atau menolak. Status lunas hanya setelah backend mengonfirmasi.
6. Penggantian fisik: cocokkan ISBN/edisi asli dan bukti pembelian, catat penerimaan sesuai alur yang ada. Cegah tagihan ganda antara kompensasi uang dan penggantian fisik.

## 7. Sampul asli: regresi yang wajib dicegah

Ini adalah syarat penerimaan, bukan dekorasi. Dilarang mengganti sampul buku asli menjadi kotak judul, ilustrasi AI, atau poster generik karena redesign.

- Inventarisasi dulu buku yang memiliki `cover_url`, cek URL dan respons gambar pada database lokal yang digunakan pengguna. Bedakan URL yang tersimpan, aset bundel lama, referensi ISBN, serta gambar yang gagal dimuat. Jangan mengasumsikan sumber lama tanpa pemeriksaan.
- Prioritas: foto edisi fisik yang diunggah dan berhasil dimuat; sumber gambar lama yang terbukti merupakan sampul asli; referensi ISBN valid melalui Open Library yang sesuai edisi bila tersedia. Baseline saat ini menolak aset mock `/book-covers/` dan mencari ISBN yang valid. Jika ada aset lama yang benar-benar asli, audit per file sebelum memulihkannya.
- Jangan menimpa `cover_url`, menghapus file/KV, menjalankan seed, atau mengubah ISBN hanya untuk mencari gambar yang lebih cantik. Tidak semua ISBN dummy/valid memiliki sampul di katalog eksternal.
- Jika tidak ada sampul asli yang dapat dimuat, tampilkan ikon netral dan status singkat. Owner dapat mengunggah foto sebenarnya. Referensi eksternal bukan bukti foto eksemplar fisik.
- Gunakan satu `BookCover` di beranda, katalog, detail, rak, manajemen, editor dan pinjaman; gunakan loader yang bisa pulih saat URL berubah. Sampul proporsional 2:3, `object-fit: contain`, tidak meregang.
- Uji JPG/PNG/WebP maksimal 2 MB mengikuti validasi yang ada, preview, edit tanpa mengganti foto, upload gagal/retry, URL rusak, gambar 1px, ISBN dummy, dan edisi berbeda.

## 8. Komponen dan keadaan interaksi

Satu definisi untuk Button, Input, Select, Tabs, Badge, Dialog, DropdownMenu, Table/DataTable, EmptyState, ErrorState, Skeleton, BookCover, PageHeader, FilterBar, DetailPanel dan StatusLabel. Nama komponen usulan tidak berarti semuanya sudah tersedia.

- Button: primary untuk aksi utama; outline untuk aksi sekunder; ghost untuk menu; destructive untuk pembatalan/penolakan/arsip bila relevan. Disabled hanya saat memang tidak dapat dilakukan; beri alasan jika perlu.
- Table: header konsisten, separator, row 52-64 px atau lebih bila judul panjang, kolom angka rata kanan, status teks + warna, menu tiga titik dengan label aksesibel. Pagination/filter berasal dari data benar, bukan hitungan palsu.
- Form: label jelas, error dekat field, state tersimpan/gagal, jangan hapus input pengguna saat request gagal. Gunakan halaman penuh untuk editor kompleks, dialog untuk konfirmasi kecil, panel detail jika mengurangi perpindahan.
- Semua halaman: loading, empty, error, success, disabled, dan permission-denied harus ada. Jangan tampilkan angka 0 untuk request gagal. Jangan menutup dialog sebelum transaksi berhasil. Hindari duplicate submit.
- Aksesibilitas: navigasi keyboard, focus trap/restore, Escape, label input, urutan tab, scroll dialog pada mobile, reduced motion, ikon tanpa teks wajib aria-label. Grafik harus memiliki nilai alternatif dalam tabel.

## 9. Arsitektur implementasi yang diusulkan

Pertahankan folder feature dan kontrak yang ada. Jangan melakukan rename massal pada API atau database. Struktur berikut target tanggung jawab, bukan perintah memindahkan semua file sekaligus.

```text
src/
  app/                    # routing, auth, state, koordinasi halaman
  styles/
    tokens.css            # satu sumber warna dan semantic tokens
    workspace.css         # satu shell/grid layout
    operations.css        # aturan tabel dan form bersama
  components/
    ui/                   # shadcn/Radix primitives yang sudah ada
    layout/               # sidebar, topbar, page header
    books/                # BookCover bersama + coverSources
  features/               # Beranda, Katalog, Admin, Owner, Peminjaman, dll.
  shared/                 # API, types, utilities
worker/                   # jangan ubah aturan tanpa kebutuhan terpisah
migrations/               # tidak ada migrasi hanya untuk redesign
tests/                   # pemeriksaan kontrak, role, UI dan alur
```

Hapus aturan CSS yang tumpang tindih hanya setelah semua selector dan consumer diketahui. Jangan menumpuk override baru di akhir file sebagai cara utama. Jika perlu perubahan data/endpoint untuk sebuah desain, dokumentasikan sebagai perubahan terpisah. Hindari dependency UI tambahan sebelum kebutuhan dan kompatibilitasnya dibuktikan.

## 10. Tahapan implementasi dan gerbang penerimaan

| Tahap | Hasil yang harus tersedia | Gate |
|---|---|---|
| 0. Baseline | Screenshot aplikasi yang benar-benar berjalan untuk ketiga role; daftar halaman, data sampul, rute dan aturan; lockfile valid | Build dan lint baseline diketahui; catat semua kegagalan lama, jangan sembunyikan |
| 1. Desain visual | Mockup desktop/mobile dalam light/dark: katalog anggota, layanan Admin, dashboard Owner, manajemen buku | Pengguna meninjau dan menyetujui desain sebelum rewrite besar |
| 2. Fondasi | Tokens, shell, navigasi, komponen bersama | Kontras, responsif, keyboard, semua rute dan akses role lolos |
| 3. Halaman inti | Beranda/katalog/detail, dashboard Admin/Owner, manajemen buku, pinjaman, pembayaran | Uji data asli lokal, sampul, transaksi dan klaim; screenshot dibandingkan dengan desain disetujui |
| 4. Operasional | Rak, label, pengajuan/persetujuan, kasus, laporan, tim, QRIS, profil | Uji alur end-to-end dan kondisi gagal; cetak dan scanner diuji |
| 5. Release | Review seluruh halaman, regresi, dokumentasi final, lockfile sinkron | Tidak ada blocker P0/P1; persetujuan visual pengguna sebelum merge |

Simpan perubahan dalam branch terpisah dan commit kecil yang dapat ditinjau. Jangan merge ke `main` hanya karena pemeriksaan regex lulus. Jangan reset database, jalankan migration/seed produksi, atau push secret.

## 11. Test plan nyata

### Build dan pemeriksaan kode

```powershell
# Jalankan dari folder project LembaraSmart, setelah memastikan git status.
git status
npm ci
npm run build
npm run lint
node tests/check-page-routes.mjs
node tests/check-role-experience.mjs
node tests/check-real-covers.mjs
node tests/check-rack-book-picker.mjs
node tests/check-loan-workspace.mjs
node tests/check-fines.mjs
node tests/check-book-approvals.mjs
```

Jika `npm ci` gagal karena lockfile tidak sinkron, audit `package.json` dan regenerasi lockfile secara sengaja (`npm install`), tinjau diff, lalu ulangi clean install. Jangan menghapus test yang gagal atau memaksa upgrade dependency untuk membuat status hijau. Periksa workflow CI dan jalankan seluruh tes relevan yang tercantum di repo.

### Matriks pengujian visual

Tiga role x dua tema x empat ukuran (1440, 1024, 768, 390 px). Ini menghasilkan 24 kombinasi dasar, diterapkan pada halaman relevan, ditambah layar sempit/tinggi pendek, zoom 200%, dan konten panjang. Simpan screenshot aplikasi aktual; preview HTML terisolasi tidak menggantikan pengujian aplikasi. Gunakan fixture lokal yang jelas terpisah dari produksi. Sampul unggahan asli harus tetap terlihat pada semua halaman konsumen.

### Kasus fungsional wajib

- Auth: daftar/login/Google/OTP/reset yang tersedia, keluar akun, refresh, akses route langsung role yang tidak berhak, browser back/forward.
- Katalog: pencarian/filter, detail, favorit, ISBN valid, cover asli, upload baru, upload gagal, edit tanpa menghapus sampul, arsip/pulihkan sesuai aturan.
- Pinjaman: 1 dan 7 hari, batas 3, pembatalan pending, stok habis, LSB salah, double submit, serah terima, waktu tenggat, return normal.
- Operasional: scanner kamera/USB/foto; izin kamera ditolak; assignment rak per eksemplar; borrowed/retired; cetak label satu dan batch sesuai batas.
- Kasus: terlambat, rusak menunggu Owner, setuju/tolak, hilang dengan kompensasi atau pengganti asli; pastikan stok dan status benar.
- Pembayaran: nominal server, QRIS statis, referensi, pending, ditolak, verifikasi dana, tidak bisa bayar ulang saat pending, simulasi lokal tanpa dana nyata.
- Laporan: tidak ada data, satu transaksi, jumlah besar, periode berbeda, integer ticks, angka tabel sama dengan grafik, zona waktu WIB.
- Error: jaringan gagal, respons kosong, API menolak, loading lama, dua klik, akun berubah, refresh data. Tidak ada false success atau angka palsu.

## 12. Checklist anti-template dan rubrik review

Tolak desain jika ada: overline dekoratif, headline marketing di halaman kerja, gradien/glow, kartu kosong, KPI berulang, judul/breadcrumb ganda, daftar dalam kartu berulang, tombol semua sama penting, font kecil tidak terbaca, modal di setiap aksi, scrollbar halaman horizontal, atau sampul buku palsu.

| Aspek | Bobot |
|---|---:|
| Tata letak dan hierarki | 25 |
| Efisiensi workflow dan navigasi | 25 |
| Identitas biru dan tema | 15 |
| Konsistensi komponen/tipografi | 15 |
| Tampilan sampul dan data buku | 10 |
| Responsif dan aksesibilitas | 10 |

Target review >= 85/100 berdasarkan screenshot dan uji nyata, bukan penilaian otomatis dari source. Blocker: regresi cover asli, auth/role bocor, kehilangan data, stok salah, pembayaran salah, build gagal, atau tindakan utama tidak bisa diakses. Blocker menggagalkan penerimaan meski nilai visual tinggi.

## 13. Instruksi singkat untuk developer/AI coding agent

Baca blueprint ini terlebih dahulu. Audit source dan baseline browser. Jangan implementasi seluruh halaman sekaligus tanpa review desain. Pertahankan merek biru, logo dan sampul asli; jadikan Apple Books/Shopify/Linear referensi interaksi saja. Gunakan komponen bersama dan satu token system. Jangan mengubah database, autentikasi, API, role, aturan pinjaman/denda, QRIS, atau seed tanpa izin. Implementasikan berdasarkan tahapan. Untuk tiap tahap, berikan daftar file berubah, screenshot aplikasi asli, hasil build/lint/test, daftar kegagalan dan keputusan desain. Jika tidak dapat menjalankan browser atau build, nyatakan secara jelas; jangan mengklaim pixel-perfect, selesai, atau semua fitur lolos. Jangan merge sebelum hasil visual disetujui pengguna.

## 14. Sumber dan batasan

Baseline source yang diperiksa langsung:

- DESIGN.md: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/DESIGN.md
- Route dan role: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/src/app/paymentRoutes.ts
- Menu: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/src/components/layout/SiteHeader.tsx
- Halaman: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/src/app/AppPages.tsx
- Palet: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/src/styles/tokens.css
- Sampul: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/src/components/books/coverSources.ts
- Denda: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/worker/library-payments.ts
- Serah terima: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/worker/member-circulation.ts
- Persetujuan: https://github.com/KahfiFauzan/Initial-LembaraSmart-source/blob/285a78da5fbcba64e3da95f278155b7e27c45ce5/worker/book-approvals.ts

Referensi desain konseptual: Apple Books, Shopify Admin, Linear. Dokumentasi sampul eksternal: https://openlibrary.org/dev/docs/api/covers .

Batasan: audit ini membaca source dan dokumentasi, bukan menjalankan aplikasi pada database pengguna. Palet, ukuran, struktur dan target nilai adalah rekomendasi desain. Ketersediaan sampul asli, lockfile, build, dan alur end-to-end harus diperiksa saat implementasi. Dokumen ini tidak melakukan perubahan pada GitHub atau database.

## Implementation correction V3
- Profile settings are separate Profile / Security views; passwords are collapsed until requested, no member marketing card for staff. Preserve existing profile PATCH, password POST and OTP reset flows.
- Collection defaults to an interactive cover shelf and selected-book detail panel, with optional table view for dense inventory. Existing upload, edit and archive handlers are unchanged. Neutral dark slate replaces the overly blue canvas; brand navy, blue logo and blue actions remain.
- Verify the checked-out branch and displayed account menu version (Antarmuka v3) before comparing screenshots. No database changes. Browser QA includes profile and inventory view switching.

- Exact ISBN references for 12 catalog editions were checked against Google Books bibliographic records. The original upload remains first, Open Library second, and Google Books volume thumbnail is the next fallback for these editions. External image availability is not guaranteed; no generated cover artwork is substituted. Team management now separates accounts and invitations with real role filters.
