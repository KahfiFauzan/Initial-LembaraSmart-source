-- LembaraSmart inventory incidents and historical copy replacement (additive).
-- ISBN identifies an edition/title; LSB identifies a physical copy and NEVER gets reused.
ALTER TABLE book_copies ADD COLUMN condition_state TEXT NOT NULL DEFAULT 'good'
  CHECK(condition_state IN ('good','lost','damaged'));
ALTER TABLE book_copies ADD COLUMN edition_isbn TEXT
  CHECK(edition_isbn IS NULL OR length(edition_isbn) BETWEEN 10 AND 13);

ALTER TABLE loan_requests ADD COLUMN incident_closed_kind TEXT
  CHECK(incident_closed_kind IS NULL OR incident_closed_kind IN ('lost','damaged'));
ALTER TABLE loan_requests ADD COLUMN incident_closed_at INTEGER;

CREATE TABLE copy_incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  copy_id INTEGER NOT NULL REFERENCES book_copies(id) ON DELETE RESTRICT,
  loan_id INTEGER REFERENCES loan_requests(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('lost','damaged')),
  report_note TEXT NOT NULL CHECK(length(report_note) BETWEEN 8 AND 1000),
  reported_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reported_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','confirmed','rejected','replaced')),
  verified_by INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  verified_at INTEGER,
  decision_note TEXT NOT NULL DEFAULT '' CHECK(length(decision_note) <= 1000),
  replaced_at INTEGER,
  replaced_by INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  replacement_copy_id INTEGER UNIQUE REFERENCES book_copies(id) ON DELETE RESTRICT,
  replacement_isbn TEXT,
  isbn_override_reason TEXT NOT NULL DEFAULT '' CHECK(length(isbn_override_reason) <= 1000),
  CHECK(status!='replaced' OR (replacement_copy_id IS NOT NULL AND replacement_isbn IS NOT NULL)),
  CHECK(replacement_copy_id IS NULL OR status='replaced')
);
CREATE INDEX idx_incident_copy ON copy_incidents(copy_id,reported_at DESC);
CREATE INDEX idx_incident_status ON copy_incidents(status,reported_at DESC);
CREATE UNIQUE INDEX idx_one_open_incident_per_copy ON copy_incidents(copy_id)
  WHERE status IN ('pending','confirmed');

-- A reader may hold at most three simultaneous applications/loans
-- (pending + active). Old returned/rejected/cancelled rows do not count.
CREATE TRIGGER trg_max_three_open_loans_insert
BEFORE INSERT ON loan_requests
WHEN NEW.status IN ('pending','active')
BEGIN
 SELECT RAISE(ABORT,'maximum three open loans')
 WHERE (SELECT COUNT(*) FROM loan_requests
   WHERE user_id=NEW.user_id AND status IN ('pending','active'))>=3;
END;
CREATE TRIGGER trg_max_three_open_loans_update
BEFORE UPDATE OF status,user_id ON loan_requests
WHEN NEW.status IN ('pending','active')
 AND (OLD.status NOT IN ('pending','active') OR NEW.user_id!=OLD.user_id)
BEGIN
 SELECT RAISE(ABORT,'maximum three open loans')
 WHERE (SELECT COUNT(*) FROM loan_requests
   WHERE user_id=NEW.user_id AND status IN ('pending','active') AND id!=OLD.id)>=3;
END;

-- The application checks ownership, but SQL also rejects stale or impossible
-- incident records if the copy was retired or the loan changed concurrently.
CREATE TRIGGER trg_copy_incident_report_validate
BEFORE INSERT ON copy_incidents
BEGIN
 SELECT RAISE(ABORT,'copy already retired')
 WHERE NOT EXISTS(SELECT 1 FROM book_copies c
   WHERE c.id=NEW.copy_id AND c.retired_at IS NULL AND c.condition_state='good');
 SELECT RAISE(ABORT,'loan mismatch')
 WHERE NEW.loan_id IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM loan_requests l
   WHERE l.id=NEW.loan_id AND l.copy_id=NEW.copy_id AND l.status='active'
 );
 SELECT RAISE(ABORT,'copy currently loaned')
 WHERE NEW.loan_id IS NULL AND EXISTS(
   SELECT 1 FROM loan_requests l
   WHERE l.copy_id=NEW.copy_id AND l.status='active'
 );
END;

