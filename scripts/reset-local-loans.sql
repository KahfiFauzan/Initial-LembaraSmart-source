-- LOCAL DEVELOPMENT ONLY: restore a clean loan test slate.
-- Run via scripts/reset-local-loans.mjs, never against --remote.
-- A preflight blocks execution if any inventory incident references an old loan.
-- Old borrower identities, physical copies, LSB codes, shelf positions, catalog,
-- standalone notifications and incident logs are not removed.
DELETE FROM loan_reminders;
DELETE FROM user_notifications WHERE loan_id IS NOT NULL;
DELETE FROM loan_requests;
DELETE FROM sqlite_sequence WHERE name='loan_requests';

-- Returning/deleting an active loan does not invoke the normal return trigger.
-- Derive available stock from the ORIGINAL nonretired physical copy records.
-- The 0018 stock trigger will not allocate any copies here (deficit is zero).
UPDATE books SET stock=(
  SELECT COUNT(*) FROM book_copies c
  WHERE c.book_id=books.id AND c.retired_at IS NULL
),updated_at=CURRENT_TIMESTAMP;
