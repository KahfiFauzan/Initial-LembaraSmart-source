-- Reliable, single-record email confirmation per physical checkout.
-- No existing loans, accounts, reminder markers or notifications are modified.
CREATE TABLE IF NOT EXISTS loan_checkout_emails (
  loan_id INTEGER PRIMARY KEY REFERENCES loan_requests(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  email_sent_at INTEGER,
  email_attempted_at INTEGER,
  email_attempts INTEGER NOT NULL DEFAULT 0 CHECK (email_attempts >= 0)
);
CREATE INDEX IF NOT EXISTS idx_loan_checkout_emails_pending
  ON loan_checkout_emails(email_sent_at, email_attempted_at);
