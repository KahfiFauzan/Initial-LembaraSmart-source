# QRIS Default GoPay Merchant — REXXAZ STORE

Owner LembaraSmart meminta QRIS **asli dari poster gambar GoPay Merchant miliknya**
menjadi default. Kode QR dari gambar sudah berhasil dibaca dan checksum QRIS
statisnya dapat divalidasi. Identitas merchant dalam kode: **Rexxaz Store**,
NMID berakhiran **...7412**, dalam rupiah (IDR).

## Yang otomatis setelah `git pull`
- **Tidak perlu** upload gambar lagi dan **tidak perlu** `npm run seed:testcases`.
- Di `/owner/qris-statis`, QRIS **Default aktif — Rexxaz Store** muncul.
  Tampilannya merupakan rendering QR vektor yang bersumber dari payload QRIS
  statis pada gambar awal, jadi terlihat tajam dan dapat dipindai dari layar.
- Di `/denda`, anggota dengan tagihan positif akan melihat QRIS statis yang
  sama beserta **nominal tagihan dari server**. Nominal itu harus **diisi
  manual** pada aplikasi pembayaran.
- Owner yang mengunggah QRIS statis baru otomatis mengganti default untuk
  tampilan pembayaran dan pratinjau nominal. QRIS lama tidak dipakai untuk
  tagihan baru setelah unggahan tersebut.
- Jika pemilik belum pernah mengunggah QRIS baru, kode default tetap tersedia
  meskipun tabel pengaturan pembayaran D1 kosong.

## Pengujian di localhost
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git switch main
git pull --ff-only origin main
npm run dev
```
Login sebagai Owner dan buka `http://localhost:5173/owner/qris-statis`.
QRIS default langsung terlihat. Pada panel **Pilih kategori denda untuk
generate QRIS**, pilih kategori lalu tarif contoh. Nominal otomatis terisi
sesuai kategori.

| Kategori uji | Kondisi | Nominal |
| --- | --- | ---: |
| Denda telat | Telat 1–2 hari | Rp50.000 |
| Denda telat | Telat 3–4 hari | Rp100.000 |
| Denda telat | Telat 5–6 hari | Rp150.000 |
| Denda telat | Telat 7–8 hari | Rp200.000 |
| Denda telat | Telat 9+ hari (batas maksimal) | Rp250.000 |
| Rusak / hilang | Buku rusak baru (tanpa keterlambatan) | Rp150.000 |
| Rusak / hilang | Buku hilang (kompensasi tetap) | Rp150.000 |
| Rusak + telat | Rusak + telat 1–2 hari | Rp200.000 |
| Rusak + telat | Rusak + telat 3–4 hari | Rp250.000 |
| Rusak + telat | Rusak + telat 5–6 hari | Rp300.000 |
| Rusak + telat | Rusak + telat 7–8 hari | Rp350.000 |
| Rusak + telat | Rusak + telat 9+ hari | Rp400.000 |

Kategori **Nominal lain** menerima nominal pilihan sendiri Rp1.000–
Rp100.000.000. Setelah memilih tarif, tekan **Generate QRIS uji** untuk
melihat kode QR baru. QR uji menyisipkan nominal dan checksum sesuai format
EMV yang digunakan proyek; **nama kategori hanya label dalam UI**, tidak
disimpan sebagai bukti pembayaran dan tidak dimasukkan sebagai keterangan
merchant di kode QR.

Denda terlambat tetap mengikuti kebijakan aktif: Rp50.000 per dua hari
keterlambatan (dibulatkan ke atas), maksimal Rp250.000 untuk unsur telat.
Kerusakan baru Rp150.000 ditambah denda telat; kehilangan tetap Rp150.000
tanpa menggandakan denda telat. Pengembalian normal tepat waktu tidak
membuat QRIS karena tidak ada tagihan.

Pratinjau Owner adalah alat menguji QRIS merchant, bukan menagih anggota:
nilainya **tidak** mengubah jumlah tagihan D1. Pada halaman `/denda`,
QR bernominal tetap otomatis mengikuti saldo tagihan yang benar-benar
tercatat pada pinjaman.

Bila menguji QR dengan akun seed yang sudah pernah dibuat, email anggota
`@demo.invalid` hanya merupakan **email login dummy** — tidak ada kaitan
dengan keaslian QRIS. Saat melakukan seed ulang, password tester diacak
dan ditampilkan di terminal.

## Keamanan dan keterbatasan
- Repo GitHub LembaraSmart saat ini **publik**. QRIS statis default ini
  sengaja tersedia untuk dipindai dan alamat pembayaran merchant juga
  terlihat di kode sumber. Tidak ada token, PIN, password, atau kredensial
  settlement GoPay yang disimpan di source.
- QRIS yang dibaca adalah QRIS statis benar-benar milik merchant yang
  ditampilkan di poster, **bukan** QRIS dummy dan **bukan** QRIS dinamis resmi.
- Jika nama merchant di aplikasi pembayaran **tidak cocok dengan
  Rexxaz Store**, jangan bayar. Hubungi Owner untuk mengganti QRIS.
- Tidak ada konfirmasi uang masuk otomatis. Petugas tetap harus
  memeriksa mutasi merchant GoPay sebelum menyatakan tagihan lunas.
- **Jangan gunakan** QRIS nominal yang dibentuk oleh mode eksperimen untuk
  pembayaran sungguhan tanpa dukungan penyedia QRIS.
- Uji otomatis memverifikasi sintaks, checksum, tampilan komponen,
  serta siapa yang berhak mengganti QRIS. Ini bukan verifikasi saldo
  merchant atau jaminan penerimaan uang.

## Cara Owner mengganti
Login sebagai Owner → `/owner/qris-statis` → **Ganti QRIS default** →
pilih file PNG/JPG/WebP yang mengandung QRIS statis asli merchant baru →
aplikasi membaca kode QR dan meminta Worker memvalidasi checksum EMV →
simpan. QRIS baru dipakai di halaman Denda. Jika pembaca gambar gagal,
ambil screenshot QRIS langsung dari aplikasi merchant, bukan foto buram.
