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

-- Cannot mark a lost book cash-settled without verified merchant claims.
CREATE TRIGGER IF NOT EXISTS trg_loss_compensation_verified
BEFORE UPDATE OF status ON book_loss_compensations
WHEN NEW.status='paid' AND OLD.status!='paid'
BEGIN
  SELECT RAISE(ABORT,'loss compensation not verified') WHERE
    (SELECT COALESCE(SUM(claimed_idr),0) FROM fine_payment_claims
     WHERE loan_id=NEW.loan_id AND status='verified') < NEW.amount_idr;
END;
