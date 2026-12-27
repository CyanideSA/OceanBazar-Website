import { Router, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth';
import { generateSlug, isValidEntityId } from '../../utils/hexId';
import { prisma } from '../../lib/prisma';
import {
  buildAutoExcerpt,
  computeBlogStats,
  sanitizeBlogHtml,
  sanitizeCommentBody,
} from '../../lib/blogSanitizer';
import { invalidateCache, invalidateStorefrontCatalogCache } from '../../cache/cacheMiddleware';
import { pingIndexNowForPath } from '../../services/indexNowService';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;
const editors = requireRole('super_admin', 'admin');

function fail(res: Response, err: any, fallback: string) {
  console.error('[admin/blog]', err);
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'A record with that slug already exists' });
    return;
  }
  if (err?.code === 'P2025') {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  if (err?.code === 'P2021') {
    res.status(500).json({ error: 'Blooming Blog tables are missing. Apply migration 20261216120000_blooming_blog_system.' });
    return;
  }
  res.status(500).json({ error: err?.message || fallback });
}

function slugify(raw: string, fallbackPrefix = 'post'): string {
  const s = generateSlug(String(raw || '')).slice(0, 120);
  return s || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

async function uniquePostSlug(base: string, ignoreId?: string): Promise<string> {
  const root = slugify(base, 'post');
  let slug = root;
  let n = 2;
  while (n < 100) {
    const found = await db.blogPost.findUnique({ where: { slug }, select: { id: true } });
    if (!found || found.id === ignoreId) return slug;
    slug = `${root}-${n++}`.slice(0, 155);
  }
  return `${root}-${Date.now().toString(36)}`.slice(0, 155);
}

async function uniqueGroupSlug(base: string, ignoreId?: string): Promise<string> {
  const root = slugify(base, 'group');
  let slug = root;
  let n = 2;
  while (n < 100) {
    const found = await db.blogGroup.findUnique({ where: { slug }, select: { id: true } });
    if (!found || found.id === ignoreId) return slug;
    slug = `${root}-${n++}`.slice(0, 115);
  }
  return `${root}-${Date.now().toString(36)}`.slice(0, 115);
}

function cleanColor(raw: unknown): string {
  const v = String(raw ?? '').trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : '#4B004B';
}

function cleanStatus(raw: unknown): 'draft' | 'published' | 'archived' {
  const v = String(raw ?? 'draft').toLowerCase().trim();
  if (v === 'published' || v === 'archived') return v;
  return 'draft';
}

function primaryProductImage(product: any): string | null {
  const assets = Array.isArray(product?.productAssets) ? product.productAssets : [];
  const sorted = [...assets].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const hit = sorted.find((a) => a?.isPrimary && a?.assetType !== 'video')
    || sorted.find((a) => a?.assetType !== 'video')
    || sorted[0];
  return hit?.url || null;
}

function formatLinkedProduct(link: any) {
  const p = link?.product;
  if (!p) return null;
  const retail = Array.isArray(p.pricing) ? p.pricing.find((pr: any) => pr.customerType === 'retail') || p.pricing[0] : null;
  return {
    id: p.id,
    titleEn: p.titleEn,
    titleBn: p.titleBn,
    sku: p.sku || null,
    status: p.status,
    stock: p.stock ?? 0,
    price: retail?.price != null ? Number(retail.price) : null,
    imageUrl: primaryProductImage(p),
    sortOrder: Number(link.sortOrder ?? 0),
    noteEn: link.noteEn || '',
    noteBn: link.noteBn || '',
  };
}

async function bustBlogCache(includeCatalog = false) {
  try {
    await invalidateCache('bff:blog');
    if (includeCatalog) {
      await invalidateStorefrontCatalogCache();
    }
  } catch { /* non-fatal */ }
  const revalidateUrl = process.env.STOREFRONT_REVALIDATE_URL;
  const revalidateSecret = process.env.REVALIDATE_SECRET;
  if (revalidateUrl && revalidateSecret) {
    fetch(revalidateUrl, {
      method: 'POST',
      headers: { 'x-revalidate-secret': revalidateSecret },
    }).catch(() => {});
  }
}

async function audit(req: Request, action: string, targetType: string, targetId: string, details: Record<string, unknown>) {
  try {
    if (!req.admin?.adminId) return;
    await prisma.auditLog.create({
      data: {
        adminId: req.admin.adminId,
        action,
        targetType,
        targetId,
        details: details as any,
      },
    });
  } catch { /* non-fatal */ }
}

function serializePostListItem(row: any) {
  const groups = (row.groups || [])
    .map((g: any) => g?.group)
    .filter(Boolean)
    .map((g: any) => ({
      id: g.id,
      slug: g.slug,
      nameEn: g.nameEn,
      nameBn: g.nameBn || '',
      color: g.color || '#4B004B',
    }));
  const products = (row.products || []).map(formatLinkedProduct).filter(Boolean);
  return {
    id: row.id,
    slug: row.slug,
    titleEn: row.titleEn,
    titleBn: row.titleBn || '',
    excerptEn: row.excerptEn || '',
    excerptBn: row.excerptBn || '',
    coverImageUrl: row.coverImageUrl || null,
    showCoverInPost: row.showCoverInPost !== false,
    status: row.status,
    isPinned: Boolean(row.isPinned),
    pinOrder: Number(row.pinOrder ?? 0),
    showInSlideshow: row.showInSlideshow !== false,
    commentsEnabled: row.commentsEnabled !== false,
    readingTimeMin: Number(row.readingTimeMin ?? 1),
    imageCount: Number(row.imageCount ?? 0),
    videoCount: Number(row.videoCount ?? 0),
    viewCount: Number(row.viewCount ?? 0),
    authorId: row.authorId ?? null,
    authorName: row.authorName || 'Blooming Buy Editorial',
    seoTitle: row.seoTitle || '',
    seoDescription: row.seoDescription || '',
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    groups,
    groupIds: groups.map((g: any) => g.id),
    products,
    productIds: products.map((p: any) => p.id),
    productCount: row._count?.products ?? products.length,
    commentCount: row._count?.comments ?? 0,
  };
}

// ─── Posts ───────────────────────────────────────────────────────────────────

router.get('/posts', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));
    const status = String(req.query.status || '').trim().toLowerCase();
    const groupId = String(req.query.groupId || '').trim();
    const pinnedOnly = String(req.query.pinned || '') === '1' || String(req.query.pinned || '') === 'true';
    const search = String(req.query.search || '').trim();

    const where: Record<string, unknown> = {};
    if (status && ['draft', 'published', 'archived'].includes(status)) where.status = status;
    if (pinnedOnly) where.isPinned = true;
    if (groupId) where.groups = { some: { groupId } };
    if (search) {
      where.OR = [
        { titleEn: { contains: search, mode: 'insensitive' } },
        { titleBn: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { excerptEn: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, rows, kpiTotal, kpiPublished, kpiDrafts, kpiPinned, kpiGroups, kpiComments] = await Promise.all([
      db.blogPost.count({ where }),
      db.blogPost.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ isPinned: 'desc' }, { pinOrder: 'asc' }, { updatedAt: 'desc' }],
        include: {
          groups: {
            orderBy: { sortOrder: 'asc' },
            include: { group: { select: { id: true, slug: true, nameEn: true, nameBn: true, color: true } } },
          },
          products: {
            orderBy: { sortOrder: 'asc' },
            take: 4,
            include: {
              product: {
                select: {
                  id: true,
                  titleEn: true,
                  titleBn: true,
                  sku: true,
                  status: true,
                  stock: true,
                  productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                  pricing: { take: 2 },
                },
              },
            },
          },
          _count: { select: { products: true, comments: true } },
        },
      }),
      db.blogPost.count(),
      db.blogPost.count({ where: { status: 'published' } }),
      db.blogPost.count({ where: { status: 'draft' } }),
      db.blogPost.count({ where: { isPinned: true } }),
      db.blogGroup.count(),
      db.blogComment.count({ where: { isAdminReply: false } }),
    ]);

    res.json({
      posts: rows.map(serializePostListItem),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      kpis: {
        total: kpiTotal,
        published: kpiPublished,
        drafts: kpiDrafts,
        pinned: kpiPinned,
        groups: kpiGroups,
        comments: kpiComments,
      },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to load blog posts');
  }
});

