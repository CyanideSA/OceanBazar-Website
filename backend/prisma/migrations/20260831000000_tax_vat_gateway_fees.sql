-- OceanBazar Bangladesh tax / VAT / SSLCommerz fee foundation (Node/Prisma stack).
-- Rates are configuration-driven. Seed preserves CURRENT customer totals (exclusive 5% VAT).
-- SSLCommerz 2.5% is a merchant expense — not added to customer checkout by default.
-- Accountant must confirm applicable NBR treatment (online retail may be 7.5%/15%/exempt cases).

CREATE TABLE IF NOT EXISTS tax_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(50) UNIQUE NOT NULL,
  name        VARCHAR(150) NOT NULL,
  description TEXT,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tax_rules (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_category_id           UUID NOT NULL REFERENCES tax_categories(id),
  name                      VARCHAR(150) NOT NULL,
  tax_type                  VARCHAR(50) NOT NULL DEFAULT 'VAT',
  vat_rate                  NUMERIC(7,4) NOT NULL DEFAULT 0,
  supplementary_duty_rate   NUMERIC(7,4) NOT NULL DEFAULT 0,
  other_tax_rate            NUMERIC(7,4) NOT NULL DEFAULT 0,
  price_inclusive           BOOLEAN NOT NULL DEFAULT FALSE,
  input_tax_credit_allowed  BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from            DATE NOT NULL,
  effective_to              DATE NULL,
  priority                  INTEGER NOT NULL DEFAULT 0,
  active                    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tax_rules_valid_rates CHECK (
    vat_rate >= 0 AND supplementary_duty_rate >= 0 AND other_tax_rate >= 0
  )
);

CREATE INDEX IF NOT EXISTS idx_tax_rules_category_dates
  ON tax_rules (tax_category_id, effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_tax_rules_active ON tax_rules (active);

CREATE TABLE IF NOT EXISTS gateway_fee_rules (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider       VARCHAR(50) NOT NULL,
  fee_type       VARCHAR(30) NOT NULL DEFAULT 'PERCENTAGE',
  fee_rate       NUMERIC(7,4) NOT NULL,
  fixed_fee      NUMERIC(19,4) NOT NULL DEFAULT 0,
  currency       CHAR(3) NOT NULL DEFAULT 'BDT',
  effective_from DATE NOT NULL,
  effective_to   DATE NULL,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gateway_fee_provider ON gateway_fee_rules (provider, active);

-- Seed tax categories
INSERT INTO tax_categories (id, code, name, description)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'STANDARD', 'Standard VAT', 'Default OceanBazar taxable goods'),
  ('22222222-2222-2222-2222-222222222222', 'ZERO_RATED', 'Zero-rated', '0% VAT'),
  ('33333333-3333-3333-3333-333333333333', 'EXEMPT', 'Exempt', 'VAT-exempt supplies')
ON CONFLICT (code) DO NOTHING;

-- Preserve live checkout math: exclusive 5% (existing GST_RATE). Do NOT switch to 15% inclusive without accountant sign-off.
INSERT INTO tax_rules (
  id, tax_category_id, name, tax_type, vat_rate, price_inclusive,
  effective_from, priority, active
)
SELECT
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  c.id,
  'OceanBazar standard exclusive VAT (legacy parity)',
  'VAT',
  5.0000,
  FALSE,
  DATE '2024-01-01',
  100,
  TRUE
FROM tax_categories c
WHERE c.code = 'STANDARD'
ON CONFLICT (id) DO NOTHING;

INSERT INTO gateway_fee_rules (
  id, provider, fee_type, fee_rate, fixed_fee, currency, effective_from, active
)
VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'SSLCommerz',
  'PERCENTAGE',
  2.5000,
  0,
  'BDT',
  DATE '2024-01-01',
  TRUE
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS tax_calculation_version VARCHAR(50),
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS payment_processing_fee_amount NUMERIC(19,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_fee_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_settlement_amount NUMERIC(19,4);

ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS gateway_fee_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_fee_amount NUMERIC(19,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS settlement_amount NUMERIC(19,4);
