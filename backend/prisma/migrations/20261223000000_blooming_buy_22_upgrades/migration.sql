-- Blooming Buy 22-Feature Master Upgrade (100% Strictly Additive / Non-Destructive)
-- Safe for `prisma migrate deploy` on live Contabo production PostgreSQL 16.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Add Moderator role to AdminRole enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'AdminRole' AND e.enumlabel = 'moderator'
  ) THEN
    ALTER TYPE "AdminRole" ADD VALUE 'moderator';
  END IF;
END $$;

-- 2. Product Cost Price, Low Stock Threshold & Trigram Indexes
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price DECIMAL(12, 2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS low_stock_threshold INT NOT NULL DEFAULT 10;
ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS cost_price DECIMAL(12, 2);

CREATE INDEX IF NOT EXISTS idx_products_title_bn_trgm ON products USING gin (title_bn gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_brand_trgm ON products USING gin (brand gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_sku_trgm ON products USING gin (sku gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_tags_name_en_trgm ON tags USING gin (name_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_tags_name_bn_trgm ON tags USING gin (name_bn gin_trgm_ops);

-- 3. Order Profit Costing, Internal Notes, Source & 30-Day Soft Delete Trash
ALTER TABLE orders ADD COLUMN IF NOT EXISTS packaging_cost DECIMAL(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_cost DECIMAL(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_fee DECIMAL(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS internal_notes TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(64);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'storefront';
CREATE INDEX IF NOT EXISTS idx_orders_deleted_at ON orders (deleted_at);
CREATE INDEX IF NOT EXISTS idx_orders_source ON orders (source);

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS unit_cost DECIMAL(12, 2);

-- 4. Review Moderation Admin Replies
ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS admin_reply TEXT;
ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS admin_reply_at TIMESTAMPTZ;
ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS admin_reply_by VARCHAR(100);

-- 5. Per-User Coupon Usage Cap
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_uses_per_user INT;

-- 6. Central Growth/Ops JSONB Config on site_settings (Telegram, BD SMS, Pixels/CAPI/GA4, Fraud Caps, Default Costs)
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS growth_ops_config JSONB;

-- 7. Banglish & Multilingual Search Synonyms Table
CREATE TABLE IF NOT EXISTS search_synonyms (
  id          VARCHAR(32) PRIMARY KEY,
  term        VARCHAR(120) NOT NULL UNIQUE,
  synonyms    TEXT[] NOT NULL DEFAULT '{}',
  locale      VARCHAR(16) NOT NULL DEFAULT 'banglish',
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_search_synonyms_active ON search_synonyms (active);

-- 8. Incomplete / Abandoned Checkout Capture Table
CREATE TABLE IF NOT EXISTS incomplete_orders (
  id                 VARCHAR(36) PRIMARY KEY,
  session_id         VARCHAR(128),
  phone              VARCHAR(32) NOT NULL,
  customer_name      VARCHAR(255),
  email              VARCHAR(255),
  address            TEXT,
  district           VARCHAR(100),
  thana              VARCHAR(120),
  items              JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal           DECIMAL(12, 2) NOT NULL DEFAULT 0,
  source             VARCHAR(32) NOT NULL DEFAULT 'storefront',
  landing_page_slug  VARCHAR(160),
  status             VARCHAR(24) NOT NULL DEFAULT 'new',
  converted_order_id CHAR(8),
  staff_note         TEXT,
  ip_address         VARCHAR(64),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_incomplete_orders_phone ON incomplete_orders (phone);
CREATE INDEX IF NOT EXISTS idx_incomplete_orders_status_updated ON incomplete_orders (status, updated_at DESC);

-- 9. Fake Order Protection — Blocked Phone Numbers
CREATE TABLE IF NOT EXISTS blocked_phones (
  id         VARCHAR(36) PRIMARY KEY,
  phone      VARCHAR(32) NOT NULL UNIQUE,
  reason     TEXT,
  blocked_by VARCHAR(100),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_blocked_phones_active ON blocked_phones (active);

-- 10. Business Expenses Ledger (Automated Net P&L)
CREATE TABLE IF NOT EXISTS business_expenses (
  id          VARCHAR(36) PRIMARY KEY,
  date        DATE NOT NULL,
  category    VARCHAR(40) NOT NULL,
  title       VARCHAR(255) NOT NULL,
  amount      DECIMAL(12, 2) NOT NULL,
  note        TEXT,
  receipt_url VARCHAR(500),
  created_by  VARCHAR(100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_business_expenses_date ON business_expenses (date DESC);
CREATE INDEX IF NOT EXISTS idx_business_expenses_category ON business_expenses (category);

-- 11. No-Code Single-Product Landing Page Builder
CREATE TABLE IF NOT EXISTS landing_pages (
  id             VARCHAR(36) PRIMARY KEY,
  slug           VARCHAR(160) NOT NULL UNIQUE,
  product_id     CHAR(8) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  title_en       VARCHAR(255) NOT NULL,
  title_bn       VARCHAR(255),
  subtitle_en    TEXT,
  subtitle_bn    TEXT,
  status         VARCHAR(20) NOT NULL DEFAULT 'draft',
  theme_config   JSONB NOT NULL DEFAULT '{}'::jsonb,
  modules_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  meta_pixel_id  VARCHAR(64),
  views          INT NOT NULL DEFAULT 0,
  orders_count   INT NOT NULL DEFAULT 0,
  created_by     VARCHAR(100),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_landing_pages_status ON landing_pages (status);
CREATE INDEX IF NOT EXISTS idx_landing_pages_product ON landing_pages (product_id);

-- 12. Curated Multi-Product Ads Pages
CREATE TABLE IF NOT EXISTS ads_pages (
  id            VARCHAR(36) PRIMARY KEY,
  slug          VARCHAR(160) NOT NULL UNIQUE,
  title_en      VARCHAR(255) NOT NULL,
  title_bn      VARCHAR(255),
  subtitle_en   TEXT,
  subtitle_bn   TEXT,
  banner_url    VARCHAR(500),
  category_id   CHAR(8),
  product_ids   JSONB NOT NULL DEFAULT '[]'::jsonb,
  meta_pixel_id VARCHAR(64),
  utm_defaults  JSONB NOT NULL DEFAULT '{}'::jsonb,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  views         INT NOT NULL DEFAULT 0,
  created_by    VARCHAR(100),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ads_pages_active ON ads_pages (active);

-- 13. URL Redirects (SEO & Migration Protection)
CREATE TABLE IF NOT EXISTS url_redirects (
  id          VARCHAR(36) PRIMARY KEY,
  from_path   VARCHAR(500) NOT NULL UNIQUE,
  to_path     VARCHAR(500) NOT NULL,
  status_code INT NOT NULL DEFAULT 301,
  hits        INT NOT NULL DEFAULT 0,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_url_redirects_active ON url_redirects (active);
