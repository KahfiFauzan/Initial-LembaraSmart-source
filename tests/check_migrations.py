"""Basic offline migration and circulation checks. No production credentials needed."""
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
DB = sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys = ON")

for sql in sorted(MIGRATIONS.glob("*.sql")):
    if sql.name.startswith("0010_"):
        break
    DB.executescript(sql.read_text(encoding="utf-8"))

DB.execute(
    "INSERT INTO users (display_name,email,password_hash,password_salt,role) VALUES (?,?,?,?,?)",
    ("Example Reader", "reader@example.invalid", "demo", "demo", "user"),
)
reader = DB.execute("SELECT id FROM users WHERE email = ?", ("reader@example.invalid",)).fetchone()[0]
now = 1_798_000_000_000
copy_one = DB.execute("SELECT id FROM book_copies WHERE book_id = 1 LIMIT 1").fetchone()[0]
DB.execute(
    "INSERT INTO loan_requests (user_id,book_id,duration_days,requested_at) VALUES (?,?,?,?)",
    (reader, 1, 2, now),
)
original_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
original_stock = DB.execute("SELECT stock FROM books WHERE id = 1").fetchone()[0]
DB.execute(
    "UPDATE loan_requests SET status='active', copy_id=?,issued_at=?,due_at=? WHERE id=?",
    (copy_one, now, now + 2 * 86_400_000, original_id),
)
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == original_stock - 1

DB.executescript((MIGRATIONS / "0010_seven_day_loans_notifications.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT status, duration_days FROM loan_requests WHERE id=?", (original_id,)).fetchone() == ("active", 2)
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == original_stock - 1

DB.execute("UPDATE loan_requests SET status='returned',returned_at=? WHERE id=?", (now,original_id))
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == original_stock

DB.execute(
    "INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES (?,?,?,?)",
    (reader, 2, 7, now),
)
new_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
copy_two = DB.execute("SELECT id FROM book_copies WHERE book_id=2 LIMIT 1").fetchone()[0]
stock_two = DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0]
DB.execute(
    "UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=?",
    (copy_two, now, now + 7 * 86_400_000, new_id),
)
assert DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0] == stock_two - 1
DB.execute("UPDATE loan_requests SET status='returned',returned_at=? WHERE id=?", (now,new_id))
assert DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0] == stock_two

try:
    DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES (?,?,?,?)", (reader,3,8,now))
    raise AssertionError("Durasi lebih dari 7 hari tidak boleh diterima")
except sqlite3.IntegrityError:
    pass

DB.execute(
    "INSERT INTO user_notifications(user_id,loan_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)",
    (reader, new_id, "loan-reminder", "Reminder", "Test", now),
)
DB.execute(
    "INSERT OR IGNORE INTO user_notifications(user_id,loan_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)",
    (reader, new_id, "loan-reminder", "Reminder", "Test", now),
)
assert DB.execute("SELECT COUNT(*) FROM user_notifications WHERE loan_id=?", (new_id,)).fetchone()[0] == 1
print("OK: migrations 0001-0010, history, stock, duration 1-7, unique notification")

