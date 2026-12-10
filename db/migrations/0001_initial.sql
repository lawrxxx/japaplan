-- JapaPlan initial Neon PostgreSQL schema (migration 0001)
-- Minimal relational structure for contacts, assessments, reports, purchases,
-- email deliveries, marketing consent, and conversion funnel events.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  first_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  whatsapp_number TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT contacts_email_lowercase CHECK (email = LOWER(TRIM(email)))
);

CREATE INDEX IF NOT EXISTS idx_contacts_created_at ON contacts (created_at DESC);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  answers JSONB NOT NULL,
  selected_countries TEXT[] NOT NULL DEFAULT '{}',
  pathway_slug TEXT NOT NULL DEFAULT '',
  calculator JSONB,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessments_contact_id ON assessments (contact_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessments_selected_countries ON assessments USING GIN (selected_countries);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  access_token TEXT NOT NULL UNIQUE,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
  report_type TEXT NOT NULL DEFAULT 'free' CHECK (report_type IN ('free', 'full')),
  free_report_data JSONB NOT NULL,
  full_report_data JSONB,
  generation_status TEXT NOT NULL DEFAULT 'generated' CHECK (generation_status IN ('pending', 'generated', 'failed')),
  unlocked_reference TEXT,
  unlocked_at TIMESTAMPTZ,
  resend_count INTEGER NOT NULL DEFAULT 0,
  viewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_contact_id ON reports (contact_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_unlocked_reference ON reports (unlocked_reference) WHERE unlocked_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
  report_token TEXT,
  payment_provider TEXT NOT NULL DEFAULT 'bachs',
  payment_reference TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL DEFAULT 'bundle',
  buyer_email TEXT,
  amount_ngn INTEGER NOT NULL CHECK (amount_ngn >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'verified', 'failed', 'expired', 'cancelled', 'underpaid')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchases_contact_id ON purchases (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_buyer_email ON purchases (buyer_email);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases (payment_status);

CREATE TABLE IF NOT EXISTS email_deliveries (
  id TEXT PRIMARY KEY,
  contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'whatsapp')),
  resend_email_id TEXT,
  recipient_email TEXT NOT NULL,
  email_type TEXT NOT NULL,
  subject TEXT,
  preview TEXT NOT NULL DEFAULT '',
  delivery_status TEXT NOT NULL
    CHECK (delivery_status IN ('queued', 'accepted', 'sent', 'delivered', 'bounced', 'failed', 'simulated', 'unconfigured')),
  attempt_count INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_deliveries_resend_id ON email_deliveries (resend_email_id) WHERE resend_email_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_email_deliveries_contact_id ON email_deliveries (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_deliveries_report_id ON email_deliveries (report_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_deliveries_created_at ON email_deliveries (created_at DESC);

CREATE TABLE IF NOT EXISTS marketing_consents (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  email_marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  consent_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consent_source TEXT NOT NULL DEFAULT 'assessment_form',
  unsubscribed_email_at TIMESTAMPTZ,
  unsubscribed_whatsapp_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  email TEXT,
  country TEXT,
  reference TEXT,
  amount_ngn INTEGER,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_name ON analytics_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events (created_at DESC);
