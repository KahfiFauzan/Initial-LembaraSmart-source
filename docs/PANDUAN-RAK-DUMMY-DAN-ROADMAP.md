# Panduan Rak Fisik dan Rak Digital — LembaraSmart

> **Mode tester lokal.** Jangan menerapkan seed demo ini ke Cloudflare D1 `--remote` atau data perpustakaan nyata.
> Demo rak tidak menghapus peminjaman, stok, password, sesi, atau judul yang sudah tersimpan.

## Apa bedanya?

| Istilah | Maksud | Akses |
| --- | --- | --- |
| Katalog | Daftar semua judul yang tersedia untuk dipinjam | Semua orang |
| Rak Fisik | Tempat *eksemplar asli* berada di gedung perpustakaan | Owner dan Admin |
| Rak Digital Saya | Bookmark/favorit judul buku per akun, bukan file PDF/e-book | Setiap akun login |
| Sirkulasi | Pengajuan, ACC, penyerahan, dan pengembalian fisik | Anggota + petugas |
| Kode eksemplar | Identitas salinan fisik yang spesifik, misalnya `LSB-000001-0001` | Admin saat penyerahan |

**Contoh:** Judul Atomic Habits punya beberapa eksemplar. Eksemplar
`LSB-000001-0001` ada di rak A-02. Anggota bisa *menyimpannya ke Rak Digital*
tanpa mengubah stok; stok baru berkurang saat buku fisik diserahkan kepada
anggota dan pinjaman diaktifkan.

## Isi dummy yang tersedia

Enam rak: A-01 Fiksi, A-02 Pengembangan Diri, B-01 Sejarah, B-02 Teknologi,
C-01 Bisnis, C-02 Pendidikan. Masing-masing memiliki ruang dan catatan.
Hingga tiga eksemplar per judul contoh ditempatkan hanya jika belum mempunyai
rak dan tidak sedang dipinjam.

Favorit Rak Digital milik tiga akun demo:

- `owner@example.com`: Atomic Habits, Sapiens.
- `admin@example.com`: The Midnight Library, Atomic Habits.
- `rexxazstore@example.com`: Atomic Habits, The Midnight Library, Sapiens, dan
  Laut Bercerita jika judul itu sudah ada.

### Persiapan: terminal PowerShell di folder proyek

```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git pull --ff-only origin main
npx wrangler d1 migrations apply lembarasmart-db --local
```

Pastikan akun dummy sudah tersimpan jika ingin Rak Digital otomatis terisi.
Jika belum, jalankan `node scripts/seed-local-accounts.cjs` dan *terapkan SQL
sementara yang ditampilkan script tersebut* terlebih dahulu.

Bila ingin menambah contoh judul yang lebih beragam (opsional):

```powershell
.\scripts\seed-local-demo-books.ps1 -ConfirmSeed
```

**Isi rak fisik + Rak Digital sekaligus:**

```powershell
.\scripts\seed-local-demo-racks.ps1 -ConfirmSeed
```

Script membuat backup D1 lokal dahulu ke
`Documents\LembaraSmart-D1-Backups`, lalu hanya memakai
`wrangler d1 ... --local`. File backup mungkin mengandung *hash password*:
jangan upload ke GitHub atau bagikan kepada orang lain.

Jika script dijalankan ulang, ia **tidak menggandakan rak/favorit**, tidak
menimpa posisi yang sudah dipilih, dan tidak memindahkan buku yang sedang dipinjam.

## Coba dari tiga peran

1. Login **Owner** di localhost. Buka **Lainnya → Rak Fisik** untuk melihat
   lokasi dan jumlah eksemplar. Buka **Lainnya → Rak Digital Saya** untuk melihat
   favorit akun Owner.
2. Login **Admin**. Di **Rak Fisik**, pilih judul Atomic Habits lalu lihat
   kode eksemplar dan posisi A-02. Di **Sirkulasi**, proses pengajuan anggota.
3. Login **Anggota** `rexxazstore@example.com`. Buka **Lainnya → Rak Digital Saya**
   untuk melihat judul yang tersimpan. Bukalah **Buku**, tekan ikon simpan
   pada judul lain, lalu kembali ke Rak Digital. Untuk meminjam, gunakan
   **Sirkulasi / Pinjaman Saya**, bukan tombol favorit.

**Kenapa tidak terlihat?** `Rak Fisik` hanya tampil untuk Owner dan Admin.
Rak Digital perlu login ke akun yang pernah menyimpan buku. Jika buku contoh
tidak ada, jalankan demo buku terlebih dahulu. Jangan jalankan seed pada remote.

## Roadmap yang realistis untuk portofolio

| Tahap | Sasaran | Bukti selesai |
| --- | --- | --- |
| 1. Data & rak | Katalog, eksemplar, rak fisik, Rak Digital, akun dummy | Semua tampil di localhost |
| 2. Peminjaman | Batas 3 buku, maksimal 7 hari, ACC, scan QR anggota, kode eksemplar | Alur User → Admin berhasil |
| 3. Pengembalian | Kondisi normal, rusak, hilang; persetujuan Owner, denda, QRIS | Audit kasus dan pembayaran jelas |
| 4. Analitik Owner | Grafik handoff harian/mingguan/bulanan/tahunan, buku populer | Angka berasal dari riwayat penyerahan |
| 5. Integrasi mobile | Flutter dengan Worker/D1 API yang sama, pengujian keamanan, deployment | Web dan mobile memakai data yang konsisten |

**Fokus sekarang:** tahap 1 dan 2 sampai kamu paham alurnya. Integrasi e-book
berlisensi bukan syarat untuk perpustakaan peminjaman buku fisik.
