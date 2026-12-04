# CHANGELOG — LembaraSmart

Riwayat fitur mengikuti commit GitHub. Jangan menganggap commit baru sudah aman dipakai sebelum pemeriksaan CI sukses.

## 2026-12-04 — Rak fisik, sirkulasi, dan keamanan login (belum diverifikasi produksi)

**Backup sebelum perubahan:** branch `backup/2026-12-04-pre-racks-security`, commit `3115d92a0b0445cb82c1138f1bcec13ef3575236`.

- Menambahkan migrasi `0013_library_racks.sql` untuk lokasi rak fisik.
- Menambahkan API staf untuk mengelola rak dan lokasi setiap eksemplar.
- Menambahkan halaman Rak Fisik dan menu owner/admin.
- Memisahkan scan QR untuk peminjaman dan pengembalian.
- Menyesuaikan warna halaman sirkulasi dengan dark mode.
- Menambahkan pembatasan percobaan login gagal dan header keamanan API.
- Menambahkan pemeriksaan otomatis GitHub Actions dan dokumentasi rollback.

**Status:** code changes committed; hasil build, migrasi, dan uji API perlu dilihat pada tab Actions. Belum menyatakan lolos audit pentest atau siap produksi.

**Database:** migrasi mengubah skema dan tidak otomatis dibatalkan oleh rollback commit.

## Penanda perubahan berikutnya

Gunakan format commit seperti:
- `feat(racks): ...`
- `fix(circulation): ...`
- `security(auth): ...`
- `docs: ...`

Setiap perubahan besar wajib memiliki catatan: tanggal, perubahan, risiko, status pengujian, dan commit aman untuk rollback.
