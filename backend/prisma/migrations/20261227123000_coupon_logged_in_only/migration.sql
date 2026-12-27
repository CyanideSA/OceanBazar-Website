-- Additive migration: allow coupons to be restricted to logged-in members only (or open to everyone)
ALTER TABLE "coupons"
  ADD COLUMN IF NOT EXISTS "logged_in_only" BOOLEAN NOT NULL DEFAULT false;