router.put('/posts/pins/reorder', editors, async (req: Request, res: Response) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((v: unknown) => String(v || '').trim()).filter(Boolean) : [];
    if (!ids.length) {
      res.status(400).json({ error: 'ids must be a non-empty array' });
      return;
    }
    await db.$transaction(
      ids.map((id: string, pinOrder: number) =>
        db.blogPost.update({ where: { id }, data: { isPinned: true, pinOrder } })
      )
    );
    await bustBlogCache(false);
    await audit(req, 'REORDER_PINNED_BLOG_POSTS', 'blog_post', 'pins', { ids });
    res.json({ ok: true, ids });
  } catch (err: any) {
    fail(res, err, 'Failed to reorder pinned posts');
  }
});

router.get('/posts/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const row = await db.blogPost.findUnique({
      where: { id },
      include: {
        groups: {
          orderBy: { sortOrder: 'asc' },
          include: { group: true },
        },
        products: {
          orderBy: { sortOrder: 'asc' },
          include: {
            product: {
              select: {
                id: true,
                titleEn: true,
                titleBn: true,
                sku: true,
                status: true,
                stock: true,
                productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                pricing: { take: 2 },
              },
            },
          },
        },
        _count: { select: { products: true, comments: true } },
      },
    });
    if (!row) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }
    res.json({
      post: {
        ...serializePostListItem(row),
        contentJsonEn: row.contentJsonEn ?? null,
        contentHtmlEn: row.contentHtmlEn || '',
        contentJsonBn: row.contentJsonBn ?? null,
        contentHtmlBn: row.contentHtmlBn || '',
      },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to load blog post');
  }
});

