"""Run local seed cleanup against an isolated in-memory SQLite database.
Never connects to Cloudflare or a user's actual D1.
"""
from pathlib import Path
import sqlite3
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
DB=sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys=ON")
for m in sorted((ROOT/"migrations").glob("*.sql")):
    DB.executescript(m.read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]==0
DB.executescript((ROOT/"tests/fixtures/initial-books.sql").read_text(encoding="utf-8"))
DB.executescript((ROOT/"scripts/seed-local-demo-books.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]==60

DB.execute("INSERT INTO users(display_name,email,password_hash,password_salt,role) "
           "VALUES('Real Member','real-member@example.invalid','hash','salt','user')")
member=DB.execute("SELECT id FROM users WHERE email='real-member@example.invalid'").fetchone()[0]
atomic=DB.execute("SELECT id FROM books WHERE isbn='9780735211292'").fetchone()[0]
midnight=DB.execute("SELECT id FROM books WHERE isbn='9780525559474'").fetchone()[0]
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) "
           "VALUES(?,?,?,?)",(member,atomic,3,1790000000000))
loan_id=DB.execute("SELECT last_insert_rowid()").fetchone()[0]
DB.execute("INSERT INTO favorites(user_id,book_id) VALUES(?,?)",(member,midnight))
# The in-app dummy-rack seed must not cause removal of any placed physical copy.
DB.executescript((ROOT/"scripts/seed-local-demo-racks.sql").read_text(encoding="utf-8"))
DB.execute("INSERT INTO books(title,author,isbn,category,stock) "
           "VALUES('Real Book','Real Author','9780140449136','Sejarah',2)")
real_book=DB.execute("SELECT id FROM books WHERE title='Real Book'").fetchone()[0]
before=DB.execute("SELECT COUNT(*) FROM library_racks").fetchone()[0]
assert before==6
assert DB.execute("SELECT COUNT(*) FROM book_copies WHERE rack_id IS NOT NULL").fetchone()[0]>0

with tempfile.TemporaryDirectory() as folder:
    path=Path(folder)/"safe-seed-clean.sql"
    subprocess.run(["node",str(ROOT/"scripts/build-local-seed-cleanup.cjs"),
                    "--mode","clean","--output",str(path)],
                   cwd=ROOT,check=True,capture_output=True,text=True)
    cleanup=path.read_text(encoding="utf-8")
    assert "DELETE FROM users WHERE" not in cleanup
    assert "DELETE FROM loan_requests WHERE" not in cleanup
    DB.executescript(cleanup)
    count=DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]
    assert 3<=count<60,count
    assert DB.execute("SELECT id FROM books WHERE id=?",(atomic,)).fetchone()==(atomic,)
    assert DB.execute("SELECT id FROM books WHERE id=?",(midnight,)).fetchone()==(midnight,)
    assert DB.execute("SELECT id FROM books WHERE id=?",(real_book,)).fetchone()==(real_book,)
    assert DB.execute("SELECT id FROM loan_requests WHERE id=?",(loan_id,)).fetchone()==(loan_id,)
    assert DB.execute("SELECT user_id FROM favorites WHERE book_id=?",(midnight,)).fetchone()==(member,)
    assert DB.execute("SELECT COUNT(*) FROM users").fetchone()[0]==1
    assert DB.execute("SELECT COUNT(*) FROM library_racks").fetchone()[0]<before
    assert DB.execute("SELECT COUNT(*) FROM book_copies WHERE rack_id IS NOT NULL").fetchone()[0]>0
    # Safe reruns cannot remove a book that became used.
    DB.executescript(cleanup)
    assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]==count

print("PASS: real borrowed/favorited/placed books, loan history and users preserved while unused seed is deleted.")
