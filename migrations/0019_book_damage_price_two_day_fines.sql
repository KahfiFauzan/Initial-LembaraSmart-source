-- Price of replacing a damaged original physical book is chosen by staff.
-- Existing books intentionally remain NULL (unknown) until staff sets real prices.
ALTER TABLE books ADD COLUMN replacement_price_idr INTEGER
 CHECK(replacement_price_idr IS NULL OR (replacement_price_idr >= 1000 AND replacement_price_idr <= 100000000));

-- Damaged book: charged at configured replacement price, independently of
-- the late fee. Old physical copy is not available to the next member.
CREATE TABLE IF NOT EXISTS book_damage_cases (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 loan_id INTEGER NOT NULL UNIQUE REFERENCES loan_requests(id) ON DELETE RESTRICT,
 book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
 old_copy_id INTEGER NOT NULL REFERENCES book_copies(id) ON DELETE RESTRICT,
 old_copy_code TEXT NOT NULL,
 amount_idr INTEGER NOT NULL CHECK(amount_idr BETWEEN 1000 AND 100000000),
 notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=500),
 reported_at INTEGER NOT NULL,
 reported_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 status TEXT NOT NULL DEFAULT 'reported' CHECK(status IN ('reported','settled')),
 settled_at INTEGER,
 settled_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_damage_ledger_status ON book_damage_cases(status,reported_at DESC);

-- When a damaged copy has been retired it must not re-enter available stock
-- simply because the monetary case was settled. Loss replacement explicitly
-- adds stock only after the original replacement is received.
DROP TRIGGER IF EXISTS trg_loan_return;
CREATE TRIGGER trg_loan_return AFTER UPDATE OF status ON loan_requests
WHEN NEW.status='returned' AND OLD.status='active'
  AND EXISTS(SELECT 1 FROM book_copies c WHERE c.id=NEW.copy_id AND c.retired_at IS NULL)
BEGIN
 UPDATE books SET stock=stock+1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.book_id;
END;

-- Hard ceiling: even simultaneous API requests cannot exceed three open
-- loans (pending and active combined) for the same member.
CREATE TRIGGER IF NOT EXISTS trg_max_3_open_loans BEFORE INSERT ON loan_requests
WHEN NEW.status IN ('pending','active')
 AND (SELECT COUNT(*) FROM loan_requests
      WHERE user_id=NEW.user_id AND status IN ('pending','active')) >= 3
BEGIN
 SELECT RAISE(ABORT,'maximum three open loans');
END;
CREATE TRIGGER IF NOT EXISTS trg_max_3_reopened_loans BEFORE UPDATE OF status ON loan_requests
WHEN NEW.status IN ('pending','active') AND OLD.status NOT IN ('pending','active')
 AND (SELECT COUNT(*) FROM loan_requests
      WHERE user_id=NEW.user_id AND status IN ('pending','active')) >= 3
BEGIN
 SELECT RAISE(ABORT,'maximum three open loans');
END;
