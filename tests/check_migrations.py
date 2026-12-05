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

# The initial migration creates ONLY the schema. Fixture books are loaded in
# this disposable in-memory test database, never into a user or remote D1.
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0
DB.executescript((ROOT / "tests" / "fixtures" / "initial-books.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 3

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

# QRIS original payload storage is an additive migration. No secrets, book,
# owner, member, inventory-code or historic loans are removed.
for migration in ("0018_member_checkout_loss_qris.sql","0019_max_three_open_loans.sql",
                  "0020_damage_price_and_stock_guards.sql","0021_qris_static_payload_preview.sql"):
    DB.executescript((MIGRATIONS / migration).read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM users WHERE id=?", (personal_id,)).fetchone()[0] == 1
assert DB.execute("SELECT copy_code FROM book_copies WHERE id=?", (copy_one,)).fetchone()[0].startswith("LSB-")
assert DB.execute("SELECT status FROM loan_requests WHERE id=?", (original_id,)).fetchone()[0] == "returned"
assert DB.execute("SELECT static_qris_payload FROM library_payment_settings WHERE slot=1").fetchone() == (None,)
sample_qris="000201010211" * 4
DB.execute("UPDATE library_payment_settings SET static_qris_payload=? WHERE slot=1",(sample_qris,))
assert DB.execute("SELECT static_qris_payload FROM library_payment_settings WHERE slot=1").fetchone()[0] == sample_qris
print("OK: migration 0021 preserves accounts, book copy codes, loans and adds static merchant QR storage")

# New Owner grants are additive; protect original Owner slots and record audit.
DB.executescript((MIGRATIONS / "0022_email_login_otp.sql").read_text(encoding="utf-8"))
DB.executescript((MIGRATIONS / "0023_multi_owner_roles.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT user_id FROM owner_accounts WHERE slot=1").fetchone()[0] == reader
assert DB.execute("SELECT user_id FROM owner_accounts WHERE slot=2").fetchone()[0] == personal_id
DB.execute("INSERT INTO owner_accounts(slot,user_id) VALUES(3,?)", (admin_id,))
assert DB.execute("SELECT user_id FROM owner_accounts WHERE slot=3").fetchone()[0] == admin_id
try:
    DB.execute("INSERT INTO owner_accounts(slot,user_id) VALUES(11,?)", (reader,))
    raise AssertionError("Owner capacity must reject slots beyond ten")
except sqlite3.IntegrityError:
    pass
DB.execute("INSERT INTO owner_role_audit(actor_id,target_id,action,created_at) VALUES(?,?,?,?)",
           (personal_id,admin_id,"promote",now))
assert DB.execute("SELECT COUNT(*) FROM owner_role_audit WHERE target_id=?", (admin_id,)).fetchone()[0] == 1
print("OK: migration 0023 preserves Owner slots, allows controlled extra Owners and audits grants")

# Migration 0024: staged Admin proposals never modify books before approval.
DB.executescript((MIGRATIONS / "0024_book_approval_queue.sql").read_text(encoding="utf-8"))
before_count = DB.execute("SELECT COUNT(*) FROM books").fetchone()[0]
DB.execute("INSERT INTO book_change_requests(kind,proposed_by,payload_json,created_at) VALUES(?,?,?,?)",
           ("add", admin_id, '{"title":"Review-only"}', now))
assert DB.execute("SELECT COUNT(*) FROM book_change_requests WHERE status='pending'").fetchone()[0] == 1
assert DB.execute("SELECT COUNT(*) FROM books").fetchone()[0] == before_count
DB.execute("INSERT INTO book_change_requests(kind,loan_id,proposed_by,payload_json,created_at) VALUES(?,?,?,?,?)",
           ("damage", original_id, admin_id, '{"notes":"Book reviewed"}', now))
try:
    DB.execute("INSERT INTO book_change_requests(kind,loan_id,proposed_by,payload_json,created_at) VALUES(?,?,?,?,?)",
               ("damage", original_id, admin_id, '{"notes":"Duplicate"}', now))
    raise AssertionError("Duplicate pending damage reports must be blocked")
except sqlite3.IntegrityError:
    pass
print("OK: migration 0024 approval queue preserves catalog, rejects duplicate pending damage")


# Migration 0025: Owner invitation tokens are hashed, unique, time-limited,
# and must not change historical role grants until explicit acceptance.
DB.executescript((MIGRATIONS / "0025_owner_email_invitations.sql").read_text(encoding="utf-8"))
before_owner_count = DB.execute("SELECT COUNT(*) FROM owner_accounts").fetchone()[0]
DB.execute("INSERT INTO owner_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at) VALUES(?,?,?,?,?,?)",
    ("prospective-owner@gmail.com",personal_id,"sha256-token-placeholder","pending",now+86400000,now))
assert DB.execute("SELECT COUNT(*) FROM owner_accounts").fetchone()[0] == before_owner_count
try:
    DB.execute("INSERT INTO owner_invitations(invited_email,invited_by,token_hash,status,expires_at,last_sent_at) VALUES(?,?,?,?,?,?)",
        ("PROSPECTIVE-OWNER@gmail.com",personal_id,"another-token","pending",now+86400000,now))
    raise AssertionError("Owner invite target emails must be unique ignoring case")
except sqlite3.IntegrityError:
    pass
DB.execute("UPDATE owner_invitations SET status='revoked' WHERE invited_email='prospective-owner@gmail.com'")
assert DB.execute("SELECT status FROM owner_invitations WHERE invited_email='prospective-owner@gmail.com'").fetchone()[0] == "revoked"
assert DB.execute("SELECT COUNT(*) FROM owner_accounts").fetchone()[0] == before_owner_count
print("OK: migration 0025 prevents duplicate Owner invites and never promotes without acceptance")


# Migration 0026: exactly one checkout confirmation record per loan, with
# delivery state separated from successful physical checkout.
DB.executescript((MIGRATIONS / "0026_loan_checkout_emails.sql").read_text(encoding="utf-8"))
DB.execute("INSERT OR IGNORE INTO loan_checkout_emails(loan_id,created_at) VALUES(?,?)",(original_id,now))
DB.execute("INSERT OR IGNORE INTO loan_checkout_emails(loan_id,created_at) VALUES(?,?)",(original_id,now+123))
assert DB.execute("SELECT COUNT(*) FROM loan_checkout_emails WHERE loan_id=?",(original_id,)).fetchone()[0] == 1
assert DB.execute("SELECT created_at FROM loan_checkout_emails WHERE loan_id=?",(original_id,)).fetchone()[0] == now
DB.execute("UPDATE loan_checkout_emails SET email_attempted_at=?,email_attempts=email_attempts+1 WHERE loan_id=?",(now,original_id))
assert DB.execute("SELECT email_attempts,email_sent_at FROM loan_checkout_emails WHERE loan_id=?",(original_id,)).fetchone() == (1,None)
DB.execute("UPDATE loan_checkout_emails SET email_sent_at=? WHERE loan_id=?",(now+1,original_id))
assert DB.execute("SELECT email_sent_at FROM loan_checkout_emails WHERE loan_id=?",(original_id,)).fetchone()[0] == now+1
assert DB.execute("SELECT status FROM loan_requests WHERE id=?",(original_id,)).fetchone()[0] == "returned"
print("OK: migration 0026 persists unique loan email receipts without changing loan status")


# Migration 0027 adds separate H-3 / H-1 / H-6 reminder stages without
# deleting legacy reminder records (including previously sent emails).
DB.execute(
    "INSERT OR IGNORE INTO loan_reminders(loan_id,reminder_days,created_at,email_sent_at,email_attempts) VALUES(?,?,?,?,?)",
    (original_id, 1, now, now+10, 1),
)
legacy = DB.execute(
    "SELECT reminder_days,email_sent_at FROM loan_reminders WHERE loan_id=?",
    (original_id,),
).fetchone()
DB.executescript((MIGRATIONS / "0027_multi_stage_loan_reminders.sql").read_text(encoding="utf-8"))
assert DB.execute(
    "SELECT stage,email_sent_at,email_attempts FROM loan_reminder_steps WHERE loan_id=?",
    (original_id,),
).fetchone() == ("H1", now+10, 1)
assert DB.execute(
    "SELECT reminder_days,email_sent_at FROM loan_reminders WHERE loan_id=?",
    (original_id,),
).fetchone() == legacy
DB.execute(
    "INSERT INTO loan_reminder_steps(loan_id,stage,created_at) VALUES(?,?,?)",
    (original_id, "H3", now+20),
)
assert DB.execute(
    "SELECT COUNT(*) FROM loan_reminder_steps WHERE loan_id=?",
    (original_id,),
).fetchone()[0] == 2
DB.execute(
    "UPDATE loan_reminder_steps SET email_sent_at=? WHERE loan_id=? AND stage=?",
    (now+30, original_id, "H3"),
)
assert DB.execute(
    "SELECT email_sent_at FROM loan_reminder_steps WHERE loan_id=? AND stage='H1'",
    (original_id,),
).fetchone()[0] == now+10
DB.execute(
    "INSERT OR IGNORE INTO loan_reminder_steps(loan_id,stage,created_at) VALUES(?,?,?)",
    (original_id, "H3", now+40),
)
assert DB.execute(
    "SELECT COUNT(*) FROM loan_reminder_steps WHERE loan_id=?",
    (original_id,),
).fetchone()[0] == 2
assert DB.execute("SELECT status FROM loan_requests WHERE id=?",(original_id,)).fetchone()[0] == "returned"
print("OK: migration 0027 keeps legacy reminders; H-3 and H-1 are independent and single-use")

# Migration 0028 only bills newly reported losses: no historical cases are backfilled.
DB.executescript((MIGRATIONS / "0028_flat_loss_compensation.sql").read_text(encoding="utf-8"))
assert DB.execute("SELECT COUNT(*) FROM book_loss_compensations").fetchone()[0] == 0
DB.execute("INSERT INTO book_loss_compensations(loan_id,amount_idr,status,created_at) VALUES(?,150000,'open',?)",
    (original_id,now))
assert DB.execute("SELECT amount_idr,status FROM book_loss_compensations WHERE loan_id=?",
    (original_id,)).fetchone() == (150000,"open")
try:
    DB.execute("UPDATE book_loss_compensations SET status='paid' WHERE loan_id=?",(original_id,))
    raise AssertionError("Cannot settle unverified loss")
except sqlite3.IntegrityError:
    pass
DB.execute("UPDATE book_loss_compensations SET status='waived',resolved_at=? WHERE loan_id=?",
    (now,original_id))
assert DB.execute("SELECT amount_idr,status FROM book_loss_compensations WHERE loan_id=?",
    (original_id,)).fetchone() == (150000,"waived")
assert DB.execute("SELECT status FROM loan_requests WHERE id=?",(original_id,)).fetchone()[0] == "returned"
print("OK: migration 0028 has no retroactive charges and refuses unverified cash loss settlement")