async function resolveAuthorName(req: Request, supplied?: unknown): Promise<string> {
  const manual = String(supplied ?? '').trim();
  if (manual) return manual.slice(0, 120);
  if (req.admin?.adminId) {
    const admin = await prisma.adminUser.findUnique({
      where: { id: req.admin.adminId },
      select: { name: true },
    });
    if (admin?.name) return admin.name.slice(0, 120);
  }
  return 'Blooming Buy Editorial';
}

function normalizeProductLinks(raw: unknown): Array<{ productId: string; noteEn: string | null; noteBn: string | null }> {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Array<{ productId: string; noteEn: string | null; noteBn: string | null }> = [];
  for (const item of raw) {
    const idRaw = typeof item === 'string' ? item : (item as any)?.productId ?? (item as any)?.id;
    const pid = String(idRaw || '').trim().toUpperCase();
    if (!pid || !isValidEntityId(pid) || seen.has(pid)) continue;
    seen.add(pid);
    out.push({
      productId: pid,
      noteEn: typeof item === 'object' && item ? String((item as any).noteEn || '').trim().slice(0, 180) || null : null,
      noteBn: typeof item === 'object' && item ? String((item as any).noteBn || '').trim().slice(0, 180) || null : null,
    });
  }
  return out;
}

router.post('/posts', editors, async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const titleEn = String(body.titleEn ?? '').trim();
    const titleBn = String(body.titleBn ?? '').trim();
    if (!titleEn && !titleBn) {
      res.status(400).json({ error: 'Either titleEn or titleBn is required' });
      return;
    }

    const effectiveTitleEn = (titleEn || titleBn).slice(0, 220);
    const slug = await uniquePostSlug(String(body.slug || titleEn || 'post'));
    const htmlEn = sanitizeBlogHtml(body.contentHtmlEn);
    const htmlBn = sanitizeBlogHtml(body.contentHtmlBn);
    const stats = computeBlogStats(htmlEn, htmlBn);
    const status = cleanStatus(body.status);
    const excerptEn = String(body.excerptEn ?? '').trim().slice(0, 500) || buildAutoExcerpt(htmlEn, 180) || null;
    const excerptBn = String(body.excerptBn ?? '').trim().slice(0, 500) || buildAutoExcerpt(htmlBn, 180) || null;
    const authorName = await resolveAuthorName(req, body.authorName);

    let publishedAt: Date | null = null;
    if (body.publishedAt) {
      const parsed = new Date(String(body.publishedAt));
      if (!Number.isNaN(parsed.getTime())) publishedAt = parsed;
    } else if (status === 'published') {
      publishedAt = new Date();
    }

    const groupIds = Array.isArray(body.groupIds)
      ? [...new Set(body.groupIds.map((g) => String(g || '').trim()).filter(Boolean))]
      : [];
    const productLinks = normalizeProductLinks(body.products ?? body.productIds);

    const created = await db.$transaction(async (tx: any) => {
      const post = await tx.blogPost.create({
        data: {
          slug,
          titleEn: effectiveTitleEn,
          titleBn: titleBn ? titleBn.slice(0, 220) : null,
          excerptEn,
          excerptBn,
          contentJsonEn: body.contentJsonEn ?? undefined,
          contentHtmlEn: htmlEn || null,
          contentJsonBn: body.contentJsonBn ?? undefined,
          contentHtmlBn: htmlBn || null,
          coverImageUrl: String(body.coverImageUrl ?? '').trim().slice(0, 500) || null,
          showCoverInPost: body.showCoverInPost !== false,
          status,
          isPinned: Boolean(body.isPinned),
          pinOrder: Number(body.pinOrder ?? 0) || 0,
          showInSlideshow: body.showInSlideshow !== false,
          commentsEnabled: body.commentsEnabled !== false,
          readingTimeMin: stats.readingTimeMin,
          imageCount: stats.imageCount,
          videoCount: stats.videoCount,
          authorId: req.admin?.adminId ?? null,
          authorName,
          seoTitle: String(body.seoTitle ?? '').trim().slice(0, 255) || null,
          seoDescription: String(body.seoDescription ?? '').trim().slice(0, 360) || null,
          publishedAt,
        },
      });

      if (groupIds.length) {
        const validGroups = await tx.blogGroup.findMany({ where: { id: { in: groupIds } }, select: { id: true } });
        const validIds = validGroups.map((g: { id: string }) => g.id);
        if (validIds.length) {
          await tx.blogPostGroup.createMany({
            data: validIds.map((groupId: string, sortOrder: number) => ({ postId: post.id, groupId, sortOrder })),
            skipDuplicates: true,
          });
        }
      }

      if (productLinks.length) {
        const validProducts = await tx.product.findMany({
          where: { id: { in: productLinks.map((p) => p.productId) } },
          select: { id: true },
        });
        const validSet = new Set(validProducts.map((p: { id: string }) => p.id));
        const filtered = productLinks.filter((p) => validSet.has(p.productId));
        if (filtered.length) {
          await tx.blogPostProduct.createMany({
            data: filtered.map((p, sortOrder) => ({
              postId: post.id,
              productId: p.productId,
              sortOrder,
              noteEn: p.noteEn,
              noteBn: p.noteBn,
            })),
            skipDuplicates: true,
          });
        }
      }

      return post;
    });

    await bustBlogCache(productLinks.length > 0);
    await audit(req, 'CREATE_BLOG_POST', 'blog_post', created.id, { slug: created.slug, status });
    if (status === 'published' && created.slug) {
      pingIndexNowForPath(`/blog/${created.slug}`);
    }

    const full = await db.blogPost.findUnique({
      where: { id: created.id },
      include: {
        groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
        products: {
          orderBy: { sortOrder: 'asc' },
          include: {
            product: {
              select: {
                id: true, titleEn: true, titleBn: true, sku: true, status: true, stock: true,
                productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                pricing: { take: 2 },
              },
            },
          },
        },
        _count: { select: { products: true, comments: true } },
      },
    });

    res.status(201).json({
      post: {
        ...serializePostListItem(full),
        contentJsonEn: full.contentJsonEn ?? null,
        contentHtmlEn: full.contentHtmlEn || '',
        contentJsonBn: full.contentJsonBn ?? null,
        contentHtmlBn: full.contentHtmlBn || '',
      },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to create blog post');
  }
});