-- Validate actual physical inventory before approving an incident.
CREATE TRIGGER trg_copy_incident_confirm_validate
BEFORE UPDATE OF status ON copy_incidents
WHEN NEW.status='confirmed'
BEGIN
 SELECT RAISE(ABORT,'invalid incident confirmation')
 WHERE OLD.status!='pending' OR NEW.verified_at IS NULL OR NEW.verified_by IS NULL;
 SELECT RAISE(ABORT,'copy already retired')
 WHERE NOT EXISTS(SELECT 1 FROM book_copies c
                  WHERE c.id=NEW.copy_id AND c.retired_at IS NULL);
 SELECT RAISE(ABORT,'loan mismatch')
 WHERE NEW.loan_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM loan_requests l WHERE l.id=NEW.loan_id
    AND l.copy_id=NEW.copy_id AND l.status='active'
 );
 SELECT RAISE(ABORT,'copy is on loan')
 WHERE EXISTS(
  SELECT 1 FROM loan_requests l WHERE l.copy_id=NEW.copy_id
    AND l.status='active' AND (NEW.loan_id IS NULL OR l.id!=NEW.loan_id)
 );
 SELECT RAISE(ABORT,'stock unavailable')
 WHERE NEW.loan_id IS NULL AND NOT EXISTS(
  SELECT 1 FROM books b
  JOIN book_copies c ON c.book_id=b.id
  WHERE c.id=NEW.copy_id AND b.stock>0
 );
END;

-- One staff confirmation retires the original copy and closes any active loan
-- with an explicit historical incident marker, without returning the lost item
-- to available stock. Existing stock triggers remain authoritative.
CREATE TRIGGER trg_copy_incident_confirm
AFTER UPDATE OF status ON copy_incidents
WHEN OLD.status='pending' AND NEW.status='confirmed'
BEGIN
 UPDATE loan_requests SET status='returned',returned_at=NEW.verified_at,
   incident_closed_kind=NEW.kind,incident_closed_at=NEW.verified_at
 WHERE id=NEW.loan_id AND status='active' AND copy_id=NEW.copy_id;
 UPDATE book_copies SET retired_at=NEW.verified_at,condition_state=NEW.kind
 WHERE id=NEW.copy_id AND retired_at IS NULL;
 UPDATE books SET stock=stock-1,updated_at=CURRENT_TIMESTAMP
 WHERE id=(SELECT book_id FROM book_copies WHERE id=NEW.copy_id)
   AND stock>0;
END;

-- Repair a previously incompatible stock trigger. It used MAX(copy_number)
-- as the number of active copies. That fails after a copy is retired, as the
-- next replacement ID must be NEW even when net stock returns to its old level.
-- Create exactly the deficit of nonretired copies, keeping codes monotonic.
DROP TRIGGER IF EXISTS trg_copies_stock_increased;
CREATE TRIGGER trg_copies_stock_increased AFTER UPDATE OF stock ON books
WHEN NEW.stock > OLD.stock
BEGIN
 INSERT INTO book_copies(book_id,copy_number,copy_code)
 WITH RECURSIVE sequence(n) AS (
   SELECT 1
   UNION ALL SELECT n+1 FROM sequence WHERE n < (
     NEW.stock +
       (SELECT COUNT(*) FROM loan_requests WHERE book_id=NEW.id AND status='active') -
       (SELECT COUNT(*) FROM book_copies WHERE book_id=NEW.id AND retired_at IS NULL)
   )
 )
 SELECT NEW.id,
   COALESCE((SELECT MAX(copy_number) FROM book_copies WHERE book_id=NEW.id),0)+n,
   printf('LSB-%06d-%04d',NEW.id,
     COALESCE((SELECT MAX(copy_number) FROM book_copies WHERE book_id=NEW.id),0)+n)
 FROM sequence WHERE n <= (
   NEW.stock +
     (SELECT COUNT(*) FROM loan_requests WHERE book_id=NEW.id AND status='active') -
     (SELECT COUNT(*) FROM book_copies WHERE book_id=NEW.id AND retired_at IS NULL)
 );
END;

-- Pending damage/loss reports make a copy unavailable for checkout until
-- accepted or rejected. The prior ACC requirement is preserved.
DROP TRIGGER IF EXISTS trg_loan_checkout_validate;
CREATE TRIGGER trg_loan_checkout_validate BEFORE UPDATE OF status ON loan_requests
WHEN NEW.status='active' AND OLD.status='pending'
BEGIN
 SELECT RAISE(ABORT,'loan not approved') WHERE NEW.approved_at IS NULL;
 SELECT RAISE(ABORT,'invalid book copy')
 WHERE NEW.copy_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM book_copies c WHERE c.id=NEW.copy_id
    AND c.book_id=NEW.book_id AND c.retired_at IS NULL
    AND c.condition_state='good'
    AND NOT EXISTS(SELECT 1 FROM copy_incidents i
      WHERE i.copy_id=c.id AND i.status IN ('pending','confirmed'))
 );
 SELECT RAISE(ABORT,'out of stock') WHERE NOT EXISTS(
  SELECT 1 FROM books b WHERE b.id=NEW.book_id
    AND b.stock>0 AND b.archived_at IS NULL
 );
END;
