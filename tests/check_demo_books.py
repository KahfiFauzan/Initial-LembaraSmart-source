"""Regression checks for the local-only LembaraSmart demo book catalog.

The check uses an isolated in-memory SQLite DB, not Cloudflare or user data.
"""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
SEED = ROOT / "scripts" / "seed-local-demo-books.sql"

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")

for migration in sorted(MIGRATIONS.glob("*.sql")):
    db.executescript(migration.read_text(encoding="utf-8"))

# Schema migrations deliberately do not seed catalog content. Only this
# disposable in-memory test explicitly loads the 3 starter fixtures.
assert db.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0
db.executescript((ROOT / "tests" / "fixtures" / "initial-books.sql").read_text(encoding="utf-8"))
assert db.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 3
db.execute("UPDATE books SET stock=2 WHERE isbn='9780735211292'")
db.execute(
    """INSERT INTO users(display_name,email,password_hash,password_salt,role)
       VALUES(?,?,?,?,?)""",
    ("Demo Reader", "seed-reader@example.invalid", "hash", "salt", "user"),
)
reader = db.execute(
    "SELECT id FROM users WHERE email='seed-reader@example.invalid'"
).fetchone()[0]
db.execute(
    "INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at)"
    " VALUES (?,?,?,?)", (reader, 1, 7, 1790000000000),
)

sql = SEED.read_text(encoding="utf-8")
assert "BEGIN TRANSACTION" not in sql, "D1 rejects manual transactions"
assert "COMMIT;" not in sql, "D1 rejects manual transactions"
db.executescript(sql)

# Original 3 + previously added 9 popular samples + 48 additional demo titles.
titles = db.execute("SELECT COUNT(*) FROM books").fetchone()[0]
assert titles == 60, f"Expected 60, got {titles}"
assert db.execute(
    "SELECT stock FROM books WHERE isbn='9780735211292'"
).fetchone()[0] == 2, "Never rewrite live stock after loans"

demo = db.execute(
    """SELECT id,title,isbn,category,stock,page_count,replacement_price_idr
       FROM books WHERE isbn LIKE '9780000001%'"""
).fetchall()
assert len(demo) == 48, f"Expected 48 fictional demo titles, got {len(demo)}"
expected_categories = {
    "Fiksi", "Pengembangan Diri", "Sejarah", "Teknologi",
    "Bisnis", "Pendidikan", "Lainnya",
}
assert {x[3] for x in demo} == expected_categories

def valid_isbn13(isbn):
    if len(isbn) != 13 or not isbn.isdigit():
        return False
    return sum(int(d) * (1 if i % 2 == 0 else 3)
               for i, d in enumerate(isbn)) % 10 == 0

for book_id, title, isbn, category, stock, pages, price in demo:
    assert valid_isbn13(isbn), f"Bad demo ISBN checksum: {isbn}"
    assert 1 <= pages <= 10000, title
    assert stock >= 4, title
    assert price >= 1000, title
    codes = db.execute(
        "SELECT copy_code FROM book_copies WHERE book_id=?", (book_id,)
    ).fetchall()
    assert len(codes) == stock, f"Copy count mismatch: {title}"
    assert all(code[0].startswith("LSB-") for code in codes)

assert db.execute("SELECT page_count FROM books WHERE isbn='9780735211292'").fetchone()[0] == 320
assert db.execute("SELECT COUNT(*) FROM users WHERE id=?", (reader,)).fetchone()[0] == 1
assert db.execute("SELECT COUNT(*) FROM loan_requests WHERE user_id=?", (reader,)).fetchone()[0] == 1

# Running the seed again must not duplicate book titles / copy labels,
# or reset existing loan state and manually managed inventory.
before_copies = db.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0]
db.executescript(sql)
assert db.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 60
assert db.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0] == before_copies
assert db.execute("SELECT stock FROM books WHERE isbn='9780735211292'").fetchone()[0] == 2
assert db.execute("SELECT COUNT(*) FROM loan_requests WHERE user_id=?", (reader,)).fetchone()[0] == 1
assert db.execute("SELECT COUNT(*) FROM users WHERE id=?", (reader,)).fetchone()[0] == 1
print("PASS: 60 titles, 48 new demo ISBNs, copy labels, prices, 7 categories, safe rerun")
