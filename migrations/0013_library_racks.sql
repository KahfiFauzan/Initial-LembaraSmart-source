-- Physical library shelves and per-copy placement.
-- No existing books, copy labels, or loan histories are modified.
CREATE TABLE IF NOT EXISTS library_racks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 80),
  room TEXT NOT NULL DEFAULT '' CHECK(length(room) <= 80),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes) <= 300),
  created_at INTEGER NOT NULL,
  archived_at INTEGER
);
ALTER TABLE book_copies ADD COLUMN rack_id INTEGER REFERENCES library_racks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_book_copies_rack ON book_copies(rack_id);
CREATE INDEX IF NOT EXISTS idx_book_copies_book_rack ON book_copies(book_id,rack_id);
