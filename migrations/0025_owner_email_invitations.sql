-- Owner grants are deliberately accepted via an expiring email invitation.
-- The email token is never stored in plaintext. Preserves users and owner history.
CREATE TABLE IF NOT EXISTS owner_invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invited_email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','revoked')),
  expires_at INTEGER NOT NULL,
  last_sent_at INTEGER NOT NULL,
  accepted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  accepted_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_owner_invitations_status
  ON owner_invitations(status,expires_at);
