"""Offline test for local-only demo rack seed. No Cloudflare network or real D1."""
from pathlib import Path
import sqlite3

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"scripts/seed-local-demo-racks.sql").read_text(encoding="utf-8")
PS=(ROOT/"scripts/seed-local-demo-racks.ps1").read_text(encoding="utf-8")
assert "--local" in PS
assert "ConfirmSeed" in PS and "d1 export" in PS
assert "d1 execute" in PS
assert "DELETE FROM" not in SQL.upper()
assert "DROP TABLE" not in SQL.upper()

db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript("""
CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT UNIQUE);
CREATE TABLE books(id INTEGER PRIMARY KEY,isbn TEXT UNIQUE,archived_at TEXT);
CREATE TABLE library_racks(id INTEGER PRIMARY KEY,code TEXT UNIQUE COLLATE NOCASE,
 name TEXT,room TEXT,notes TEXT,created_at INTEGER,archived_at INTEGER);
CREATE TABLE book_copies(id INTEGER PRIMARY KEY,book_id INTEGER REFERENCES books(id),
 copy_number INTEGER,copy_code TEXT,rack_id INTEGER REFERENCES library_racks(id),
 retired_at INTEGER);
CREATE TABLE loan_requests(id INTEGER PRIMARY KEY,copy_id INTEGER,status TEXT);
CREATE TABLE favorites(user_id INTEGER REFERENCES users(id),book_id INTEGER REFERENCES books(id),
 PRIMARY KEY(user_id,book_id));
""")
emails=("owner@example.com","admin@example.com","rexxazstore@example.com","outsider@example.net")
for i,email in enumerate(emails,1):
    db.execute("INSERT INTO users VALUES (?,?)",(i,email))
isbns=("9780735211292","9780525559474","9780062316097","9786024246945",
 "9780132350884","9780857197689","9789793062792")
for i,isbn in enumerate(isbns,1):
    db.execute("INSERT INTO books(id,isbn) VALUES(?,?)",(i,isbn))
    for n in range(1,5):
        db.execute("INSERT INTO book_copies(book_id,copy_number,copy_code) VALUES(?,?,?)",
         (i,n,f"LSB-{i:06d}-{n:04d}"))
db.execute("INSERT INTO library_racks(id,code,name,room,notes,created_at) VALUES(50,'Z-99','Existing','Room','Preserve',0)")
db.execute("UPDATE book_copies SET rack_id=50 WHERE book_id=1 AND copy_number=1")
db.execute("INSERT INTO loan_requests(copy_id,status) SELECT id,'active' FROM book_copies WHERE book_id=2 AND copy_number=2")
db.execute("INSERT INTO favorites(user_id,book_id) VALUES(4,1)")
before_copy=db.execute("SELECT id,rack_id FROM book_copies WHERE book_id=1 AND copy_number=1").fetchone()
active_copy=db.execute("SELECT id,rack_id FROM book_copies WHERE book_id=2 AND copy_number=2").fetchone()

db.executescript(SQL)
assert db.execute("SELECT COUNT(*) FROM library_racks WHERE code IN ('A-01','A-02','B-01','B-02','C-01','C-02')").fetchone()[0]==6
assert db.execute("SELECT COUNT(*) FROM library_racks").fetchone()[0]==7
assert db.execute("SELECT rack_id FROM book_copies WHERE id=?",(before_copy[0],)).fetchone()[0]==before_copy[1]
assert db.execute("SELECT rack_id FROM book_copies WHERE id=?",(active_copy[0],)).fetchone()[0]==active_copy[1]
assert db.execute("SELECT r.code FROM book_copies c JOIN library_racks r ON r.id=c.rack_id WHERE c.book_id=1 AND c.copy_number=2").fetchone()[0]=="A-02"
assert db.execute("SELECT r.code FROM book_copies c JOIN library_racks r ON r.id=c.rack_id WHERE c.book_id=3 AND c.copy_number=1").fetchone()[0]=="B-01"
assert db.execute("SELECT COUNT(*) FROM book_copies WHERE copy_number=4 AND rack_id IS NOT NULL").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM favorites WHERE user_id=1").fetchone()[0]==2
assert db.execute("SELECT COUNT(*) FROM favorites WHERE user_id=2").fetchone()[0]==2
assert db.execute("SELECT COUNT(*) FROM favorites WHERE user_id=3").fetchone()[0]==4
assert db.execute("SELECT COUNT(*) FROM favorites WHERE user_id=4").fetchone()[0]==1
counts=db.execute("SELECT (SELECT COUNT(*) FROM library_racks),(SELECT COUNT(*) FROM favorites),"+
                  "(SELECT COUNT(*) FROM book_copies WHERE rack_id IS NOT NULL),"+
                  "(SELECT COUNT(*) FROM loan_requests)").fetchone()
db.executescript(SQL)
assert counts==db.execute("SELECT (SELECT COUNT(*) FROM library_racks),(SELECT COUNT(*) FROM favorites),"+
                  "(SELECT COUNT(*) FROM book_copies WHERE rack_id IS NOT NULL),"+
                  "(SELECT COUNT(*) FROM loan_requests)").fetchone()
assert db.execute("SELECT rack_id FROM book_copies WHERE id=?",(active_copy[0],)).fetchone()[0] is None
print("PASS: 6 local demo racks, safe copy placement, 3 account digital shelves, idempotency and history preservation.")


# The in-app setup button is preview-first and must never seed remotely.
RACK_API=(ROOT/"worker/racks.ts").read_text(encoding="utf-8")
RACK_UI=(ROOT/"src/features/RakBuku/RakBukuPage.tsx").read_text(encoding="utf-8")
APP_PAGES=(ROOT/"src/app/AppPages.tsx").read_text(encoding="utf-8")
assert 'isDirectLocalRequest(request,url)' in RACK_API
assert 'user.role!=="owner"' in RACK_API
assert 'path==="/api/racks/demo-seed"' in RACK_API
assert "INSERT OR IGNORE INTO library_racks" in RACK_API
assert "WHERE rack_id IS NULL AND retired_at IS NULL" in RACK_API
assert "loan.status='active'" in RACK_API
assert "DELETE FROM library_racks" not in RACK_API
assert "DROP TABLE" not in RACK_API.upper()
assert "DEMO_RACKS.map" in RACK_UI and "Enam rak contoh; belum masuk database." in RACK_UI
assert "tab===\"racks\"&&!loading&&racks.length===0&&canSeedDemo" in RACK_UI
assert '"localhost","127.0.0.1"' in RACK_UI
assert "Isi enam rak contoh lokal" in RACK_UI and "onClick={()=>void seedDemo()}" in RACK_UI
assert 'canSeedDemo={user?.role === "owner"}' in APP_PAGES
print("PASS: Owner-only, localhost-only in-app sample racks with safe preview and no remote seeding")
