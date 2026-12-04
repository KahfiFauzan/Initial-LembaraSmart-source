-- Owner-owned static QRIS raw text, extracted locally from their uploaded QR photo.
-- No merchant key / account password is stored; never add real QRIS payload to Git.
ALTER TABLE library_payment_settings ADD COLUMN static_qris_payload TEXT
  CHECK(static_qris_payload IS NULL OR length(static_qris_payload) BETWEEN 40 AND 1800);
-- Existing static QRIS pictures are preserved. Owner can reupload once to
-- extract the payload and enable an amount-prefilled, UNVERIFIED test preview.
