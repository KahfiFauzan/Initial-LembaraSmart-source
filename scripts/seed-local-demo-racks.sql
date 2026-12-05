-- DEMO RAK LOKAL SAJA. JANGAN dijalankan pada database produksi/--remote.
-- Prasyarat: migrasi 0001-0024 sudah diterapkan, buku contoh, dan akun dummy lokal.
-- Aman diulang: tidak menghapus rak, favorit, eksemplar, maupun pinjaman lama.
-- Rak fisik = lokasi salinan buku; rak digital = favorites yang terikat akun.

INSERT OR IGNORE INTO library_racks(code,name,room,notes,created_at) VALUES
 ('A-01','Fiksi dan Novel','Ruang Baca 1','Demo: rak fiksi di sebelah meja layanan',CAST(strftime('%s','now') AS INTEGER)*1000),
 ('A-02','Pengembangan Diri','Ruang Baca 1','Demo: kebiasaan, produktivitas, pengembangan diri',CAST(strftime('%s','now') AS INTEGER)*1000),
 ('B-01','Sejarah dan Referensi','Ruang Referensi','Demo: sejarah, pengetahuan umum, dan sains',CAST(strftime('%s','now') AS INTEGER)*1000),
 ('B-02','Teknologi','Ruang Referensi','Demo: pemrograman dan sistem informasi',CAST(strftime('%s','now') AS INTEGER)*1000),
 ('C-01','Bisnis dan Keuangan','Ruang Baca 2','Demo: ekonomi, manajemen, dan bisnis',CAST(strftime('%s','now') AS INTEGER)*1000),
 ('C-02','Pendidikan','Ruang Baca 2','Demo: pendidikan dan materi belajar',CAST(strftime('%s','now') AS INTEGER)*1000);

-- Isi tiga eksemplar pertama untuk setiap judul contoh, TANPA memindahkan
-- buku yang sudah punya rak, sedang dipinjam, atau telah ditarik.
WITH lokasi(isbn,kode_rak) AS (
 VALUES
 ('9780525559474','A-01'), -- The Midnight Library
 ('9786024246945','A-01'), -- Laut Bercerita (jika buku demo sudah di-seed)
 ('9780735211292','A-02'), -- Atomic Habits
 ('9780062316097','B-01'), -- Sapiens
 ('9780132350884','B-02'), -- Clean Code (jika tersedia)
 ('9780857197689','C-01'), -- The Psychology of Money (opsional)
 ('9789793062792','C-02')  -- Laskar Pelangi (opsional)
)
UPDATE book_copies SET rack_id=(
 SELECT r.id FROM books b JOIN lokasi l ON l.isbn=b.isbn
 JOIN library_racks r ON r.code=l.kode_rak AND r.archived_at IS NULL
 WHERE b.id=book_copies.book_id
)
WHERE rack_id IS NULL AND retired_at IS NULL
 AND copy_number BETWEEN 1 AND 3
 AND NOT EXISTS(
   SELECT 1 FROM loan_requests req WHERE req.copy_id=book_copies.id AND req.status='active'
 )
 AND EXISTS(
   SELECT 1 FROM books b JOIN lokasi l ON l.isbn=b.isbn
   JOIN library_racks r ON r.code=l.kode_rak AND r.archived_at IS NULL
   WHERE b.id=book_copies.book_id AND b.archived_at IS NULL
 );

-- Rak Digital personal hanya menyimpan favorit. Tidak menyimpan file PDF.
-- Isi contoh untuk tiga akun dummy; abaikan otomatis jika akun/buku belum ada.
WITH favorit_demo(email,isbn) AS (
 VALUES
 ('owner@example.com','9780735211292'),
 ('owner@example.com','9780062316097'),
 ('admin@example.com','9780525559474'),
 ('admin@example.com','9780735211292'),
 ('rexxazstore@example.com','9780735211292'),
 ('rexxazstore@example.com','9780525559474'),
 ('rexxazstore@example.com','9780062316097'),
 ('rexxazstore@example.com','9786024246945')
)
INSERT OR IGNORE INTO favorites(user_id,book_id)
SELECT u.id,b.id FROM favorit_demo f
JOIN users u ON u.email=f.email
JOIN books b ON b.isbn=f.isbn
WHERE b.archived_at IS NULL;
