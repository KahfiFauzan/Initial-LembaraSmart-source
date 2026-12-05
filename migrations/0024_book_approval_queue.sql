-- Admin catalog proposals: master-data changes never apply before Owner review.
-- Damage reports in this queue do not bill an account before approval.
CREATE TABLE IF NOT EXISTS book_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('add','edit','damage')),
  book_id INTEGER REFERENCES books(id) ON DELETE RESTRICT,
  loan_id INTEGER REFERENCES loan_requests(id) ON DELETE RESTRICT,
  proposed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json) AND length(payload_json) <= 12000),
  snapshot_json TEXT CHECK(snapshot_json IS NULL OR json_valid(snapshot_json)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  review_note TEXT NOT NULL DEFAULT '' CHECK(length(review_note) <= 400),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK (
    (kind='add' AND book_id IS NULL AND loan_id IS NULL AND snapshot_json IS NULL) OR
    (kind='edit' AND book_id IS NOT NULL AND loan_id IS NULL AND snapshot_json IS NOT NULL) OR
    (kind='damage' AND loan_id IS NOT NULL AND book_id IS NULL AND snapshot_json IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_book_changes_status
ON book_change_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_changes_author
ON book_change_requests(proposed_by,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_damage_proposals
ON book_change_requests(loan_id) WHERE kind='damage' AND status='pending';
