-- Product-linked trust badges (cuid string ids — matches Prisma TrustBadge / ProductTrustBadge).
-- site_settings.trust_badges (service-promise JSON strip) is intentionally not altered.
-- Safe for prisma migrate deploy: CREATE IF NOT EXISTS + additive ALTERs only.

CREATE TABLE IF NOT EXISTS "trust_badges" (
    "id" VARCHAR(32) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name_en" VARCHAR(255) NOT NULL,
    "name_bn" VARCHAR(255) NOT NULL DEFAULT '',
    "description_en" TEXT,
    "description_bn" TEXT,
    "icon_type" VARCHAR(20) NOT NULL DEFAULT 'preset',
    "icon_key" VARCHAR(64) NOT NULL DEFAULT 'ShieldCheck',
    "icon_url" VARCHAR(500),
    "color" VARCHAR(32) NOT NULL DEFAULT '#4B004B',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "show_on_home" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trust_badges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "trust_badges_slug_key" ON "trust_badges"("slug");
CREATE INDEX IF NOT EXISTS "idx_trust_badges_active_sort" ON "trust_badges"("active", "sort_order");

-- If an older integer-id draft of this table exists, add missing columns (never drop).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'trust_badges'
  ) THEN
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "description_en" TEXT;
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "description_bn" TEXT;
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "icon_type" VARCHAR(20) NOT NULL DEFAULT 'preset';
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "icon_key" VARCHAR(64) NOT NULL DEFAULT 'ShieldCheck';
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "icon_url" VARCHAR(500);
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "color" VARCHAR(32) NOT NULL DEFAULT '#4B004B';
    ALTER TABLE "trust_badges" ADD COLUMN IF NOT EXISTS "show_on_home" BOOLEAN NOT NULL DEFAULT true;
    -- Legacy column "icon" → icon_key when empty
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'trust_badges' AND column_name = 'icon'
    ) THEN
      UPDATE "trust_badges"
      SET "icon_key" = COALESCE(NULLIF(btrim("icon_key"), ''), NULLIF(btrim("icon"), ''), 'ShieldCheck')
      WHERE "icon_key" IS NULL OR btrim("icon_key") = '' OR "icon_key" = 'shield';
    END IF;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "product_trust_badges" (
    "product_id" CHAR(8) NOT NULL,
    "badge_id" VARCHAR(32) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "product_trust_badges_pkey" PRIMARY KEY ("product_id", "badge_id")
);

CREATE INDEX IF NOT EXISTS "idx_product_trust_badges_badge" ON "product_trust_badges"("badge_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_trust_badges_product_id_fkey') THEN
    ALTER TABLE "product_trust_badges"
      ADD CONSTRAINT "product_trust_badges_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_trust_badges_badge_id_fkey') THEN
    -- Only add FK when badge_id is text-compatible with trust_badges.id
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'product_trust_badges' AND column_name = 'badge_id'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'trust_badges' AND column_name = 'id'
        AND data_type IN ('character varying', 'text', 'varchar')
    ) THEN
      ALTER TABLE "product_trust_badges"
        ADD CONSTRAINT "product_trust_badges_badge_id_fkey"
        FOREIGN KEY ("badge_id") REFERENCES "trust_badges"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION;
    END IF;
  END IF;
END $$;

-- Legacy catalog JSON → trust_badges (string ids). Skip if already populated.
DO $$
DECLARE
  raw_catalog jsonb;
  elem jsonb;
  ord int := 0;
  new_id text;
  badge_slug text;
  base_slug text;
  suffix int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'site_settings'
      AND column_name = 'trust_badge_catalog'
  ) THEN
    RETURN;
  END IF;

  SELECT trust_badge_catalog INTO raw_catalog FROM site_settings WHERE id = 'default';
  IF raw_catalog IS NULL OR jsonb_typeof(raw_catalog) <> 'array' THEN
    RETURN;
  END IF;

  FOR elem IN SELECT value FROM jsonb_array_elements(raw_catalog)
  LOOP
    BEGIN
      ord := ord + 1;
      badge_slug := NULLIF(btrim(COALESCE(elem->>'slug', '')), '');
      IF badge_slug IS NULL THEN
        badge_slug := 'badge-' || ord::text;
      END IF;
      badge_slug := left(regexp_replace(lower(badge_slug), '[^a-z0-9]+', '-', 'g'), 110);
      badge_slug := trim(both '-' from badge_slug);
      IF badge_slug = '' THEN
        badge_slug := 'badge-' || ord::text;
      END IF;

      base_slug := badge_slug;
      suffix := 2;
      WHILE EXISTS (SELECT 1 FROM trust_badges WHERE slug = badge_slug) LOOP
        badge_slug := left(base_slug, 110) || '-' || suffix::text;
        suffix := suffix + 1;
        EXIT WHEN suffix > 50;
      END LOOP;

      IF EXISTS (SELECT 1 FROM trust_badges WHERE slug = badge_slug) THEN
        CONTINUE;
      END IF;

      new_id := COALESCE(NULLIF(btrim(elem->>'id'), ''), 'tb' || substr(md5(badge_slug || clock_timestamp()::text), 1, 30));

      INSERT INTO trust_badges (
        id, slug, name_en, name_bn, description_en, description_bn,
        icon_type, icon_key, icon_url, color, active, show_on_home, sort_order
      ) VALUES (
        left(new_id, 32),
        badge_slug,
        COALESCE(NULLIF(btrim(elem->>'nameEn'), ''), NULLIF(btrim(elem->>'name'), ''), badge_slug),
        COALESCE(NULLIF(btrim(elem->>'nameBn'), ''), ''),
        NULLIF(btrim(COALESCE(elem->>'descriptionEn', elem->>'description', '')), ''),
        NULLIF(btrim(COALESCE(elem->>'descriptionBn', '')), ''),
        CASE WHEN NULLIF(btrim(elem->>'iconUrl'), '') IS NOT NULL THEN 'upload' ELSE 'preset' END,
        COALESCE(NULLIF(btrim(elem->>'iconKey'), ''), NULLIF(btrim(elem->>'icon'), ''), 'ShieldCheck'),
        NULLIF(btrim(elem->>'iconUrl'), ''),
        COALESCE(NULLIF(btrim(elem->>'color'), ''), '#4B004B'),
        COALESCE((elem->>'active')::boolean, true),
        COALESCE((elem->>'showOnHome')::boolean, true),
        COALESCE((elem->>'sortOrder')::int, ord - 1)
      )
      ON CONFLICT (id) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'trust badge catalog migrate skip: %', SQLERRM;
    END;
  END LOOP;
END $$;
