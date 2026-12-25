-- Additive migration: global storefront toggle for Product Reviews & Ratings (OFF by default)
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS show_product_reviews BOOLEAN NOT NULL DEFAULT false;
