-- LembaraSmart circulation extension: 1-7 day loans and member notifications.
-- Preserve existing loan history while replacing the previous 1-2 day CHECK.
-- Drop the books trigger that references the old table before the rebuild.
DROP TRIGGER IF EXISTS trg_copies_stock_increased;
CREATE TABLE loan_requests_new (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
 copy_id INTEGER REFERENCES book_copies(id) ON DELETE RESTRICT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','returned','rejected','cancelled')),
 duration_days INTEGER NOT NULL DEFAULT 2 CHECK(duration_days BETWEEN 1 AND 7),
 requested_at INTEGER NOT NULL,
 issued_at INTEGER,
 due_at INTEGER,
 returned_at INTEGER,
 fine_idr INTEGER NOT NULL DEFAULT 0 CHECK(fine_idr>=0)
);
INSERT INTO loan_requests_new(id,user_id,book_id,copy_id,status,duration_days,requested_at,issued_at,due_at,returned_at,fine_idr)
 SELECT id,user_id,book_id,copy_id,status,duration_days,requested_at,issued_at,due_at,returned_at,fine_idr
 FROM loan_requests;
DROP TABLE loan_requests;
ALTER TABLE loan_requests_new RENAME TO loan_requests;
CREATE INDEX idx_loans_user ON loan_requests(user_id,status);
CREATE INDEX idx_loans_book ON loan_requests(book_id,status);
CREATE UNIQUE INDEX idx_no_repeat_loan ON loan_requests(user_id,book_id) WHERE status IN ('pending','active');
CREATE UNIQUE INDEX idx_one_active_loan_per_copy ON loan_requests(copy_id) WHERE status='active';

-- Reinstall the original stock/label trigger with identical behavior.
CREATE TRIGGER trg_copies_stock_increased AFTER UPDATE OF stock ON books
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

CREATE TRIGGER trg_loan_checkout_validate BEFORE UPDATE OF status ON loan_requests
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
CREATE TRIGGER trg_loan_checkout AFTER UPDATE OF status ON loan_requests
WHEN NEW.status='active' AND OLD.status='pending'
BEGIN
 UPDATE books SET stock=stock-1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.book_id AND stock>0;
END;
CREATE TRIGGER trg_loan_return AFTER UPDATE OF status ON loan_requests
WHEN NEW.status='returned' AND OLD.status='active'
BEGIN
 UPDATE books SET stock=stock+1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.book_id;
END;

-- Stored in-app messages are visible only to their member.
CREATE TABLE IF NOT EXISTS user_notifications (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 loan_id INTEGER REFERENCES loan_requests(id) ON DELETE CASCADE,
 kind TEXT NOT NULL,
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 read_at INTEGER,
 UNIQUE(loan_id,kind)
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON user_notifications(user_id,created_at DESC);

-- A unique loan row prevents duplicate reminder creation; unsuccessful emails can retry.
CREATE TABLE IF NOT EXISTS loan_reminders (
 loan_id INTEGER PRIMARY KEY REFERENCES loan_requests(id) ON DELETE CASCADE,
 reminder_days INTEGER NOT NULL CHECK(reminder_days BETWEEN 1 AND 3),
 created_at INTEGER NOT NULL,
 email_sent_at INTEGER,
 email_attempted_at INTEGER,
 email_attempts INTEGER NOT NULL DEFAULT 0
);