router.put('/posts/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogPost.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const data: Record<string, unknown> = {};

    if (body.titleEn !== undefined) {
      const t = String(body.titleEn ?? '').trim();
      if (t) data.titleEn = t.slice(0, 220);
    }
    if (body.titleBn !== undefined) {
      data.titleBn = String(body.titleBn ?? '').trim().slice(0, 220) || null;
    }
    if (body.slug !== undefined) {
      const candidate = slugify(String(body.slug || data.titleEn || existing.titleEn), 'post');
      if (candidate !== existing.slug) {
        data.slug = await uniquePostSlug(candidate, id);
      }
    }

    const nextHtmlEn = body.contentHtmlEn !== undefined ? sanitizeBlogHtml(body.contentHtmlEn) : (existing.contentHtmlEn || '');
    const nextHtmlBn = body.contentHtmlBn !== undefined ? sanitizeBlogHtml(body.contentHtmlBn) : (existing.contentHtmlBn || '');

    if (body.contentJsonEn !== undefined) data.contentJsonEn = body.contentJsonEn;
    if (body.contentHtmlEn !== undefined) data.contentHtmlEn = nextHtmlEn || null;
    if (body.contentJsonBn !== undefined) data.contentJsonBn = body.contentJsonBn;
    if (body.contentHtmlBn !== undefined) data.contentHtmlBn = nextHtmlBn || null;

    if (body.excerptEn !== undefined) {
      data.excerptEn = String(body.excerptEn ?? '').trim().slice(0, 500) || buildAutoExcerpt(nextHtmlEn, 180) || null;
    } else if (body.contentHtmlEn !== undefined && !existing.excerptEn) {
      data.excerptEn = buildAutoExcerpt(nextHtmlEn, 180) || null;
    }

    if (body.excerptBn !== undefined) {
      data.excerptBn = String(body.excerptBn ?? '').trim().slice(0, 500) || buildAutoExcerpt(nextHtmlBn, 180) || null;
    } else if (body.contentHtmlBn !== undefined && !existing.excerptBn) {
      data.excerptBn = buildAutoExcerpt(nextHtmlBn, 180) || null;
    }

    if (body.contentHtmlEn !== undefined || body.contentHtmlBn !== undefined) {
      const stats = computeBlogStats(nextHtmlEn, nextHtmlBn);
      data.readingTimeMin = stats.readingTimeMin;
      data.imageCount = stats.imageCount;
      data.videoCount = stats.videoCount;
    }

    if (body.coverImageUrl !== undefined) data.coverImageUrl = String(body.coverImageUrl ?? '').trim().slice(0, 500) || null;
    if (body.showCoverInPost !== undefined) data.showCoverInPost = Boolean(body.showCoverInPost);
    if (body.isPinned !== undefined) data.isPinned = Boolean(body.isPinned);
    if (body.pinOrder !== undefined) data.pinOrder = Number(body.pinOrder) || 0;
    if (body.showInSlideshow !== undefined) data.showInSlideshow = Boolean(body.showInSlideshow);
    if (body.commentsEnabled !== undefined) data.commentsEnabled = Boolean(body.commentsEnabled);
    if (body.authorName !== undefined) data.authorName = String(body.authorName ?? '').trim().slice(0, 120) || existing.authorName;
    if (body.seoTitle !== undefined) data.seoTitle = String(body.seoTitle ?? '').trim().slice(0, 255) || null;
    if (body.seoDescription !== undefined) data.seoDescription = String(body.seoDescription ?? '').trim().slice(0, 360) || null;

    if (body.status !== undefined) {
      const status = cleanStatus(body.status);
      data.status = status;
      if (status === 'published' && !existing.publishedAt && !body.publishedAt) {
        data.publishedAt = new Date();
      }
    }
    if (body.publishedAt !== undefined) {
      if (!body.publishedAt) {
        data.publishedAt = null;
      } else {
        const parsed = new Date(String(body.publishedAt));
        if (!Number.isNaN(parsed.getTime())) data.publishedAt = parsed;
      }
    }

    const updateGroups = Array.isArray(body.groupIds);
    const updateProducts = Array.isArray(body.products) || Array.isArray(body.productIds);

    await db.$transaction(async (tx: any) => {
      await tx.blogPost.update({ where: { id }, data });

      if (updateGroups) {
        const groupIds = [...new Set((body.groupIds as unknown[]).map((g) => String(g || '').trim()).filter(Boolean))];
        await tx.blogPostGroup.deleteMany({ where: { postId: id } });
        if (groupIds.length) {
          const validGroups = await tx.blogGroup.findMany({ where: { id: { in: groupIds } }, select: { id: true } });
          const validIds = validGroups.map((g: { id: string }) => g.id);
          if (validIds.length) {
            await tx.blogPostGroup.createMany({
              data: validIds.map((groupId: string, sortOrder: number) => ({ postId: id, groupId, sortOrder })),
              skipDuplicates: true,
            });
          }
        }
      }

      if (updateProducts) {
        const productLinks = normalizeProductLinks(body.products ?? body.productIds);
        await tx.blogPostProduct.deleteMany({ where: { postId: id } });
        if (productLinks.length) {
          const validProducts = await tx.product.findMany({
            where: { id: { in: productLinks.map((p) => p.productId) } },
            select: { id: true },
          });
          const validSet = new Set(validProducts.map((p: { id: string }) => p.id));
          const filtered = productLinks.filter((p) => validSet.has(p.productId));
          if (filtered.length) {
            await tx.blogPostProduct.createMany({
              data: filtered.map((p, sortOrder) => ({
                postId: id,
                productId: p.productId,
                sortOrder,
                noteEn: p.noteEn,
                noteBn: p.noteBn,
              })),
              skipDuplicates: true,
            });
          }
        }
      }
    });

    await bustBlogCache(updateProducts || body.status !== undefined);
    await audit(req, 'UPDATE_BLOG_POST', 'blog_post', id, { status: data.status || existing.status });
    if ((data.status || existing.status) === 'published' && (data.slug || existing.slug)) {
      pingIndexNowForPath(`/blog/${String(data.slug || existing.slug)}`);
    }

    const full = await db.blogPost.findUnique({
      where: { id },
      include: {
        groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
        products: {
          orderBy: { sortOrder: 'asc' },
          include: {
            product: {
              select: {
                id: true, titleEn: true, titleBn: true, sku: true, status: true, stock: true,
                productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                pricing: { take: 2 },
              },
            },
          },
        },
        _count: { select: { products: true, comments: true } },
      },
    });

    res.json({
      post: {
        ...serializePostListItem(full),
        contentJsonEn: full.contentJsonEn ?? null,
        contentHtmlEn: full.contentHtmlEn || '',
        contentJsonBn: full.contentJsonBn ?? null,
        contentHtmlBn: full.contentHtmlBn || '',
      },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to update blog post');
  }
});

