-- Identitas Firebase Google dihubungkan ke akun D1; role Owner/Admin tetap dari tabel lama.
CREATE TABLE IF NOT EXISTS firebase_identities (
  firebase_uid TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider = 'google.com'),
  linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_firebase_identity_user ON firebase_identities(user_id);
