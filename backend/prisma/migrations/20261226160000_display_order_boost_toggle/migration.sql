-- Additive migration: global toggle for storefront randomized display order counts (social proof)
ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "use_display_order_boost" BOOLEAN NOT NULL DEFAULT true;
