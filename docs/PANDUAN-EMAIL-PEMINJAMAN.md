# Email peminjaman dan pengingat pengembalian — LembaraSmart

## Kapan anggota mendapat email?
| Aktivitas | Email | Notifikasi aplikasi |
| --- | --- | --- |
| Ajukan buku | Belum, pengajuan menunggu Admin | Ya |
| Disetujui petugas (ACC) | Belum, buku belum diserahkan | Ya |
| Admin scan QR dan benar-benar menyerahkan buku | Bukti peminjaman ke email anggota | Ya |
| 2–4 hari pinjam | Satu email pengingat saat sisa 1 hari (H-1) | Ya |\n| 5–7 hari pinjam | Pengingat pertama saat sisa 3 hari (H-3) | Ya |\n| 5–7 hari pinjam | Pengingat kedua saat sisa 1 hari (H-1) | Ya |
| 1 hari pinjam: 6 jam sebelum jatuh tempo | Pengingat pengembalian 6 jam | Ya |
| Buku sudah dikembalikan | Tidak dikirimi pengingat berikutnya | Riwayat tetap ada |

Email bukti peminjaman mencantumkan judul buku, kode eksemplar, ID transaksi,
waktu serah-terima, lama pinjaman, dan batas pengembalian dalam WIB.


### Contoh 7 hari
Pinjam 5 Desember pukul 10.00 WIB, tenggat 12 Desember pukul 10.00 WIB:
- 5 Desember: email konfirmasi ketika petugas menyerahkan buku
- 9 Desember sekitar pukul 10.00: pengingat H-3
- 11 Desember sekitar pukul 10.00: pengingat H-1
- Setelah pengembalian: tidak ada pengingat tambahan

## Bagaimana sistem bekerja?
- Semua email dikirim oleh **Cloudflare Worker** melalui EmailJS. Tidak ada private key di React.
- Sistem memakai email pengguna yang terdaftar, **bukan email yang dimasukkan
  manual oleh Admin**.
- Setelah serah-terima buku berhasil, Worker membuat satu baris
  `loan_checkout_emails` yang unik per peminjaman. EmailJS dicoba segera.
  Jika gagal, penanda tetap tersimpan agar Cron mencoba lagi.
- Cron `0 * * * *` **mengecek setiap jam**, tetapi tidak mengirim email setiap jam.
  Email pengingat dikirim **sekali per tahap**: satu kali H-1 untuk durasi 2–4 hari;
  dua kali (H-3 lalu H-1) untuk durasi 5–7 hari; dan satu kali ketika sisa
  6 jam untuk durasi 1 hari. Karena pengecekan berkala, waktunya bisa bergeser
  hingga sekitar satu jam. Tidak ada email berkala setiap jam.
- `loan_reminder_steps` memakai kunci unik `(loan_id, stage)` sehingga email H-3
  dan H-1 tidak saling menimpa serta masing-masing tidak dikirim berulang.
  Jika EmailJS gagal, sistem mencoba ulang pada pemeriksaan berikutnya selama
  masih dalam jendela tahap terkait dan buku belum jatuh tempo.
- Migrasi `0027_multi_stage_loan_reminders.sql` mempertahankan isi tabel lama
  `loan_reminders`, dan mengimpor riwayat status pengirimannya agar tidak ada
  email lama yang dikirim ulang setelah pembaruan.
- Email tidak dikirim untuk pengajuan belum aktif dan berhenti setelah buku
  berstatus returned. Akun demo `@example.com` tidak dipakai untuk pengiriman
  email sungguhan.
- Riwayat in-app tetap dibuat meskipun EmailJS sedang tidak tersedia.

## Jalankan di komputer (PowerShell)
```powershell
cd "E:\Project\Flutter\LembaraSmart\lembarasmart"
git fetch origin
git switch improve/rak-owner-admin-usability
npm install
npx wrangler d1 migrations apply lembarasmart-db --local
npm run dev
```

Pastikan EmailJS benar-benar dikonfigurasi di Worker:
`EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`,
`EMAILJS_PUBLIC_KEY`, dan `EMAILJS_PRIVATE_KEY`.
Gunakan template EmailJS dengan `To Email = {{to_email}}`,
`Subject = {{subject}}`, dan `Content = {{message}}`.
Jangan pernah mengunggah `.dev.vars` ataupun private key ke GitHub.

### Simulasi pengingat lokal
Menjalankan `npm run dev` saja **tidak** memicu Cron secara otomatis.
Kamu dapat menjalankan handler secara manual setelah aplikasi lokal aktif:

```powershell
Invoke-WebRequest "http://localhost:5173/cdn-cgi/local/scheduled?format=json"
```

Jika rute uji belum tersedia pada konfigurasi lokal, gunakan
`npx wrangler dev --test-scheduled` di terminal terpisah lalu jalankan
`Invoke-WebRequest "http://localhost:8787/cdn-cgi/local/scheduled?format=json"`.
Simulasi ini hanya memproses transaksi yang sudah masuk jendela pengingat.

### Cek hasilnya
1. Login dengan akun anggota yang menggunakan **email nyata** dan telah terverifikasi.
2. Anggota mengajukan buku 2 hari, Admin menyetujui, lalu scan QR buku untuk
   menyerahkan fisiknya. Email bukti peminjaman mulai dicoba pada serah-terima,
   bukan saat pengajuan.
3. Untuk pengingat, cek kembali ketika waktunya H-3, H-1 atau sisa 6 jam, atau pada simulasi lokal
   sesudah jam yang semestinya. Cek email, folder Spam, serta EmailJS Email History.
4. Menekan proses serah-terima dua kali tidak membuat dua email bukti.
   Memicu Cron dua kali tidak membuat dua email pengingat yang telah berhasil dikirim.

### Saat ingin online
- Terapkan **migrasi 0025, 0026 dan 0027** ke remote hanya setelah membuat backup D1,
  menguji branch, dan meninjau Pull Request.
- Deploy Worker melalui proses resmi proyek. Wrangler akan memasang Cron Trigger
  dari `wrangler.jsonc` ketika deploy.
- Cron Cloudflare menggunakan zona waktu UTC, tetapi pengingat membandingkan
  timestamp absolut dan email menampilkan waktu WIB. Cron dapat membutuhkan
  beberapa menit sebelum aktif setelah deploy.
- Respons sukses dari EmailJS hanya berarti penyedia menerima permintaan;
  tidak menjamin Gmail penerima sudah menerima pesan.