# Owner/Admin onboarding and invitations are additive to existing user accounts.
DB.executescript((MIGRATIONS / "0011_first_login_account_setup.sql").read_text(encoding="utf-8"))
DB.executescript((MIGRATIONS / "0012_admin_email_invitations.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM users WHERE id=?", (reader,)).fetchone()[0] == 1
assert DB.execute("SELECT must_complete_setup FROM users WHERE id=?", (reader,)).fetchone()[0] == 0
DB.execute("UPDATE users SET must_complete_setup=1 WHERE id=?", (reader,))
assert DB.execute("SELECT must_complete_setup FROM users WHERE id=?", (reader,)).fetchone()[0] == 1
DB.execute("INSERT INTO pending_account_emails(user_id,new_email,code_hash,expires_at,last_sent_at) VALUES(?,?,?,?,?)", (reader,"reader@new.test","hash",now+300000,now))
assert DB.execute("SELECT new_email FROM pending_account_emails WHERE user_id=?",(reader,)).fetchone()[0] == "reader@new.test"
DB.execute("INSERT INTO admin_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at) VALUES(?,?,?,?,?,?)", ("staff@gmail.com",reader,"hashed-token","pending",now+600000,now))
try:
    DB.execute("INSERT INTO admin_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at) VALUES(?,?,?,?,?,?)", ("STAFF@gmail.com",reader,"other-token","pending",now+600000,now))
    raise AssertionError("Email must have at most one invite, ignoring case")
except sqlite3.IntegrityError:
    pass
DB.execute("UPDATE admin_invitations SET status='revoked' WHERE invited_email='staff@gmail.com' AND status='pending'")
assert DB.execute("SELECT status FROM admin_invitations WHERE invited_email='staff@gmail.com'").fetchone()[0] == "revoked"
print("OK: migrations 0011-0012, first-login setup, unique admin email invite, revoke")


# Check new physical rack migration (0013) and SQL parameter binding.
DB.executescript((MIGRATIONS / "0013_library_racks.sql").read_text(encoding="utf-8"))
DB.execute("INSERT INTO library_racks(code,name,room,notes,created_at) VALUES(?,?,?,?,?)", ("A-01", "Rak Fiksi", "Lantai 1", "Utara", now))
rack_id = DB.execute("SELECT id FROM library_racks WHERE code=?", ("A-01",)).fetchone()[0]
DB.execute("UPDATE book_copies SET rack_id=? WHERE id=?", (rack_id, copy_one))
assert DB.execute("SELECT rack_id FROM book_copies WHERE id=?", (copy_one,)).fetchone()[0] == rack_id

try:
    DB.execute("INSERT INTO library_racks(code,name,room,notes,created_at) VALUES(?,?,?,?,?)", ("a-01", "Duplikat", "", "", now))
    raise AssertionError("Kode rak harus unik tanpa membedakan kapitalisasi")
except sqlite3.IntegrityError:
    pass

try:
    DB.execute("UPDATE book_copies SET rack_id=? WHERE id=?", (987654321, copy_one))
    raise AssertionError("Lokasi rak harus memakai foreign key yang valid")
except sqlite3.IntegrityError:
    pass

# A SQL-injection-looking payload passed via binding must remain ordinary text.
payload = "catatan'); DROP TABLE library_racks; --"
DB.execute("UPDATE library_racks SET notes=? WHERE id=?", (payload, rack_id))
assert DB.execute("SELECT notes FROM library_racks WHERE id=?", (rack_id,)).fetchone()[0] == payload
assert DB.execute("SELECT COUNT(*) FROM library_racks").fetchone()[0] == 1
print("OK: migration 0013, physical rack placement, constraints, bound SQL values")

# Migration 0014 retains bootstrap Owner and allows one distinct personal Owner.
DB.execute("INSERT INTO owner_accounts(slot,user_id) VALUES(1,?)", (reader,))
DB.executescript((MIGRATIONS / "0014_personal_owner_slot.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT user_id FROM owner_accounts WHERE slot=1").fetchone()[0] == reader
DB.execute("INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES(?,?,?,?,?,0)",
    ("Verified Private Owner", "private-owner@example.invalid", "hash", "salt", "user"))
personal_id = DB.execute("SELECT id FROM users WHERE email=?", ("private-owner@example.invalid",)).fetchone()[0]
DB.execute("INSERT INTO owner_accounts(slot,user_id) VALUES(2,?)", (personal_id,))
assert DB.execute("SELECT COUNT(*) FROM owner_accounts").fetchone()[0] == 2
try:
    DB.execute("INSERT INTO owner_accounts(slot,user_id) VALUES(3,?)", (personal_id,))
    raise AssertionError("Owner slot beyond 2 should be rejected")
except sqlite3.IntegrityError:
    pass
try:
    DB.execute("DELETE FROM users WHERE id=?", (personal_id,))
    raise AssertionError("Owner account must be protected by FK")
except sqlite3.IntegrityError:
    pass
print("OK: migration 0014 keeps demo owner, grants personal owner and protects both slots")

# Migration 0015: fan out one pending loan to multiple verified staff members,
# preserve old reader notifications and never leak a staff notice to a reader.
DB.execute("INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES(?,?,?,?,?,0)",
    ("Library Admin", "verified-admin@example.invalid", "hash", "salt", "admin"))
admin_id = DB.execute("SELECT id FROM users WHERE email=?", ("verified-admin@example.invalid",)).fetchone()[0]
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
    (reader, 3, 3, now))
pending_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
old_count = DB.execute("SELECT COUNT(*) FROM user_notifications").fetchone()[0]
DB.executescript((MIGRATIONS / "0015_staff_loan_notifications.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM user_notifications WHERE kind='loan-reminder'").fetchone()[0] == old_count
notice_targets = DB.execute("SELECT user_id FROM user_notifications WHERE loan_id=? AND kind='staff-loan-request' ORDER BY user_id",
    (pending_id,)).fetchall()
assert notice_targets == [(admin_id,), (personal_id,)] or notice_targets == [(personal_id,), (admin_id,)]
assert DB.execute("SELECT COUNT(*) FROM user_notifications WHERE user_id=? AND kind='staff-loan-request'",
    (reader,)).fetchone()[0] == 0
DB.execute("UPDATE user_notifications SET read_at=? WHERE user_id=? AND loan_id=? AND kind=?",
    (now, personal_id, pending_id, "staff-loan-request"))
assert DB.execute("SELECT read_at FROM user_notifications WHERE user_id=? AND loan_id=?",
    (admin_id, pending_id)).fetchone()[0] is None
print("OK: migration 0015, staff notification fan-out, pending backfill, per-recipient read isolation")

# Migration 0016: content fields are additive; page counts must be supplied by staff.
DB.executescript((MIGRATIONS / "0016_book_synopsis_pages.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT synopsis FROM books WHERE title='Atomic Habits'").fetchone()[0] != ""
assert DB.execute("SELECT page_count FROM books WHERE title='Sapiens'").fetchone()[0] is None
DB.execute("UPDATE books SET page_count=?,synopsis=? WHERE id=?",
    (321, "Original editorial overview", 1))
assert DB.execute("SELECT page_count,synopsis FROM books WHERE id=1").fetchone() == (321, "Original editorial overview")
for bad in (0, -1, 10001):
    try:
        DB.execute("UPDATE books SET page_count=? WHERE id=1", (bad,))
        raise AssertionError("Page count outside 1..10000 must be rejected")
    except sqlite3.IntegrityError:
        pass
try:
    DB.execute("UPDATE books SET synopsis=? WHERE id=1", ("x" * 3001,))
    raise AssertionError("Synopsis over 3000 characters must be rejected")
except sqlite3.IntegrityError:
    pass
print("OK: migration 0016, book synopsis/page count and validation")

# Migration 0017 is additive: existing history and active loans are intact.
DB.executescript((MIGRATIONS / "0017_two_step_loan_approval.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT status,approved_at FROM loan_requests WHERE id=?", (original_id,)).fetchone() == ("returned", None)
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
    (reader,1,4,now))
approval_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
stock_before = DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0]
try:
    DB.execute("UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=?",
        (copy_one,now,now+4*86400000,approval_id))
    raise AssertionError("Checkout without staff ACC should be rejected by trigger")
except sqlite3.IntegrityError:
    pass
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == stock_before
assert DB.execute("SELECT status FROM loan_requests WHERE id=?", (approval_id,)).fetchone()[0] == "pending"
DB.execute("UPDATE loan_requests SET approved_at=?,approved_by=? WHERE id=?",
    (now,personal_id,approval_id))
DB.execute("UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=?",
    (copy_one,now,now+4*86400000,approval_id))
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == stock_before-1
DB.execute("UPDATE loan_requests SET status='returned',returned_at=? WHERE id=?", (now,approval_id))
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == stock_before
assert DB.execute("SELECT approved_by FROM loan_requests WHERE id=?", (approval_id,)).fetchone()[0] == personal_id
print("OK: migration 0017, no history rebuild, ACC required by trigger and stock safe")

# Migration 0018: copies are not destroyed; replacement gets a higher LSB number.
DB.executescript((MIGRATIONS / "0018_copy_incidents_replacements.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT condition_state FROM book_copies WHERE id=?", (copy_one,)).fetchone()[0] == "good"
historical_loans = DB.execute("SELECT COUNT(*) FROM loan_requests WHERE copy_id=?", (copy_one,)).fetchone()[0]
stock_original = DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0]
last_copy_number = DB.execute("SELECT MAX(copy_number) FROM book_copies WHERE book_id=1").fetchone()[0]

# Open report blocks checkout even when loan already has ACC.
DB.execute("INSERT INTO copy_incidents(copy_id,kind,report_note,reported_by,reported_at) VALUES(?,?,?,?,?)",
    (copy_one, "lost", "Reported lost from the reference shelf", reader, now))
incident_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at,approved_at,approved_by) VALUES(?,?,?,?,?,?)",
    (reader,1,2,now,now,personal_id))
