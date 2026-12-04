# Menggabungkan pembaruan ke proyek LembaraSmart saat ini

**Paket patch disarankan untuk instalasi pada proyek yang sudah berjalan.** Paket lengkap digunakan bila ingin membuat salinan terpisah untuk pengujian. Tidak perlu mengganti desain atau membuat proyek baru.

1. Pastikan ZIP patch sudah diekstrak pada folder sementara di Downloads.
2. Backup seluruh proyek atau minimal folder `src`, `worker`, dan `migrations`.
3. Salin isi folder `src`, `worker`, `migrations`, dan aset `public` **dari ZIP patch saja** ke folder proyek `E:\Project\Flutter\LembaraSmart\lembarasmart` dengan mode **merge/replace file**.
4. **Jangan menyalin file `.env.local`, `.dev.vars`, file kredensial, atau file konfigurasi akun Cloudflare pribadi dari paket lain.** Paket patch tidak menyertakannya.
5. Untuk pengingat terjadwal, tambahkan properti berikut pada tingkat teratas di file `wrangler.jsonc` lokalmu (jika belum ada):

   ```json
   "triggers": { "crons": ["0 1 * * *"] }
   ```

   Properti tersebut berada sejajar dengan `compatibility_date`, `assets`, dan `d1_databases`. Jangan mengganti ID D1/KV milikmu.
6. Jalankan perintah berikut di PowerShell dari folder proyek:

   ```powershell
   npm install
   npx wrangler d1 migrations apply lembarasmart-db --local
   npm run build
   npm run dev
   ```

7. Periksa login, dashboard, katalog, pengajuan 7 hari, serah-terima via QR, stok, dan ikon lonceng. Email pengingat membutuhkan Worker ter-deploy, Cron, serta konfigurasi Resend yang valid; tanpa itu belum akan dikirim.

**Database remote jangan diubah dulu** sebelum hasil lokal berhasil. Paket ini tidak membuat commit GitHub dan tidak menyertakan `.env.local`.
