
-- Membuat tabel buku LembaraSmart
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Memasukkan tiga buku pertama
INSERT INTO books (
  title,
  author,
  isbn,
  category,
  stock
)
VALUES
(
  'Atomic Habits',
  'James Clear',
  '9780735211292',
  'Pengembangan Diri',
  5
),
(
  'The Midnight Library',
  'Matt Haig',
  '9780525559474',
  'Fiksi',
  3
),
(
  'Sapiens',
  'Yuval Noah Harari',
  '9780062316097',
  'Sejarah',
  4
);
