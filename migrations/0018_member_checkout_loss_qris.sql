-- Member-card checkout, lost-book replacement and static QRIS reconciliation.
-- All historical loans, physical-copy IDs, owners and seeded users remain intact.
-- Existing status CHECK stays unchanged: a lost item remains an active loan
-- until a genuine replacement is verified and received by staff.
CREATE TABLE IF NOT EXISTS book_loss_cases (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 loan_id INTEGER NOT NULL UNIQUE REFERENCES loan_requests(id) ON DELETE RESTRICT,
 book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
 old_copy_id INTEGER NOT NULL REFERENCES book_copies(id) ON DELETE RESTRICT,
 old_copy_code TEXT NOT NULL,
 old_isbn TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'reported' CHECK(status IN ('reported','replaced')),
 reported_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 reported_at INTEGER NOT NULL,
 replacement_copy_id INTEGER UNIQUE REFERENCES book_copies(id) ON DELETE RESTRICT,
 replacement_copy_code TEXT UNIQUE,
 replacement_isbn TEXT,
 replacement_store TEXT,
 purchase_receipt_number TEXT,
 condition_note TEXT NOT NULL DEFAULT '' CHECK(length(condition_note)<=500),
 original_verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_book_loss_cases_status ON book_loss_cases(status,reported_at DESC);

-- Members may report a payment, but only an authorized staff member can
-- reconcile it against actual merchant settlement. Every claim is auditable.
CREATE TABLE IF NOT EXISTS fine_payment_claims (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 loan_id INTEGER NOT NULL REFERENCES loan_requests(id) ON DELETE RESTRICT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 claimed_idr INTEGER NOT NULL CHECK(claimed_idr>0 AND claimed_idr<=100000000),
 reference TEXT NOT NULL CHECK(length(reference) BETWEEN 4 AND 120),
 submitted_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','verified','rejected')),
 reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 reviewed_at INTEGER,
 review_note TEXT NOT NULL DEFAULT '' CHECK(length(review_note)<=300)
);
CREATE INDEX IF NOT EXISTS idx_fine_payment_claims_loan ON fine_payment_claims(loan_id,status,submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_fine_payment_claims_user ON fine_payment_claims(user_id,submitted_at DESC);

-- Uploading a static QRIS image is an Owner-only setting. No API keys nor
-- settlement credentials are stored here; QRIS MPM static has no invoice sum.
CREATE TABLE IF NOT EXISTS library_payment_settings (
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 qris_image_data_url TEXT,
 uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 updated_at INTEGER
);
INSERT OR IGNORE INTO library_payment_settings(slot) VALUES(1);
