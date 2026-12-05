-- TEST-ONLY fixture: three classic book examples; not executed by production or normal migrations.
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