try:
    DB.execute("UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=(SELECT MAX(id) FROM loan_requests)",
        (copy_one,now,now+2*86400000))
    raise AssertionError("A pending incident must block QR checkout")
except sqlite3.IntegrityError:
    pass
DB.execute("UPDATE loan_requests SET status='cancelled' WHERE id=(SELECT MAX(id) FROM loan_requests)")

# Double report cannot be attached to an unresolved physical copy.
try:
    DB.execute("INSERT INTO copy_incidents(copy_id,kind,report_note,reported_by,reported_at) VALUES(?,?,?,?,?)",
        (copy_one, "damaged", "The physical copy is damaged", reader, now))
    raise AssertionError("Only one open incident per copy is allowed")
except sqlite3.IntegrityError:
    pass
DB.execute("UPDATE copy_incidents SET status='confirmed',verified_by=?,verified_at=?,decision_note=? WHERE id=?",
    (personal_id,now,"Verified by staff",incident_id))
assert DB.execute("SELECT retired_at,condition_state FROM book_copies WHERE id=?", (copy_one,)).fetchone() == (now,"lost")
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == stock_original-1
assert DB.execute("SELECT COUNT(*) FROM loan_requests WHERE copy_id=?", (copy_one,)).fetchone()[0] == historical_loans

# Existing stock trigger must issue a genuinely NEW physical code after retirement.
DB.execute("UPDATE books SET stock=stock+1 WHERE id=1")
new_copy = DB.execute("SELECT id,copy_number,copy_code FROM book_copies WHERE book_id=1 ORDER BY copy_number DESC LIMIT 1").fetchone()
assert new_copy[1] == last_copy_number+1
assert new_copy[2] != DB.execute("SELECT copy_code FROM book_copies WHERE id=?", (copy_one,)).fetchone()[0]
assert DB.execute("SELECT stock FROM books WHERE id=1").fetchone()[0] == stock_original
DB.execute("UPDATE copy_incidents SET status='replaced',replacement_copy_id=?,replacement_isbn=?,replaced_at=?,replaced_by=? WHERE id=?",
    (new_copy[0],"9780735211292",now,personal_id,incident_id))
