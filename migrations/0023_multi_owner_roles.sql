-- Preserve demo Owner (slot 1) and optional personal Owner (slot 2).
-- Additional Owners use slots 3..10; never overwrite an existing Owner.
CREATE TABLE owner_accounts_multi (
  slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 10),
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO owner_accounts_multi(slot,user_id,created_at)
SELECT slot,user_id,created_at FROM owner_accounts;
DROP TABLE owner_accounts;
ALTER TABLE owner_accounts_multi RENAME TO owner_accounts;

-- Audit privileged role grants. No password, session token, or OTP stored.
CREATE TABLE IF NOT EXISTS owner_role_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER NOT NULL REFERENCES users(id),
  target_id INTEGER NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('promote')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_owner_role_audit_target ON owner_role_audit(target_id,created_at);
