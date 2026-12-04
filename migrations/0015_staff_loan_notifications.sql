-- Permit one notification per recipient per loan/kind. Previous schema incorrectly
-- restricted a single loan event to one user, preventing staff fan-out.
CREATE TABLE user_notifications_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  loan_id INTEGER REFERENCES loan_requests(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  UNIQUE(user_id, loan_id, kind)
);
INSERT INTO user_notifications_new(id,user_id,loan_id,kind,title,body,created_at,read_at)
SELECT id,user_id,loan_id,kind,title,body,created_at,read_at FROM user_notifications;
DROP TABLE user_notifications;
ALTER TABLE user_notifications_new RENAME TO user_notifications;
CREATE INDEX idx_notifications_user ON user_notifications(user_id,created_at DESC);

-- Backfill existing pending applications for currently activated staff.
-- Account-demo credentials never receive privileged notifications.
INSERT OR IGNORE INTO user_notifications(user_id,loan_id,kind,title,body,created_at)
SELECT staff.id, loan.id, 'staff-loan-request',
       'Pengajuan peminjaman baru',
       borrower.display_name || ' mengajukan "' || book.title || '" selama ' ||
       loan.duration_days || ' hari. Periksa menu Sirkulasi.',
       CAST(strftime('%s','now') AS INTEGER) * 1000
FROM loan_requests loan
JOIN users borrower ON borrower.id=loan.user_id
JOIN books book ON book.id=loan.book_id
CROSS JOIN users staff
LEFT JOIN owner_accounts owner ON owner.user_id=staff.id
WHERE loan.status='pending'
  AND staff.id<>loan.user_id
  AND staff.must_complete_setup=0
  AND (owner.user_id IS NOT NULL OR staff.role='admin')
  AND lower(staff.email) NOT IN ('owner@example.com','admin@example.com','rexxazstore@example.com');
