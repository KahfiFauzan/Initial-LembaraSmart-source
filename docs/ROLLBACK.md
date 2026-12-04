# Rollback LembaraSmart (GitHub / VS Code)

## 1. Lihat hasil pemeriksaan

Buka **Actions → LembaraSmart Quality & Security** dan pilih run sesuai commit. Job merah = pemeriksaan gagal; klik step terkait untuk membaca log. Commit dan log tersedia di tab Actions / Commits. Hasil `npm audit` bersifat peringatan dan wajib ditinjau manual meski job hijau.

## 2. Cara aman membatalkan perubahan kode yang sudah di-push

Di PowerShell dalam folder repository yang benar:

```powershell
git status
git pull --ff-only origin main
git log --oneline -12
git revert <COMMIT_SHA_YANG_BERMASALAH>
git push origin main
```

`git revert` membuat commit baru pembatalan dan menjaga riwayat publik. Jika terjadi konflik, jangan lanjutkan dengan `reset --hard` atau `push --force`; lihat `git status` dan selesaikan konflik atau `git revert --abort`.

Untuk membatalkan rentang fitur, tinjau terlebih dahulu `git log --oneline` dan lakukan revert per commit dalam urutan terbaru ke terlama. Jangan merevert file migrasi begitu saja ketika migrasinya telah dijalankan pada database.

## 3. Penanda sebelum pengembangan rak

Branch snapshot: `backup/2026-12-04-pre-racks-security`.

Commit snapshot: `3115d92a0b0445cb82c1138f1bcec13ef3575236`.

Untuk **membandingkan** (tanpa mengubah file):

```powershell
git fetch origin
git diff origin/backup/2026-12-04-pre-racks-security..origin/main --stat
```

Untuk membuat branch pemulihan terpisah dari snapshot:

```powershell
git switch -c recovery/pre-racks origin/backup/2026-12-04-pre-racks-security
```

Branch recovery tidak otomatis mengubah `main` atau database.

## 4. DATABASE: rollback Git berbeda dengan rollback skema/data

Migrasi Cloudflare D1 tidak otomatis rollback bersama Git. Sebelum menjalankan migrasi ke remote, buat backup database yang teruji; simpan di tempat privat, bukan GitHub. Untuk pengujian gunakan `--local`, bukan `--remote`.

Migrasi `0013_library_racks.sql` menambah tabel `library_racks` dan kolom `book_copies.rack_id`. **Jangan menghapusnya secara manual dalam database produksi** tanpa rencana migrasi balik, backup, dan audit referensi.

## 5. Aturan kerja berikutnya

1. Buat branch fitur `feature/nama-fitur`.
2. Uji `npm ci`, `npm run build`, `npm run lint`, dan `python tests/check_migrations.py`.
3. Buat Pull Request ke `main`, lihat CI.
4. Merge setelah hijau dan review.
5. Deploy hanya setelah backup D1 dan ada titik pemulihan yang jelas.
