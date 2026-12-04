-- Invitation via email: Owner invites a new/existing verified member to become Admin.
-- Existing users, loans, and books are preserved.
CREATE TABLE IF NOT EXISTS admin_invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invited_email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
  expires_at INTEGER NOT NULL,
  last_sent_at INTEGER NOT NULL,
  accepted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  accepted_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admin_invitations_status ON admin_invitations(status,expires_at);
