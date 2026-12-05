"""Check 25 local-only loan fixtures against the real D1 migrations in memory.
No real databases, transactions, merchant payments, or email are used.
"""
import sqlite3
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "build-local-loan-testcases.cjs"
WRAPPER = ROOT / "scripts" / "seed-local-loan-testcases.ps1"
MIGRATIONS = ROOT / "migrations"
DB = sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys=ON")
for migration in sorted(MIGRATIONS.glob("*.sql")):
    DB.executescript(migration.read_text(encoding="utf-8"))

# Migrations are now schema-only; only this isolated regression gets fixture books.
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0
DB.executescript((ROOT / "tests" / "fixtures" / "initial-books.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 3

def seed_once():
    with tempfile.TemporaryDirectory() as temp:
        target = Path(temp, "local-only-fixtures.sql")
        subprocess.run(["node", str(SCRIPT), "--output", str(target), "--quiet"],
                       check=True, cwd=ROOT, capture_output=True, text=True)
        sql = target.read_text(encoding="utf-8")
        assert "--remote" in sql.splitlines()[0], "Must warn about remote usage"
        assert "DROP TABLE" not in sql.upper()
        assert "DELETE FROM" not in sql.upper()
        assert "BEGIN TRANSACTION" not in sql
        assert "COMMIT;" not in sql
        DB.executescript(sql)
        return sql

first_sql = seed_once()
assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 25
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 28
assert DB.execute("SELECT COUNT(*) FROM users WHERE email LIKE '%@demo.invalid'").fetchone()[0] == 7
assert DB.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0] > 50

cases = dict(DB.execute(
    """SELECT s.scenario,l.status FROM local_loan_test_scenarios s
       JOIN loan_requests l ON l.id=s.loan_id"""
).fetchall())
assert cases["menunggu-acc"] == "pending"
assert cases["sudah-acc"] == "pending"
assert cases["sedang-dipinjam"] == "active"
assert cases["sudah-dikembalikan"] == "returned"
assert cases["hilang-belum-bayar"] == "active"
assert cases["hilang-sudah-bayar"] == "returned"
assert cases["hilang-diganti-asli"] == "returned"
assert cases["rusak-belum-bayar"] == "active"
assert cases["rusak-laporan-bayar"] == "active"
assert cases["rusak-sudah-bayar"] == "returned"
for scenario in ("rusak-belum-bayar","rusak-laporan-bayar","rusak-sudah-bayar"):
    amount = DB.execute(
        "SELECT d.amount_idr FROM book_damage_cases d "
        "JOIN local_loan_test_scenarios s ON s.loan_id=d.loan_id "
        "WHERE s.scenario=?", (scenario,)
    ).fetchone()
    assert amount == (150_000,), (scenario,amount)
assert DB.execute(
    "SELECT claimed_idr FROM fine_payment_claims "
    "WHERE reference='TEST-LOCAL-RUSAK-SUDAH-BAYAR'"
).fetchone() == (150_000,)


def loan(scenario):
    return DB.execute(
        """SELECT l.id,l.user_id,l.book_id,l.status,l.approved_at,l.issued_at,
                  l.due_at,l.returned_at,l.fine_idr,l.copy_id,b.stock
           FROM local_loan_test_scenarios f
           JOIN loan_requests l ON l.id=f.loan_id
           JOIN books b ON b.id=l.book_id WHERE f.scenario=?""",
        (scenario,)
    ).fetchone()

assert loan("menunggu-acc")[4] is None
assert loan("sudah-acc")[4] is not None and loan("sudah-acc")[5] is None
assert loan("sedang-dipinjam")[5] is not None
assert loan("sudah-dikembalikan")[7] is not None
for days, amount in [(1, 50_000),(3,100_000),(5,150_000),(7,200_000),(11,250_000)]:
    assert loan(f"denda-kembali-{days}")[8] == amount
    assert loan(f"telat-{days}-hari")[6] is not None
    assert loan(f"telat-{days}-hari")[3] == "active"
for email, open_count in DB.execute("""
    SELECT u.email,COUNT(l.id) FROM users u LEFT JOIN loan_requests l
       ON l.user_id=u.id AND l.status IN ('pending','active')
    WHERE u.email LIKE '%@demo.invalid' AND u.role='user'
    GROUP BY u.id ORDER BY u.email"""):
    assert open_count <= 3, (email, open_count)

loss_paid = loan("hilang-sudah-bayar")
loss_open = loan("hilang-belum-bayar")
loss_orig = loan("hilang-diganti-asli")
loss_paid_row=DB.execute(
    "SELECT amount_idr,status FROM book_loss_compensations WHERE loan_id=?",
    (loss_paid[0],)
).fetchone()
assert loss_paid_row == (150_000, "paid")
assert DB.execute(
    "SELECT COALESCE(SUM(claimed_idr),0) FROM fine_payment_claims WHERE loan_id=? AND status='verified'",
    (loss_paid[0],)
).fetchone()[0] == 150_000
assert DB.execute(
    "SELECT status FROM book_loss_compensations WHERE loan_id=?",(loss_open[0],)
).fetchone()[0]=="open"
assert DB.execute(
    "SELECT status FROM book_loss_compensations WHERE loan_id=?",(loss_orig[0],)
).fetchone()[0]=="waived"
assert DB.execute(
    "SELECT replacement_copy_code FROM book_loss_cases WHERE loan_id=?",
    (loss_orig[0],)
).fetchone()[0].startswith("LSB-")
assert DB.execute(
    "SELECT retired_at FROM book_copies WHERE id=?",(loss_paid[9],)
).fetchone()[0] is not None
assert loss_paid[10] == 1, "Cash paid must not create physical stock"
assert loss_orig[10] == 2, "Original replacement restores one physical stock"
assert DB.execute(
    "SELECT status FROM book_damage_cases WHERE loan_id=?",
    (loan("rusak-sudah-bayar")[0],)
).fetchone()[0] == "settled"
assert DB.execute(
    "SELECT status FROM fine_payment_claims WHERE loan_id=?",
    (loan("rusak-laporan-bayar")[0],)
).fetchone()[0] == "submitted"

before = {
    "books":DB.execute("SELECT COUNT(*) FROM books").fetchone()[0],
    "loans":DB.execute("SELECT COUNT(*) FROM loan_requests").fetchone()[0],
    "copies":DB.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0],
    "payments":DB.execute("SELECT COUNT(*) FROM fine_payment_claims").fetchone()[0],
    "stock":DB.execute("SELECT SUM(stock) FROM books").fetchone()[0],
}
seed_once()
after = {
    "books":DB.execute("SELECT COUNT(*) FROM books").fetchone()[0],
    "loans":DB.execute("SELECT COUNT(*) FROM loan_requests").fetchone()[0],
    "copies":DB.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0],
    "payments":DB.execute("SELECT COUNT(*) FROM fine_payment_claims").fetchone()[0],
    "stock":DB.execute("SELECT SUM(stock) FROM books").fetchone()[0],
}
assert before == after, (before,after)
assert DB.execute("SELECT COUNT(*) FROM books WHERE isbn='9780735211292'").fetchone()[0]==1
assert DB.execute("SELECT COUNT(*) FROM loan_requests WHERE user_id NOT IN (SELECT id FROM users WHERE email LIKE '%@demo.invalid')").fetchone()[0]==0
wrapper = WRAPPER.read_text(encoding="utf-8")
assert "d1 migrations apply lembarasmart-db --local" in wrapper
assert "d1 export lembarasmart-db --local" in wrapper
assert "d1 execute lembarasmart-db --local" in wrapper
assert "d1 execute lembarasmart-db --remote" not in wrapper
assert "Remove-Item -LiteralPath $seedFile" in wrapper
print("PASS: 25 scenarios, accurate 1/3/5/7/11-day fines, 3-open limit, 150k simulated settlements, original stock, idempotent LOCAL seed.")
