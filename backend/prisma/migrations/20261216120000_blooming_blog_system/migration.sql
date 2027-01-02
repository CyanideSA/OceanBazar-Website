-- Blooming Blog publishing system (additive migration — safe for prisma migrate deploy).
-- Tables: blog_groups, blog_posts, blog_post_groups, blog_post_products, blog_comments.

CREATE TABLE IF NOT EXISTS "blog_groups" (
    "id" VARCHAR(32) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name_en" VARCHAR(140) NOT NULL,
    "name_bn" VARCHAR(140),
    "description_en" VARCHAR(400),
    "description_bn" VARCHAR(400),
    "cover_image_url" VARCHAR(500),
    "color" VARCHAR(24) DEFAULT '#4B004B',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "show_on_blog" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blog_groups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "blog_groups_slug_key" ON "blog_groups"("slug");
CREATE INDEX IF NOT EXISTS "idx_blog_groups_active_sort" ON "blog_groups"("active", "sort_order");

CREATE TABLE IF NOT EXISTS "blog_posts" (
    "id" VARCHAR(32) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "title_en" VARCHAR(220) NOT NULL,
    "title_bn" VARCHAR(220),
    "excerpt_en" VARCHAR(500),
    "excerpt_bn" VARCHAR(500),
    "content_json_en" JSONB,
    "content_html_en" TEXT,
    "content_json_bn" JSONB,
    "content_html_bn" TEXT,
    "cover_image_url" VARCHAR(500),
    "show_cover_in_post" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "pin_order" INTEGER NOT NULL DEFAULT 0,
    "show_in_slideshow" BOOLEAN NOT NULL DEFAULT true,
    "comments_enabled" BOOLEAN NOT NULL DEFAULT true,
    "reading_time_min" INTEGER NOT NULL DEFAULT 1,
    "image_count" INTEGER NOT NULL DEFAULT 0,
    "video_count" INTEGER NOT NULL DEFAULT 0,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "author_id" INTEGER,
    "author_name" VARCHAR(120),
    "seo_title" VARCHAR(255),
    "seo_description" VARCHAR(360),
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "blog_posts_slug_key" ON "blog_posts"("slug");
CREATE INDEX IF NOT EXISTS "idx_blog_posts_feed" ON "blog_posts"("status", "is_pinned", "pin_order", "published_at");
CREATE INDEX IF NOT EXISTS "idx_blog_posts_slideshow" ON "blog_posts"("status", "show_in_slideshow", "is_pinned", "pin_order");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_author_id_fkey') THEN
    ALTER TABLE "blog_posts"
      ADD CONSTRAINT "blog_posts_author_id_fkey"
      FOREIGN KEY ("author_id") REFERENCES "admin_users"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "blog_post_groups" (
    "post_id" VARCHAR(32) NOT NULL,
    "group_id" VARCHAR(32) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "blog_post_groups_pkey" PRIMARY KEY ("post_id", "group_id")
);

CREATE INDEX IF NOT EXISTS "idx_blog_post_groups_group" ON "blog_post_groups"("group_id", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_post_groups_post_id_fkey') THEN
    ALTER TABLE "blog_post_groups"
      ADD CONSTRAINT "blog_post_groups_post_id_fkey"
      FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_post_groups_group_id_fkey') THEN
    ALTER TABLE "blog_post_groups"
      ADD CONSTRAINT "blog_post_groups_group_id_fkey"
      FOREIGN KEY ("group_id") REFERENCES "blog_groups"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "blog_post_products" (
    "post_id" VARCHAR(32) NOT NULL,
    "product_id" CHAR(8) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "note_en" VARCHAR(180),
    "note_bn" VARCHAR(180),
    CONSTRAINT "blog_post_products_pkey" PRIMARY KEY ("post_id", "product_id")
);

CREATE INDEX IF NOT EXISTS "idx_blog_post_products_product" ON "blog_post_products"("product_id", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_post_products_post_id_fkey') THEN
    ALTER TABLE "blog_post_products"
      ADD CONSTRAINT "blog_post_products_post_id_fkey"
      FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_post_products_product_id_fkey') THEN
    ALTER TABLE "blog_post_products"
      ADD CONSTRAINT "blog_post_products_product_id_fkey"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "blog_comments" (
    "id" VARCHAR(32) NOT NULL,
    "post_id" VARCHAR(32) NOT NULL,
    "user_id" CHAR(8),
    "admin_id" INTEGER,
    "parent_id" VARCHAR(32),
    "author_name" VARCHAR(120) NOT NULL,
    "is_admin_reply" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'visible',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blog_comments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_blog_comments_post" ON "blog_comments"("post_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_blog_comments_parent" ON "blog_comments"("parent_id");
CREATE INDEX IF NOT EXISTS "idx_blog_comments_user" ON "blog_comments"("user_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_post_id_fkey') THEN
    ALTER TABLE "blog_comments"
      ADD CONSTRAINT "blog_comments_post_id_fkey"
      FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_user_id_fkey') THEN
    ALTER TABLE "blog_comments"
      ADD CONSTRAINT "blog_comments_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_admin_id_fkey') THEN
    ALTER TABLE "blog_comments"
      ADD CONSTRAINT "blog_comments_admin_id_fkey"
      FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_parent_id_fkey') THEN
    ALTER TABLE "blog_comments"
      ADD CONSTRAINT "blog_comments_parent_id_fkey"
      FOREIGN KEY ("parent_id") REFERENCES "blog_comments"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
END $$;
