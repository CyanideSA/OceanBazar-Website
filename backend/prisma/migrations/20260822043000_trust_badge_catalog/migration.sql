-- AlterTable
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "trust_badge_catalog" JSONB;
