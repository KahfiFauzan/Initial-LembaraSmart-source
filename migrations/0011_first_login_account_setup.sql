-- Akun demo/staff hasil seed wajib mengganti email dan password dahulu.
ALTER TABLE users ADD COLUMN must_complete_setup INTEGER NOT NULL DEFAULT 0 CHECK(must_complete_setup IN (0,1));
CREATE TABLE IF NOT EXISTS pending_account_emails (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_email TEXT NOT NULL UNIQUE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_account_email_expiry ON pending_account_emails(expires_at);
