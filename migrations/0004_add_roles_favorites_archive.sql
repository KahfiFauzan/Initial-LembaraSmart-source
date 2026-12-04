
-- Kolom untuk menyimpan tanggal arsip.
-- NULL artinya buku masih aktif.
ALTER TABLE books ADD COLUMN archived_at TEXT;

CREATE INDEX IF NOT EXISTS idx_books_archived_at
ON books(archived_at);

-- Akun pengguna dan admin
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user'
    CHECK(role IN ('user', 'admin')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sesi login
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL
    REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user
ON sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry
ON sessions(expires_at);

-- Buku favorit setiap pengguna
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL
    REFERENCES users(id) ON DELETE CASCADE,
  book_id INTEGER NOT NULL
    REFERENCES books(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_book
ON favorites(book_id);
