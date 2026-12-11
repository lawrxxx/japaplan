-- JapaPlan migration 0003: multi-provider shared payment records (Paystack + Bachs)
-- Additive and non-destructive: preserves all existing verified Bachs purchases untouched.

-- Expand payment_status to support full provider-neutral lifecycle while preserving existing 'verified' records.
ALTER TABLE purchases
  DROP CONSTRAINT IF EXISTS purchases_payment_status_check;

ALTER TABLE purchases
  ADD CONSTRAINT purchases_payment_status_check
  CHECK (payment_status IN ('initiated', 'pending', 'verified', 'failed', 'expired', 'cancelled', 'underpaid', 'refunded'));

-- Constrain payment_provider to supported providers.
ALTER TABLE purchases
  DROP CONSTRAINT IF EXISTS purchases_payment_provider_check;

ALTER TABLE purchases
  ADD CONSTRAINT purchases_payment_provider_check
  CHECK (payment_provider IN ('paystack', 'bachs'));

-- Keep provider-specific details separate from shared purchase columns, and track idempotency + confirmation cleanly.
ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS provider_metadata JSONB;

CREATE INDEX IF NOT EXISTS idx_purchases_provider_created_at
  ON purchases (payment_provider, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_idempotency_key
  ON purchases (idempotency_key)
  WHERE idempotency_key IS NOT NULL;
