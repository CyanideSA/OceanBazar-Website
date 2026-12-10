-- Admin-editable OB Points earn/redeem numeric rules (formula unchanged).
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "ob_points_rules" JSONB;
