-- Fixed cash compensation for newly reported lost books.
-- No existing historical loan/loss case is retroactively billed.
-- An original physical replacement waives compensation; a verified cash
-- payment can settle the loss without inventing replacement inventory.
CREATE TABLE IF NOT EXISTS book_loss_compensations (
  loan_id INTEGER PRIMARY KEY REFERENCES loan_requests(id) ON DELETE RESTRICT,
  amount_idr INTEGER NOT NULL DEFAULT 150000 CHECK (amount_idr=150000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','waived')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_book_loss_compensations_status
  ON book_loss_compensations(status,created_at DESC);