assert DB.execute("SELECT replacement_copy_id FROM copy_incidents WHERE id=?", (incident_id,)).fetchone()[0] == new_copy[0]
print("OK: migration 0018 preserves history, stops checkout, retires stock, and never reuses LSB")

# Loss of an actively borrowed copy closes the loan with an incident marker,
# not a normal return that silently makes the missing book available.
loaned_book_id = 2
old_stock = DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0]
active_copy = DB.execute("SELECT id FROM book_copies WHERE book_id=2 AND retired_at IS NULL LIMIT 1").fetchone()[0]
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at,approved_at,approved_by) VALUES(?,?,?,?,?,?)",
    (reader,loaned_book_id,4,now,now,personal_id))
active_loan_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
DB.execute("UPDATE loan_requests SET status='active',copy_id=?,issued_at=?,due_at=? WHERE id=?",
    (active_copy,now,now+4*86400000,active_loan_id))
assert DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0] == old_stock-1
DB.execute("INSERT INTO copy_incidents(copy_id,loan_id,kind,report_note,reported_by,reported_at) VALUES(?,?,?,?,?,?)",
    (active_copy,active_loan_id,"damaged","Water damage reported by the borrower",reader,now))
damaged_id = DB.execute("SELECT last_insert_rowid()").fetchone()[0]
DB.execute("UPDATE copy_incidents SET status='confirmed',verified_by=?,verified_at=? WHERE id=?",
    (personal_id,now,damaged_id))
assert DB.execute("SELECT status,incident_closed_kind,incident_closed_at FROM loan_requests WHERE id=?",
    (active_loan_id,)).fetchone() == ("returned","damaged",now)
