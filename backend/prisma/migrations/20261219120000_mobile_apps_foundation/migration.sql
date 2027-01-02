-- Blooming Buy Mobile Apps Foundation (additive migration — safe for prisma migrate deploy).
-- Tables: mobile_device_tokens, mobile_app_releases.

CREATE TABLE IF NOT EXISTS "mobile_device_tokens" (
    "id" VARCHAR(32) NOT NULL,
    "user_id" CHAR(8),
    "admin_id" INTEGER,
    "app" VARCHAR(16) NOT NULL DEFAULT 'store',
    "platform" VARCHAR(16) NOT NULL DEFAULT 'android',
    "fcm_token" VARCHAR(512) NOT NULL,
    "device_id" VARCHAR(128),
    "locale" VARCHAR(8) NOT NULL DEFAULT 'en',
    "app_version" VARCHAR(32),
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "mobile_device_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mobile_device_tokens_fcm_token_key" ON "mobile_device_tokens"("fcm_token");
CREATE INDEX IF NOT EXISTS "idx_mobile_tokens_user_app" ON "mobile_device_tokens"("user_id", "app");
CREATE INDEX IF NOT EXISTS "idx_mobile_tokens_admin_app" ON "mobile_device_tokens"("admin_id", "app");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mobile_device_tokens_user_id_fkey') THEN
    ALTER TABLE "mobile_device_tokens"
      ADD CONSTRAINT "mobile_device_tokens_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mobile_device_tokens_admin_id_fkey') THEN
    ALTER TABLE "mobile_device_tokens"
      ADD CONSTRAINT "mobile_device_tokens_admin_id_fkey"
      FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "mobile_app_releases" (
    "id" VARCHAR(32) NOT NULL,
    "app" VARCHAR(16) NOT NULL,
    "runtime_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "ota_version" VARCHAR(64) NOT NULL DEFAULT '1.0.0-ota.0',
    "min_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "latest_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "force_update" BOOLEAN NOT NULL DEFAULT false,
    "release_notes_en" TEXT,
    "release_notes_bn" TEXT,
    "bundle_url" VARCHAR(500),
    "play_store_url" VARCHAR(500),
    "app_store_url" VARCHAR(500),
    "checksum" VARCHAR(128),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "mobile_app_releases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mobile_app_releases_app_key" ON "mobile_app_releases"("app");

-- Seed initial rows idempotently for Store and Admin CRM apps
INSERT INTO "mobile_app_releases" (
  "id", "app", "runtime_version", "ota_version", "min_version", "latest_version",
  "force_update", "release_notes_en", "release_notes_bn", "play_store_url"
)
VALUES
  (
    'mob_store_default', 'store', '1.0.0', '1.0.0-ota.1', '1.0.0', '1.0.0',
    false,
    'Welcome to Blooming Buy! Enjoy fast Cash on Delivery shopping, Bloom Points, and Blooming Blog.',
    'ব্লুমিং বাই অ্যাপে স্বাগতম! দ্রুত ক্যাশ অন ডেলিভারি শপিং, ব্লুম পয়েন্ট এবং ব্লুমিং ব্লগ উপভোগ করুন।',
    'https://play.google.com/store/apps/details?id=com.bloomingbuy.store'
  ),
  (
    'mob_admin_default', 'admin', '1.0.0', '1.0.0-ota.1', '1.0.0', '1.0.0',
    false,
    'Blooming Buy Admin CRM Pocket Command Center — live orders, courier booking, live chat, and catalog.',
    'ব্লুমিং বাই অ্যাডমিন সিআরএম — লাইভ অর্ডার, কুরিয়ার বুকিং, লাইভ চ্যাট এবং ক্যাটালগ ম্যানেজমেন্ট।',
    'https://play.google.com/store/apps/details?id=com.bloomingbuy.admin'
  )
ON CONFLICT ("app") DO NOTHING;