router.patch('/posts/:id/pin', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogPost.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }
    const isPinned = req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : !existing.isPinned;
    let pinOrder = existing.pinOrder ?? 0;
    if (req.body?.pinOrder !== undefined) {
      pinOrder = Number(req.body.pinOrder) || 0;
    } else if (isPinned && !existing.isPinned) {
      const agg = await db.blogPost.aggregate({ where: { isPinned: true }, _max: { pinOrder: true } });
      pinOrder = (agg?._max?.pinOrder ?? -1) + 1;
    }
    const updated = await db.blogPost.update({ where: { id }, data: { isPinned, pinOrder } });
    await bustBlogCache(false);
    await audit(req, 'PIN_BLOG_POST', 'blog_post', id, { isPinned, pinOrder });
    res.json({ ok: true, id: updated.id, isPinned: updated.isPinned, pinOrder: updated.pinOrder });
  } catch (err: any) {
    fail(res, err, 'Failed to toggle pin');
  }
});

router.post('/posts/:id/duplicate', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const src = await db.blogPost.findUnique({
      where: { id },
      include: { groups: true, products: true },
    });
    if (!src) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }
    const slug = await uniquePostSlug(`${src.slug}-copy`);
    const cloned = await db.$transaction(async (tx: any) => {
      const post = await tx.blogPost.create({
        data: {
          slug,
          titleEn: `${src.titleEn} (Copy)`.slice(0, 220),
          titleBn: src.titleBn ? `${src.titleBn} (কপি)`.slice(0, 220) : null,
          excerptEn: src.excerptEn,
          excerptBn: src.excerptBn,
          contentJsonEn: src.contentJsonEn ?? undefined,
          contentHtmlEn: src.contentHtmlEn,
          contentJsonBn: src.contentJsonBn ?? undefined,
          contentHtmlBn: src.contentHtmlBn,
          coverImageUrl: src.coverImageUrl,
          showCoverInPost: src.showCoverInPost,
          status: 'draft',
          isPinned: false,
          pinOrder: 0,
          showInSlideshow: src.showInSlideshow,
          commentsEnabled: src.commentsEnabled,
          readingTimeMin: src.readingTimeMin,
          imageCount: src.imageCount,
          videoCount: src.videoCount,
          authorId: req.admin?.adminId ?? src.authorId,
          authorName: src.authorName,
          seoTitle: src.seoTitle,
          seoDescription: src.seoDescription,
          publishedAt: null,
        },
      });
      if (src.groups?.length) {
        await tx.blogPostGroup.createMany({
          data: src.groups.map((g: any) => ({ postId: post.id, groupId: g.groupId, sortOrder: g.sortOrder })),
          skipDuplicates: true,
        });
      }
      if (src.products?.length) {
        await tx.blogPostProduct.createMany({
          data: src.products.map((p: any) => ({
            postId: post.id,
            productId: p.productId,
            sortOrder: p.sortOrder,
            noteEn: p.noteEn,
            noteBn: p.noteBn,
          })),
          skipDuplicates: true,
        });
      }
      return post;
    });
    await audit(req, 'DUPLICATE_BLOG_POST', 'blog_post', cloned.id, { sourceId: id });
    res.status(201).json({ post: cloned });
  } catch (err: any) {
    fail(res, err, 'Failed to duplicate post');
  }
});

