"""Selective local fixture cleanup using real in-memory migrations; never touches D1."""
import sqlite3
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys=ON")
for migration in sorted((ROOT / "migrations").glob("*.sql")):
    DB.executescript(migration.read_text(encoding="utf-8"))

# Migrations are now schema-only; only this isolated regression gets fixture books.
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0
DB.executescript((ROOT / "tests" / "fixtures" / "initial-books.sql").read_text(encoding="utf-8"))

DB.execute(
    "INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) "
    "VALUES('Actual Reader','real-person@example.invalid','hash','salt','user',0)"
)
real_user=DB.execute("SELECT id FROM users WHERE email='real-person@example.invalid'").fetchone()[0]
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,1,3,1790000000000)",
           (real_user,))
real_loan=DB.execute("SELECT last_insert_rowid()").fetchone()[0]
original_books=DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]
original_copies=DB.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0]
original_users=DB.execute("SELECT COUNT(*) FROM users").fetchone()[0]

with tempfile.TemporaryDirectory() as temp:
    seed_file=Path(temp,"seed.sql")
    cleanup_file=Path(temp,"cleanup.sql")
    subprocess.run(["node",str(ROOT / "scripts/build-local-loan-testcases.cjs"),
                    "--output",str(seed_file),"--quiet"],
                   cwd=ROOT,check=True,capture_output=True,text=True)
    subprocess.run(["node",str(ROOT / "scripts/build-local-loan-testcases-cleanup.cjs"),
                    "--output",str(cleanup_file)],
                   cwd=ROOT,check=True,capture_output=True,text=True)
    def run_cleanup(source):
        for step, statement in enumerate(source.split(";")):
            if not statement.strip():
                continue
            try:
                DB.execute(statement)
            except sqlite3.Error as cause:
                print("Cleanup SQL failed at statement", step, statement[-400:])
                raise
    seed_sql=seed_file.read_text(encoding="utf-8")
    clean_sql=cleanup_file.read_text(encoding="utf-8")
    assert "DELETE FROM" in clean_sql
    assert "DROP TABLE loan_requests" not in clean_sql.upper()
    assert "DELETE FROM books;" not in clean_sql.upper()
    assert "DELETE FROM users;" not in clean_sql.upper()
    assert "CREATE TABLE IF NOT EXISTS local_loan_cleanup_guard" in clean_sql
    assert "local_loan_test_scenarios" in clean_sql
    assert "UPDATE loan_requests SET" not in clean_sql

    DB.executescript(seed_sql)
    assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 25
    assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == original_books+25
    assert DB.execute("SELECT COUNT(*) FROM users WHERE email LIKE '%@demo.invalid'").fetchone()[0] == 7

    # A tester using a REAL book must block cleanup before deleting anything.
    tester_b=DB.execute("SELECT id FROM users WHERE email='ls-test-b@demo.invalid'").fetchone()[0]
    DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,1,2,1790000000001)",
               (tester_b,))
    extra_loan=DB.execute("SELECT last_insert_rowid()").fetchone()[0]
    try:
        run_cleanup(clean_sql)
        raise AssertionError("Cleanup must reject the tester's real-book loan")
    except sqlite3.IntegrityError:
        pass
    assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 25
    assert DB.execute("SELECT COUNT(*) FROM loan_requests WHERE id=?",(real_loan,)).fetchone()[0] == 1
    DB.execute("DELETE FROM loan_requests WHERE id=?",(extra_loan,))

    # Real users borrowing [TEST] books also must block destructive cleanup.
    fixture_book=DB.execute("SELECT id FROM books WHERE title LIKE '[TEST] %' LIMIT 1").fetchone()[0]
    DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,2,1790000000001)",
               (real_user, fixture_book))
    cross_loan=DB.execute("SELECT last_insert_rowid()").fetchone()[0]
    try:
        run_cleanup(clean_sql)
        raise AssertionError("Cleanup must not delete real user's [TEST] book loan")
    except sqlite3.IntegrityError:
        pass
    assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 25
    DB.execute("DELETE FROM loan_requests WHERE id=?",(cross_loan,))

    # Safe cleanup: removes simulated pending, active and returned cases,
    # notifications, fines/claims, physical copy labels, TEST accounts.
    run_cleanup(clean_sql)
    assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM users WHERE email LIKE '%@demo.invalid'").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == original_books
    assert DB.execute("SELECT COUNT(*) FROM book_copies").fetchone()[0] == original_copies
    assert DB.execute("SELECT COUNT(*) FROM users").fetchone()[0] == original_users
    assert DB.execute("SELECT COUNT(*) FROM loan_requests").fetchone()[0] == 1
    assert DB.execute("SELECT user_id,book_id,status FROM loan_requests WHERE id=?",
                      (real_loan,)).fetchone() == (real_user,1,"pending")
    assert DB.execute("SELECT COUNT(*) FROM fine_payment_claims").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM book_damage_cases").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM book_loss_cases").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM book_loss_compensations").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM books WHERE isbn='9780735211292'").fetchone()[0] == 1
    assert DB.execute("SELECT COUNT(*) FROM sqlite_master WHERE name='local_loan_cleanup_guard'").fetchone()[0] == 0

    # Repeat cleanup succeeds, nothing is recreated.
    run_cleanup(clean_sql)
    assert DB.execute("SELECT COUNT(*) FROM local_loan_test_scenarios").fetchone()[0] == 0
    assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == original_books

wrapper = (ROOT / "scripts" / "clean-local-loan-testcases.ps1").read_text(encoding="utf-8")
assert "d1 export lembarasmart-db --local" in wrapper
assert "d1 execute lembarasmart-db --local" in wrapper
assert "d1 execute lembarasmart-db --remote" not in wrapper
assert "Remove-Item -LiteralPath $sqlFile" in wrapper
print("PASS: selective local testcase cleanup with backup, cross-user safety, all 25 cases removed, real accounts/book/loans intact, repeat safe")
