-- Keep the local demo Owner (slot 1) and allow one separate personal Owner (slot 2).
-- The user and the demo Owner are never deleted or overwritten.
CREATE TABLE owner_accounts_v2 (
  slot INTEGER PRIMARY KEY CHECK (slot IN (1, 2)),
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO owner_accounts_v2 (slot, user_id, created_at)
SELECT slot, user_id, created_at FROM owner_accounts;
DROP TABLE owner_accounts;
ALTER TABLE owner_accounts_v2 RENAME TO owner_accounts;
