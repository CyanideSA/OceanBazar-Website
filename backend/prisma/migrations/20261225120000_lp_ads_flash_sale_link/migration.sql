-- Additive migration: link Flash Sales to Landing Pages and Ads Pages
ALTER TABLE landing_pages ADD COLUMN IF NOT EXISTS flash_sale_id VARCHAR(255);
ALTER TABLE ads_pages ADD COLUMN IF NOT EXISTS flash_sale_id VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_landing_pages_flash_sale ON landing_pages (flash_sale_id);
CREATE INDEX IF NOT EXISTS idx_ads_pages_flash_sale ON ads_pages (flash_sale_id);