router.delete('/posts/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogPost.findUnique({ where: { id }, select: { id: true, slug: true } });
    if (!existing) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }
    await db.blogPost.delete({ where: { id } });
    await bustBlogCache(true);
    await audit(req, 'DELETE_BLOG_POST', 'blog_post', id, { slug: existing.slug });
    res.json({ ok: true });
  } catch (err: any) {
    fail(res, err, 'Failed to delete blog post');
  }
});

// ─── Groups / Libraries ──────────────────────────────────────────────────────

router.get('/groups', async (_req: Request, res: Response) => {
  try {
    const rows = await db.blogGroup.findMany({
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: {
        _count: { select: { posts: true } },
        posts: {
          orderBy: { sortOrder: 'asc' },
          take: 4,
          include: {
            post: { select: { id: true, titleEn: true, titleBn: true, coverImageUrl: true, status: true } },
          },
        },
      },
    });
    res.json({
      groups: rows.map((g: any) => ({
        id: g.id,
        slug: g.slug,
        nameEn: g.nameEn,
        nameBn: g.nameBn || '',
        descriptionEn: g.descriptionEn || '',
        descriptionBn: g.descriptionBn || '',
        coverImageUrl: g.coverImageUrl || null,
        color: g.color || '#4B004B',
        active: g.active !== false,
        showOnBlog: g.showOnBlog !== false,
        sortOrder: Number(g.sortOrder ?? 0),
        postCount: g._count?.posts ?? 0,
        previewPosts: (g.posts || []).map((l: any) => l.post).filter(Boolean),
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
      })),
    });
  } catch (err: any) {
    fail(res, err, 'Failed to load blog groups');
  }
});

