-- JapaPlan migration 0004: Mainnet multi-chain crypto payments (Ethereum, Solana, Base, BNB Chain)
-- Additive and non-destructive: preserves all existing contacts, assessments, reports,
-- and verified Paystack / Bachs purchases untouched.

-- 1. Extend shared purchases table to include 'crypto' provider and full payment status lifecycle
ALTER TABLE purchases
  DROP CONSTRAINT IF EXISTS purchases_payment_provider_check;

ALTER TABLE purchases
  ADD CONSTRAINT purchases_payment_provider_check
  CHECK (payment_provider IN ('paystack', 'bachs', 'crypto'));

ALTER TABLE purchases
  DROP CONSTRAINT IF EXISTS purchases_payment_status_check;

ALTER TABLE purchases
  ADD CONSTRAINT purchases_payment_status_check
  CHECK (
    payment_status IN (
      'initiated',
      'pending',
      'verified',
      'failed',
      'expired',
      'cancelled',
      'underpaid',
      'overpaid',
      'manual_review',
      'refunded'
    )
  );

-- 2. Protected activation & emergency kill-switch singleton
CREATE TABLE IF NOT EXISTS crypto_system_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  global_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  owner_compliance_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  owner_compliance_note TEXT NOT NULL DEFAULT 'Owner confirmed business and regulatory approvals were obtained prior to mainnet activation.',
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO crypto_system_settings (id, global_enabled, owner_compliance_confirmed)
VALUES ('default', FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3. Approved mainnet network configuration (strictly 4 mainnet networks; public addresses only, never private keys)
CREATE TABLE IF NOT EXISTS crypto_network_config (
  network TEXT PRIMARY KEY CHECK (network IN ('ethereum', 'solana', 'base', 'bnb')),
  chain_id_or_cluster TEXT NOT NULL,
  receiving_address TEXT NOT NULL DEFAULT '',
  rpc_configuration_reference TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  confirmation_threshold INTEGER NOT NULL CHECK (confirmation_threshold >= 1 AND confirmation_threshold <= 200),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO crypto_network_config (
  network,
  chain_id_or_cluster,
  receiving_address,
  rpc_configuration_reference,
  enabled,
  confirmation_threshold
) VALUES
  ('ethereum', '1', '', 'CRYPTO_RPC_ETHEREUM_URLS', FALSE, 12),
  ('solana', 'mainnet-beta', '', 'CRYPTO_RPC_SOLANA_URLS', FALSE, 1),
  ('base', '8453', '', 'CRYPTO_RPC_BASE_URLS', FALSE, 10),
  ('bnb', '56', '', 'CRYPTO_RPC_BNB_URLS', FALSE, 15)
ON CONFLICT (network) DO NOTHING;

-- 4. Official mainnet token registry (strictly USDC & USDT on the 4 approved networks)
-- Native issuer-verified tokens default enabled=true (still gated by network.enabled and global_enabled).
-- Canonical bridged tokens (Base USDT, BNB USDC, BNB USDT) default enabled=false until explicitly approved by owner.
CREATE TABLE IF NOT EXISTS crypto_token_registry (
  network TEXT NOT NULL REFERENCES crypto_network_config(network) ON DELETE CASCADE,
  token_symbol TEXT NOT NULL CHECK (token_symbol IN ('USDC', 'USDT')),
  token_contract_or_mint TEXT NOT NULL,
  decimals INTEGER NOT NULL CHECK (decimals IN (6, 18)),
  token_standard TEXT NOT NULL CHECK (token_standard IN ('ERC-20', 'SPL', 'BEP-20')),
  issuer_status TEXT NOT NULL CHECK (issuer_status IN ('native_issuer_verified', 'bridged_requires_owner_approval')),
  is_bridged BOOLEAN NOT NULL DEFAULT FALSE,
  verification_source TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (network, token_symbol)
);

INSERT INTO crypto_token_registry (
  network,
  token_symbol,
  token_contract_or_mint,
  decimals,
  token_standard,
  issuer_status,
  is_bridged,
  verification_source,
  enabled
) VALUES
  (
    'ethereum',
    'USDC',
    '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    6,
    'ERC-20',
    'native_issuer_verified',
    FALSE,
    'https://developers.circle.com/stablecoins/usdc-contract-addresses',
    TRUE
  ),
  (
    'ethereum',
    'USDT',
    '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    6,
    'ERC-20',
    'native_issuer_verified',
    FALSE,
    'https://tether.to/en/supported-protocols/',
    TRUE
  ),
  (
    'solana',
    'USDC',
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    6,
    'SPL',
    'native_issuer_verified',
    FALSE,
    'https://developers.circle.com/stablecoins/usdc-contract-addresses',
    TRUE
  ),
  (
    'solana',
    'USDT',
    'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    6,
    'SPL',
    'native_issuer_verified',
    FALSE,
    'https://tether.to/en/supported-protocols/',
    TRUE
  ),
  (
    'base',
    'USDC',
    '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    6,
    'ERC-20',
    'native_issuer_verified',
    FALSE,
    'https://docs.base.org/base-chain/network-information/ecosystem-bridges',
    TRUE
  ),
  (
    'base',
    'USDT',
    '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
    6,
    'ERC-20',
    'bridged_requires_owner_approval',
    TRUE,
    'https://basescan.org/token/0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2 (Canonical Base Bridged USDT; not natively issued by Tether)',
    FALSE
  ),
  (
    'bnb',
    'USDC',
    '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    18,
    'BEP-20',
    'bridged_requires_owner_approval',
    TRUE,
    'https://bscscan.com/token/0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d (Binance-Peg USD Coin, 18 decimals; not natively issued by Circle)',
    FALSE
  ),
  (
    'bnb',
    'USDT',
    '0x55d398326f99059fF775485246999027B3197955',
    18,
    'BEP-20',
    'bridged_requires_owner_approval',
    TRUE,
    'https://bscscan.com/address/0x55d398326f99059fF775485246999027B3197955 (Binance-Peg BSC-USD, 18 decimals; Tether supported-protocols lists XAUT on BSC)',
    FALSE
  )
ON CONFLICT (network, token_symbol) DO NOTHING;

-- 5. Crypto payment orders (fixed $2.50 quote locked for 15 minutes; exact integer atomic units as TEXT)
CREATE TABLE IF NOT EXISTS crypto_payment_orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
  report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
  report_token TEXT,
  buyer_email TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'crypto' CHECK (provider = 'crypto'),
  network TEXT NOT NULL REFERENCES crypto_network_config(network),
  chain_id_or_cluster TEXT NOT NULL,
  token_symbol TEXT NOT NULL CHECK (token_symbol IN ('USDC', 'USDT')),
  token_contract_or_mint TEXT NOT NULL,
  token_decimals INTEGER NOT NULL CHECK (token_decimals IN (6, 18)),
  expected_amount_atomic TEXT NOT NULL CHECK (expected_amount_atomic ~ '^[0-9]+$'),
  expected_amount_display TEXT NOT NULL DEFAULT '2.50',
  expected_currency TEXT NOT NULL DEFAULT 'USD',
  receiving_address TEXT NOT NULL,
  unique_reference TEXT NOT NULL UNIQUE,
  solana_reference_pubkey TEXT UNIQUE,
  quote_expires_at TIMESTAMPTZ NOT NULL,
  transaction_hash TEXT,
  sender_address TEXT,
  received_amount_atomic TEXT CHECK (received_amount_atomic IS NULL OR received_amount_atomic ~ '^[0-9]+$'),
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK (
    payment_status IN (
      'created',
      'awaiting_payment',
      'detecting',
      'confirming',
      'verified',
      'expired',
      'underpaid',
      'overpaid',
      'failed',
      'manual_review',
      'refunded'
    )
  ),
  confirmation_status TEXT NOT NULL DEFAULT 'unconfirmed',
  confirmations INTEGER NOT NULL DEFAULT 0,
  required_confirmations INTEGER NOT NULL DEFAULT 1,
  status_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crypto_orders_status_expires
  ON crypto_payment_orders (payment_status, quote_expires_at);
CREATE INDEX IF NOT EXISTS idx_crypto_orders_network_token_status
  ON crypto_payment_orders (network, token_symbol, payment_status);
CREATE INDEX IF NOT EXISTS idx_crypto_orders_buyer_email
  ON crypto_payment_orders (buyer_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crypto_orders_report_token
  ON crypto_payment_orders (report_token) WHERE report_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_crypto_orders_tx_hash
  ON crypto_payment_orders (network, transaction_hash) WHERE transaction_hash IS NOT NULL;

-- 6. Verified/observed on-chain transactions with strict global replay protection (UNIQUE network + tx hash)
CREATE TABLE IF NOT EXISTS crypto_payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES crypto_payment_orders(id) ON DELETE SET NULL,
  network TEXT NOT NULL REFERENCES crypto_network_config(network),
  transaction_hash_or_signature TEXT NOT NULL,
  token_contract_or_mint TEXT NOT NULL,
  sender_address TEXT,
  recipient_address TEXT NOT NULL,
  amount_atomic TEXT NOT NULL CHECK (amount_atomic ~ '^[0-9]+$'),
  confirmation_status TEXT NOT NULL,
  verification_result TEXT NOT NULL,
  raw_verification_metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_crypto_tx_network_hash UNIQUE (network, transaction_hash_or_signature)
);

CREATE INDEX IF NOT EXISTS idx_crypto_tx_order_id
  ON crypto_payment_transactions (order_id, created_at DESC);

-- 7. Admin audit trail for all crypto configuration changes and manual payment resolutions
CREATE TABLE IF NOT EXISTS crypto_admin_audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  previous_value JSONB,
  new_value JSONB,
  note TEXT,
  actor TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crypto_audit_created_at
  ON crypto_admin_audit_logs (created_at DESC);
