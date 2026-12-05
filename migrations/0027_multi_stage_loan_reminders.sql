-- Allow a reminder at H-3 and a separate reminder at H-1 for 5-7 day loans.
-- Additive migration: previous loan_reminders rows and user notifications are kept.
CREATE TABLE IF NOT EXISTS loan_reminder_steps (
  loan_id INTEGER NOT NULL REFERENCES loan_requests(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK(stage IN ('H3','H1','H6')),
  created_at INTEGER NOT NULL,
  email_sent_at INTEGER,
  email_attempted_at INTEGER,
  email_attempts INTEGER NOT NULL DEFAULT 0 CHECK(email_attempts >= 0),
  PRIMARY KEY (loan_id,stage)
);
CREATE INDEX IF NOT EXISTS idx_loan_reminder_steps_pending
  ON loan_reminder_steps(email_sent_at,email_attempted_at);

-- Preserve previously recorded/sent reminders so the new scheduler doesn't
-- send the same stage again. Legacy 4-day H-2 reminders count as the old final
-- reminder, rather than generating a surprise new H-1 email after deployment.
INSERT OR IGNORE INTO loan_reminder_steps
 (loan_id,stage,created_at,email_sent_at,email_attempted_at,email_attempts)
SELECT r.loan_id,
  CASE WHEN r.reminder_days=3 THEN 'H3'
       WHEN l.duration_days=1 THEN 'H6'
       ELSE 'H1' END,
  r.created_at,r.email_sent_at,r.email_attempted_at,r.email_attempts
FROM loan_reminders r
JOIN loan_requests l ON l.id=r.loan_id;
