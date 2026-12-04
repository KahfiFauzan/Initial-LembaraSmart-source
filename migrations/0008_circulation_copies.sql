-- Tracking buku fisik: setiap kopi punya QR unik. Tidak menyentuh user/role lama.
CREATE TABLE IF NOT EXISTS book_copies (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
 copy_number INTEGER NOT NULL CHECK(copy_number > 0),
 copy_code TEXT NOT NULL UNIQUE,
 retired_at INTEGER,
 created_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER) * 1000),
 UNIQUE(book_id,copy_number)
);
CREATE INDEX IF NOT EXISTS idx_copies_book ON book_copies(book_id);

CREATE TABLE IF NOT EXISTS loan_requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
 copy_id INTEGER REFERENCES book_copies(id) ON DELETE RESTRICT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','returned','rejected','cancelled')),
 duration_days INTEGER NOT NULL DEFAULT 2 CHECK(duration_days IN (1,2)),
 requested_at INTEGER NOT NULL,
 issued_at INTEGER,
 due_at INTEGER,
 returned_at INTEGER,
 fine_idr INTEGER NOT NULL DEFAULT 0 CHECK(fine_idr>=0)
);
CREATE INDEX IF NOT EXISTS idx_loans_user ON loan_requests(user_id,status);
CREATE INDEX IF NOT EXISTS idx_loans_book ON loan_requests(book_id,status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_no_repeat_loan ON loan_requests(user_id,book_id) WHERE status IN ('pending','active');
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_loan_per_copy ON loan_requests(copy_id) WHERE status='active';

-- Buat QR eksemplar untuk semua stok yang sudah tersedia.
INSERT OR IGNORE INTO book_copies(book_id,copy_number,copy_code)
WITH RECURSIVE numbered(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM numbered WHERE n<10000)
SELECT b.id,numbered.n,printf('LSB-%06d-%04d',b.id,numbered.n)
FROM books b CROSS JOIN numbered WHERE numbered.n<=b.stock;

-- Buku baru otomatis mempunyai label sesuai jumlah kopi.
CREATE TRIGGER IF NOT EXISTS trg_copies_book_created AFTER INSERT ON books
BEGIN
 INSERT INTO book_copies(book_id,copy_number,copy_code)
 WITH RECURSIVE numbered(n) AS (
  SELECT 1 WHERE NEW.stock>0 UNION ALL SELECT n+1 FROM numbered WHERE n<NEW.stock
 )
 SELECT NEW.id,n,printf('LSB-%06d-%04d',NEW.id,n) FROM numbered;
END;

-- Saat stok ditambah oleh admin, buat label baru.
-- Perubahan stok karena checkout/return TIDAK membuat label ekstra:
-- jumlah stok tersedia + pinjaman aktif tetap sama.
CREATE TRIGGER IF NOT EXISTS trg_copies_stock_increased AFTER UPDATE OF stock ON books
BEGIN
 INSERT INTO book_copies(book_id,copy_number,copy_code)
 WITH RECURSIVE numbered(n) AS (
  SELECT COALESCE((SELECT MAX(copy_number) FROM book_copies WHERE book_id=NEW.id),0)+1
  UNION ALL SELECT n+1 FROM numbered
   WHERE n < NEW.stock + (SELECT COUNT(*) FROM loan_requests WHERE book_id=NEW.id AND status='active')
 )
 SELECT NEW.id,n,printf('LSB-%06d-%04d',NEW.id,n)
 FROM numbered
 WHERE n<=NEW.stock + (SELECT COUNT(*) FROM loan_requests WHERE book_id=NEW.id AND status='active');
END;

-- Penyerahan buku adalah satu transaksi SQL. Tidak ada stok negatif.
CREATE TRIGGER IF NOT EXISTS trg_loan_checkout_validate BEFORE UPDATE OF status ON loan_requests
WHEN NEW.status='active' AND OLD.status='pending'
BEGIN
 SELECT RAISE(ABORT,'invalid book copy')
 WHERE NEW.copy_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM book_copies c WHERE c.id=NEW.copy_id AND c.book_id=NEW.book_id AND c.retired_at IS NULL
 );
 SELECT RAISE(ABORT,'out of stock') WHERE NOT EXISTS (
  SELECT 1 FROM books b WHERE b.id=NEW.book_id AND b.stock>0 AND b.archived_at IS NULL
 );
END;
CREATE TRIGGER IF NOT EXISTS trg_loan_checkout AFTER UPDATE OF status ON loan_requests
WHEN NEW.status='active' AND OLD.status='pending'
BEGIN
 UPDATE books SET stock=stock-1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.book_id AND stock>0;
END;

-- Pengembalian buku fisik, kembalikan satu stok atomik.
CREATE TRIGGER IF NOT EXISTS trg_loan_return AFTER UPDATE OF status ON loan_requests
WHEN NEW.status='returned' AND OLD.status='active'
BEGIN
 UPDATE books SET stock=stock+1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.book_id;
END;