router.put('/groups/reorder', editors, async (req: Request, res: Response) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((v: unknown) => String(v || '').trim()).filter(Boolean) : [];
    if (!ids.length) {
      res.status(400).json({ error: 'ids must be a non-empty array' });
      return;
    }
    await db.$transaction(
      ids.map((id: string, sortOrder: number) => db.blogGroup.update({ where: { id }, data: { sortOrder } }))
    );
    await bustBlogCache(false);
    res.json({ ok: true, ids });
  } catch (err: any) {
    fail(res, err, 'Failed to reorder groups');
  }
});

router.get('/groups/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const g = await db.blogGroup.findUnique({
      where: { id },
      include: {
        posts: {
          orderBy: { sortOrder: 'asc' },
          include: {
            post: {
              select: {
                id: true, slug: true, titleEn: true, titleBn: true, coverImageUrl: true,
                status: true, isPinned: true, publishedAt: true,
              },
            },
          },
        },
      },
    });
    if (!g) {
      res.status(404).json({ error: 'Blog group not found' });
      return;
    }
    res.json({
      group: {
        ...g,
        posts: (g.posts || []).map((l: any) => ({ ...l.post, sortOrder: l.sortOrder })).filter(Boolean),
      },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to load blog group');
  }
});

router.post('/groups', editors, async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const nameEn = String(body.nameEn ?? '').trim();
    const nameBn = String(body.nameBn ?? '').trim();
    if (!nameEn && !nameBn) {
      res.status(400).json({ error: 'Group nameEn is required' });
      return;
    }
    const effectiveNameEn = (nameEn || nameBn).slice(0, 140);
    const slug = await uniqueGroupSlug(String(body.slug || effectiveNameEn));
    const agg = await db.blogGroup.aggregate({ _max: { sortOrder: true } });
    const sortOrder = body.sortOrder !== undefined ? Number(body.sortOrder) || 0 : (agg?._max?.sortOrder ?? -1) + 1;

    const group = await db.blogGroup.create({
      data: {
        slug,
        nameEn: effectiveNameEn,
        nameBn: nameBn ? nameBn.slice(0, 140) : null,
        descriptionEn: String(body.descriptionEn ?? '').trim().slice(0, 400) || null,
        descriptionBn: String(body.descriptionBn ?? '').trim().slice(0, 400) || null,
        coverImageUrl: String(body.coverImageUrl ?? '').trim().slice(0, 500) || null,
        color: cleanColor(body.color),
        active: body.active !== false,
        showOnBlog: body.showOnBlog !== false,
        sortOrder,
      },
    });

    await bustBlogCache(false);
    await audit(req, 'CREATE_BLOG_GROUP', 'blog_group', group.id, { slug: group.slug });
    res.status(201).json({ group: { ...group, postCount: 0, previewPosts: [] } });
  } catch (err: any) {
    fail(res, err, 'Failed to create blog group');
  }
});

router.put('/groups/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogGroup.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Blog group not found' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    if (body.nameEn !== undefined) {
      const n = String(body.nameEn ?? '').trim();
      if (!n) {
        res.status(400).json({ error: 'nameEn cannot be empty' });
        return;
      }
      data.nameEn = n.slice(0, 140);
    }
    if (body.nameBn !== undefined) data.nameBn = String(body.nameBn ?? '').trim().slice(0, 140) || null;
    if (body.slug !== undefined) {
      const next = slugify(String(body.slug || data.nameEn || existing.nameEn), 'group');
      if (next !== existing.slug) data.slug = await uniqueGroupSlug(next, id);
    }
    if (body.descriptionEn !== undefined) data.descriptionEn = String(body.descriptionEn ?? '').trim().slice(0, 400) || null;
    if (body.descriptionBn !== undefined) data.descriptionBn = String(body.descriptionBn ?? '').trim().slice(0, 400) || null;
    if (body.coverImageUrl !== undefined) data.coverImageUrl = String(body.coverImageUrl ?? '').trim().slice(0, 500) || null;
    if (body.color !== undefined) data.color = cleanColor(body.color);
    if (body.active !== undefined) data.active = Boolean(body.active);
    if (body.showOnBlog !== undefined) data.showOnBlog = Boolean(body.showOnBlog);
    if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder) || 0;

    const updated = await db.blogGroup.update({ where: { id }, data });
    await bustBlogCache(false);
    await audit(req, 'UPDATE_BLOG_GROUP', 'blog_group', id, { slug: updated.slug });
    res.json({ group: updated });
  } catch (err: any) {
    fail(res, err, 'Failed to update blog group');
  }
});

