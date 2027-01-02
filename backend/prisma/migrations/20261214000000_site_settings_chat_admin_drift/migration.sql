-- Additive drift fix: columns declared in schema.prisma but missing from some DBs.
-- Idempotent — safe on Contabo / environments that already have these columns.

ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "threads_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "contact_address" TEXT,
  ADD COLUMN IF NOT EXISTS "business_inquiry_email" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "legal_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "trade_license_no" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "tin_number" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "registered_address" TEXT,
  ADD COLUMN IF NOT EXISTS "management_details" TEXT,
  ADD COLUMN IF NOT EXISTS "company_vision" TEXT,
  ADD COLUMN IF NOT EXISTS "leadership_intro" TEXT,
  ADD COLUMN IF NOT EXISTS "leadership_team" JSONB,
  ADD COLUMN IF NOT EXISTS "page_content" JSONB,
  ADD COLUMN IF NOT EXISTS "storefront_popups" JSONB,
  ADD COLUMN IF NOT EXISTS "frequently_searched" JSONB,
  ADD COLUMN IF NOT EXISTS "homepage_edits" JSONB,
  ADD COLUMN IF NOT EXISTS "app_download" JSONB,
  ADD COLUMN IF NOT EXISTS "default_hero_animation" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "ob_points_rules" JSONB,
  ADD COLUMN IF NOT EXISTS "trust_badge_catalog" JSONB;

ALTER TABLE "chat_sessions"
  ADD COLUMN IF NOT EXISTS "agent_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "agent_claimed_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "customer_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "customer_issue" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "customer_email" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "customer_phone" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "customer_form" JSONB;

ALTER TABLE "admin_users"
  ADD COLUMN IF NOT EXISTS "chat_greeting" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "must_reset_two_fa" BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO "site_settings" ("id", "updated_at")
VALUES ('default', NOW())
ON CONFLICT ("id") DO NOTHING;
