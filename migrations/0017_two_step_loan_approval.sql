-- Two-step approval without changing the existing status CHECK or rebuilding
-- tables referenced by notifications. "Approved" is pending + approved_at.
-- Existing active/returned/declined loans and historical IDs stay untouched.
ALTER TABLE loan_requests ADD COLUMN approved_at INTEGER;
ALTER TABLE loan_requests ADD COLUMN approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX idx_loan_approval ON loan_requests(status, approved_at, book_id);

-- Enforce approved before physical checkout, even for direct DB mutations.
-- Keep the old copy/stock safety checks and stock triggers unchanged.
DROP TRIGGER IF EXISTS trg_loan_checkout_validate;
CREATE TRIGGER trg_loan_checkout_validate BEFORE UPDATE OF status ON loan_requests
WHEN NEW.status='active' AND OLD.status='pending'
BEGIN
 SELECT RAISE(ABORT,'loan not approved')
 WHERE NEW.approved_at IS NULL;
 SELECT RAISE(ABORT,'invalid book copy')
 WHERE NEW.copy_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM book_copies c
  WHERE c.id=NEW.copy_id AND c.book_id=NEW.book_id AND c.retired_at IS NULL
 );
 SELECT RAISE(ABORT,'out of stock') WHERE NOT EXISTS (
  SELECT 1 FROM books b
  WHERE b.id=NEW.book_id AND b.stock>0 AND b.archived_at IS NULL
 );
END;
