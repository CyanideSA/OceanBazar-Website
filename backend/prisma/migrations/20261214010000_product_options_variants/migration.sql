-- Additive: multi-option variants foundation

CREATE TABLE IF NOT EXISTS "product_options" (
  "id" VARCHAR(32) PRIMARY KEY,
  "product_id" CHAR(8) NOT NULL,
  "name_en" VARCHAR(100) NOT NULL,
  "name_bn" VARCHAR(100),
  "kind" VARCHAR(16) NOT NULL DEFAULT 'text',
  "sort_order" INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "product_options_product_id_idx" ON "product_options" ("product_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_options_product_id_fkey'
  ) THEN
    ALTER TABLE "product_options"
      ADD CONSTRAINT "product_options_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "product_option_values" (
  "id" VARCHAR(32) PRIMARY KEY,
  "option_id" VARCHAR(32) NOT NULL,
  "value_en" VARCHAR(100) NOT NULL,
  "value_bn" VARCHAR(100),
  "hex" VARCHAR(9),
  "asset_ids" JSONB,
  "sort_order" INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "product_option_values_option_id_idx" ON "product_option_values" ("option_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_option_values_option_id_fkey'
  ) THEN
    ALTER TABLE "product_option_values"
      ADD CONSTRAINT "product_option_values_option_id_fkey"
      FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "product_variants"
  ADD COLUMN IF NOT EXISTS "compare_at_price" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "option_value_ids" JSONB,
  ADD COLUMN IF NOT EXISTS "asset_ids" JSONB;