router.put('/groups/:id/posts', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogGroup.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      res.status(404).json({ error: 'Blog group not found' });
      return;
    }
    const postIds = Array.isArray(req.body?.postIds)
      ? [...new Set((req.body.postIds as unknown[]).map((p) => String(p || '').trim()).filter(Boolean))]
      : null;
    if (!postIds) {
      res.status(400).json({ error: 'postIds must be an array' });
      return;
    }
    await db.$transaction([
      db.blogPostGroup.deleteMany({ where: { groupId: id } }),
      ...(postIds.length
        ? [
            db.blogPostGroup.createMany({
              data: postIds.map((postId, sortOrder) => ({ groupId: id, postId, sortOrder })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);
    await bustBlogCache(false);
    await audit(req, 'SET_BLOG_GROUP_POSTS', 'blog_group', id, { count: postIds.length });
    res.json({ ok: true, postIds });
  } catch (err: any) {
    fail(res, err, 'Failed to update group posts');
  }
});

router.delete('/groups/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogGroup.findUnique({ where: { id }, select: { id: true, slug: true } });
    if (!existing) {
      res.status(404).json({ error: 'Blog group not found' });
      return;
    }
    await db.blogGroup.delete({ where: { id } });
    await bustBlogCache(false);
    await audit(req, 'DELETE_BLOG_GROUP', 'blog_group', id, { slug: existing.slug });
    res.json({ ok: true });
  } catch (err: any) {
    fail(res, err, 'Failed to delete blog group');
  }
});

// ─── Customer Comments Moderation & Official Replies ─────────────────────────

router.get('/comments', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const status = String(req.query.status || '').trim().toLowerCase();
    const postId = String(req.query.postId || '').trim();
    const search = String(req.query.search || '').trim();

    const where: Record<string, unknown> = { parentId: null };
    if (status && ['visible', 'hidden'].includes(status)) where.status = status;
    if (postId) where.postId = postId;
    if (search) {
      where.OR = [
        { body: { contains: search, mode: 'insensitive' } },
        { authorName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, rows] = await Promise.all([
      db.blogComment.count({ where }),
      db.blogComment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          post: { select: { id: true, slug: true, titleEn: true, titleBn: true } },
          user: { select: { id: true, name: true, email: true, profileImage: true } },
          replies: {
            orderBy: { createdAt: 'asc' },
            include: { admin: { select: { id: true, name: true } } },
          },
        },
      }),
    ]);

    res.json({
      comments: rows.map((c: any) => ({
        id: c.id,
        postId: c.postId,
        post: c.post,
        userId: c.userId,
        authorName: c.authorName,
        customerEmail: c.user?.email || null,
        avatarUrl: c.user?.profileImage || null,
        isAdminReply: Boolean(c.isAdminReply),
        body: c.body,
        status: c.status,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        replies: (c.replies || []).map((r: any) => ({
          id: r.id,
          authorName: r.authorName,
          adminName: r.admin?.name || r.authorName,
          isAdminReply: Boolean(r.isAdminReply),
          body: r.body,
          status: r.status,
          createdAt: r.createdAt,
        })),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err: any) {
    fail(res, err, 'Failed to load blog comments');
  }
});

router.post('/comments/:id/reply', editors, async (req: Request, res: Response) => {
  try {
    const parentId = String(req.params.id || '').trim();
    const parent = await db.blogComment.findUnique({ where: { id: parentId } });
    if (!parent) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    const cleanBody = sanitizeCommentBody(req.body?.body);
    if (!cleanBody) {
      res.status(400).json({ error: 'Reply body is required' });
      return;
    }
    const reply = await db.blogComment.create({
      data: {
        postId: parent.postId,
        parentId: parent.parentId || parent.id,
        adminId: req.admin?.adminId ?? null,
        authorName: String(req.body?.authorName || 'Blooming Buy').trim().slice(0, 120) || 'Blooming Buy',
        isAdminReply: true,
        body: cleanBody,
        status: 'visible',
      },
    });
    await bustBlogCache(false);
    await audit(req, 'REPLY_BLOG_COMMENT', 'blog_comment', reply.id, { parentId });
    res.status(201).json({ reply });
  } catch (err: any) {
    fail(res, err, 'Failed to reply to comment');
  }
});

router.patch('/comments/:id/status', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '').toLowerCase() === 'hidden' ? 'hidden' : 'visible';
    const updated = await db.blogComment.update({ where: { id }, data: { status } });
    await bustBlogCache(false);
    await audit(req, 'MODERATE_BLOG_COMMENT', 'blog_comment', id, { status });
    res.json({ ok: true, id: updated.id, status: updated.status });
  } catch (err: any) {
    fail(res, err, 'Failed to update comment status');
  }
});

router.delete('/comments/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const existing = await db.blogComment.findUnique({ where: { id }, select: { id: true, postId: true } });
    if (!existing) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    await db.blogComment.delete({ where: { id } });
    await bustBlogCache(false);
    await audit(req, 'DELETE_BLOG_COMMENT', 'blog_comment', id, { postId: existing.postId });
    res.json({ ok: true });
  } catch (err: any) {
    fail(res, err, 'Failed to delete comment');
  }
});

export default router;
