# Uji peminjaman 2 menit dan denda dummy Rp20.000

Mode ini hanya boleh dibuat dan digunakan melalui **localhost / 127.0.0.1**.
Bukan perubahan kebijakan produksi: pinjaman normal tetap 1–7 hari dengan
denda **Rp50.000 setiap dua hari keterlambatan yang mulai berjalan**, maksimal Rp250.000.

## Alur tes (tanpa uang nyata)

1. Buka http://localhost:5173 dan masuk sebagai akun anggota tester.
2. Di katalog pilih buku → **Ajukan peminjaman** → pilih
   **2 menit (uji lokal · denda Rp20.000 setelah lewat)**.
3. Login Admin/Owner di sesi browser lain. Buka Sirkulasi, cari anggota,
   ACC jika diperlukan, lalu catat serah-terima buku fisik.
4. **Timer 2 menit dimulai saat buku diserahkan**, bukan saat diajukan.
5. Sebelum jatuh tempo, denda tester Rp0. Setelah lewat, langsung Rp20.000.
   Nilainya **tetap Rp20.000**, bahkan jika melewati lima menit atau dua hari.
6. Buka **Pinjaman Saya** (anggota), **Kembalikan** (Admin), dan
   **Denda & QRIS**. Ketiganya harus menunjukkan denda Rp20.000
   untuk transaksi bertanda uji lokal itu.
7. Admin/Owner dapat melihat contoh QRIS **Uji lokal 2 menit** di katalog
   QRIS, atau membuka **QRIS tagihan anggota** yang nominalnya dibaca dari D1.
8. QRIS yang memiliki nominal otomatis adalah **MODE UJI**, bukan QRIS dinamis
   resmi GoPay. **Jangan scan untuk mentransfer uang sungguhan.** Jangan
   mengajukan laporan pembayaran palsu sebagai pembayaran berhasil.

## Tabel hasil

| Kondisi pinjaman uji 2 menit | Denda |
| --- | ---: |
| Sebelum / tepat pada tenggat | Rp0 |
| Terlambat 1 detik | Rp20.000 |
| Terlambat 5 menit | Rp20.000 |
| Terlambat 1 hari | Rp20.000 |
| Terlambat 10 hari | Rp20.000 |

Tarif ini hanya berlaku jika transaksi mempunyai penanda
`local_only_two_minute_borrows` pada D1 lokal dan permintaan berasal
langsung dari localhost. Mengubah `duration_days` menjadi 1 di frontend
atau memalsukan parameter waktu tidak akan mengaktifkan tarif dummy.

Normal, rusak, dan kehilangan tetap alur berbeda. Jika buku hilang,
kompensasi kehilangan tetap mengikuti kebijakan kasus hilang; ini bukan
bagian dari tarif denda dummy keterlambatan.

## Tidak merusak histori

- Durasi normal dan skema D1 produksi tidak berubah.
- Denda normal dan QRIS pembayaran asli tetap mengacu pada saldo server.
- Pengembalian uji yang sudah selesai sebelumnya **tidak ditulis ulang**;
  nominal `fine_idr` historis tetap seperti tersimpan.
- Jangan reset D1 asli untuk menjalankan tester. Buat pinjaman uji baru.
- Katalog QRIS Rp20.000 hanya tersedia dalam request localhost. Kode QR
  otomatis itu eksperimen dan tidak boleh dipakai untuk transfer nyata.

## Menjalankan versi terbaru

```powershell
cd "E:\\Project\\Flutter\\LembaraSmart\\lembarasmart"
git pull --ff-only origin main
npm run dev
```

Tidak memerlukan migrasi baru untuk tarif uji ini.
