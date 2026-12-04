-- Legacy repair marker retained for compatibility with existing migration history.
-- Migration 0002 already adds books.cover_url. Repeating ALTER TABLE would fail.
-- Existing D1 instances that already applied 0003 are unaffected by this file.
SELECT 1;
