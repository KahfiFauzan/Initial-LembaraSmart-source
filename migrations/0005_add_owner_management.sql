
-- Satu akun Owner utama untuk LembaraSmart.
-- Tidak mengubah atau menghapus data users yang lama.

CREATE TABLE IF NOT EXISTS owner_accounts (
    slot INTEGER PRIMARY KEY CHECK (slot = 1),
    user_id INTEGER NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
