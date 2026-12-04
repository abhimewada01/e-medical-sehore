-- Store customer-provided UPI proof and review metadata on the order.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_proof_key text,
  ADD COLUMN IF NOT EXISTS payment_proof_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_review_note text;
