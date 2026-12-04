
CREATE TABLE IF NOT EXISTS password_reset_codes (
  user_id INTEGER PRIMARY KEY
    REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_limits (
  key_hash TEXT PRIMARY KEY,
  window_started INTEGER NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0
);
