-- Human-friendly, sequential slip numbers shown to customers and pharmacy staff.
-- Existing slips are numbered automatically; new uploads continue from the last number.
ALTER TABLE prescriptions
  ADD COLUMN IF NOT EXISTS slip_number serial NOT NULL UNIQUE;
