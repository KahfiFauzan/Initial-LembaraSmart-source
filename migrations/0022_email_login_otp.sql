-- Optional email OTP as the second factor for password-based sign-in.
-- Never store the plaintext six-digit code. Google OAuth sessions are separate.
-- This migration preserves existing users, sessions, loans and roles.
CREATE TABLE IF NOT EXISTS email_login_otps (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
  last_sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_login_otp_expiry ON email_login_otps(expires_at);
