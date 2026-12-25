-- Storefront search analytics + homepage CMS fields managed from Admin CRM.

CREATE TABLE IF NOT EXISTS "search_logs" (
    "id"            VARCHAR(64)    NOT NULL,
    "query"         VARCHAR(200)   NOT NULL,
    "user_id"       VARCHAR(64),
    "visitor_id"    VARCHAR(128),
    "result_count"  INTEGER        NOT NULL DEFAULT 0,
    "locale"        VARCHAR(8),
    "source"        VARCHAR(32),
    "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT "search_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "search_logs_created_at_idx" ON "search_logs" ("created_at");
CREATE INDEX IF NOT EXISTS "search_logs_query_idx" ON "search_logs" ("query");

ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "frequently_searched" JSONB;
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "homepage_edits" JSONB;