assert DB.execute("SELECT stock FROM books WHERE id=2").fetchone()[0] == old_stock-1
assert DB.execute("SELECT condition_state,retired_at FROM book_copies WHERE id=?",
    (active_copy,)).fetchone() == ("damaged",now)
print("OK: migration 0018 safely closes an active damaged loan without phantom stock")

# Concurrency-safe DB guard: at most 3 open slots (pending + active)
# per member. Completed/cancelled/declined applications free a slot.
DB.execute("INSERT INTO users(display_name,email,password_hash,password_salt,role,must_complete_setup) VALUES(?,?,?,?,?,0)",
    ("Quota reader","quota-reader@example.invalid","hash","salt","user"))
quota_user = DB.execute("SELECT id FROM users WHERE email='quota-reader@example.invalid'").fetchone()[0]
DB.execute("INSERT INTO books(title,author,isbn,category,stock) VALUES(?,?,?,?,?)",
    ("Fourth Quota Book","Test author","9780000000041","Pendidikan",1))
fourth_book = DB.execute("SELECT id FROM books WHERE isbn='9780000000041'").fetchone()[0]
q_ids = []
for book_id in [1,2,3]:
    DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
        (quota_user,book_id,2,now))
    q_ids.append(DB.execute("SELECT last_insert_rowid()").fetchone()[0])
try:
    DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
        (quota_user,fourth_book,2,now))
    raise AssertionError("Fourth pending/active loan must be rejected by database")
except sqlite3.IntegrityError:
    pass
assert DB.execute("SELECT COUNT(*) FROM loan_requests WHERE user_id=? AND status IN ('pending','active')",
    (quota_user,)).fetchone()[0] == 3
DB.execute("UPDATE loan_requests SET status='cancelled' WHERE id=?", (q_ids[0],))
DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
    (quota_user,fourth_book,2,now))
assert DB.execute("SELECT COUNT(*) FROM loan_requests WHERE user_id=? AND status IN ('pending','active')",
    (quota_user,)).fetchone()[0] == 3
print("OK: maximum 3 open loans, fourth blocked, cancellation frees capacity")

# Verify loan reset SQL on a separate memory copy, preserving the parent
# test fixture and the inventory audit. The actual CLI preflight prevents reset
# whenever copy_incidents.loan_id is set.
DB.commit()
TEST_DB = sqlite3.connect(":memory:")
TEST_DB.execute("PRAGMA foreign_keys=ON")
DB.backup(TEST_DB)
TEST_DB.execute("DELETE FROM copy_incidents")
accounts_before = TEST_DB.execute("SELECT COUNT(*) FROM users").fetchone()[0]
copies_before = TEST_DB.execute("SELECT copy_code FROM book_copies ORDER BY id").fetchall()
books_before = TEST_DB.execute("SELECT id,isbn FROM books ORDER BY id").fetchall()
TEST_DB.executescript((ROOT / "scripts" / "reset-local-loans.sql").read_text(encoding="utf-8"))
assert TEST_DB.execute("SELECT COUNT(*) FROM loan_requests").fetchone()[0] == 0
assert TEST_DB.execute("SELECT COUNT(*) FROM loan_reminders").fetchone()[0] == 0
assert TEST_DB.execute("SELECT COUNT(*) FROM user_notifications WHERE loan_id IS NOT NULL").fetchone()[0] == 0
assert TEST_DB.execute("SELECT COUNT(*) FROM users").fetchone()[0] == accounts_before
assert TEST_DB.execute("SELECT copy_code FROM book_copies ORDER BY id").fetchall() == copies_before
assert TEST_DB.execute("SELECT id,isbn FROM books ORDER BY id").fetchall() == books_before
for book_id,stock,available in TEST_DB.execute("""
    SELECT b.id,b.stock,
      (SELECT COUNT(*) FROM book_copies c
       WHERE c.book_id=b.id AND c.retired_at IS NULL)
    FROM books b
"""):
    assert stock == available, (book_id,stock,available)
TEST_DB.execute("INSERT INTO loan_requests(user_id,book_id,duration_days,requested_at) VALUES(?,?,?,?)",
    (quota_user,fourth_book,3,now))
assert TEST_DB.execute("SELECT id FROM loan_requests ORDER BY id LIMIT 1").fetchone()[0] == 1
TEST_DB.close()
print("OK: reset local loans returns stock and loan #1; accounts, ISBN and LSB codes untouched")
