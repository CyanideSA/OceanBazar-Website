import { randomBytes } from 'crypto';
import { Router, Request, Response } from 'express';
import { getRedisClient, isRedisConnected } from '../cache/redisClient';
import { prisma } from '../lib/prisma';
import { optionalAuth } from '../middleware/auth';

import { internalApiRequest } from '../clients/internal-api-client';
import { ProductListResponseSchema } from '../contracts/catalog.contract';

const router = Router();
router.use(optionalAuth);
const SEARCH_CACHE_TTL = 120; // 2 minutes

/**
 * GET /api/search?q=...&category=...&minPrice=...&maxPrice=...&sort=...&page=...&limit=...
 * Main search — proxies to Spring Boot with Redis cache
 */
router.get('/', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  // Log search query async (non-blocking)
  if (q.length >= 2) {
    const visitorId = String(req.headers['x-device-id'] || req.headers['x-visitor-id'] || '').slice(0, 128);
    logSearch(q, {
      userId: req.user?.userId,
      visitorId,
      locale: String(req.query.lang || req.query.locale || ''),
      source: 'search',
    }).catch(() => {});
  }

  try {
    const cacheKey = `bff:search:${req.originalUrl}`;
    if (isRedisConnected()) {
      try {
        const redis = await getRedisClient();
        const cached = await redis.get(cacheKey);
        if (cached) { res.setHeader('X-Cache', 'HIT'); return res.json(JSON.parse(cached)); }
      } catch { /* Redis unavailable */ }
    }

    const data = await internalApiRequest({
      path: '/api/products',
      params: req.query as Record<string, unknown>,
      requestId: req.requestId,
      schema: ProductListResponseSchema,
    });

    if (isRedisConnected()) {
      getRedisClient()
        .then((redis) => redis.setEx(cacheKey, SEARCH_CACHE_TTL, JSON.stringify(data)))
        .catch(() => {});
    }
    res.setHeader('X-Cache', 'MISS');
    res.json(data);
  } catch (err: any) {
    // Fallback to Prisma search (including product tags) when Java core is unavailable
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '24'), 10) || 24));
      const lang = String(req.query.lang || 'en');
      const where: Record<string, unknown> = { status: { in: ['active', 'published'] } };
      if (q) {
        where.OR = [
          { titleEn: { contains: q, mode: 'insensitive' } },
          { titleBn: { contains: q, mode: 'insensitive' } },
          { descriptionEn: { contains: q, mode: 'insensitive' } },
          { descriptionBn: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { brand: { contains: q, mode: 'insensitive' } },
          { brandRelation: { nameEn: { contains: q, mode: 'insensitive' } } },
          { brandRelation: { nameBn: { contains: q, mode: 'insensitive' } } },
          {
            productTags: {
              some: {
                tags: {
                  OR: [
                    { name_en: { contains: q, mode: 'insensitive' } },
                    { name_bn: { contains: q, mode: 'insensitive' } },
                    { slug: { contains: q, mode: 'insensitive' } },
                  ],
                },
              },
            },
          },
        ];
      }
      const [rows, total] = await Promise.all([
        prisma.product.findMany({
          where,
          include: {
            pricing: { where: { customerType: 'retail' }, take: 1 },
            productAssets: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 4 },
            brandRelation: true,
          },
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.product.count({ where }),
      ]);
      const products = rows.map((p) => ({
        id: p.id,
        title: (lang === 'bn' ? p.titleBn : p.titleEn) ?? p.titleEn,
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        sku: p.sku,
        brand: p.brandRelation?.nameEn || p.brand,
        price: p.pricing[0] ? Number(p.pricing[0].price) : 0,
        compareAt: p.pricing[0]?.compareAt ? Number(p.pricing[0].compareAt) : null,
        image: p.productAssets[0]?.url ?? null,
        stock: p.stock,
      }));
      return res.json({ products, total, page, limit });
    } catch (fallbackErr: any) {
      console.error('[search] Fallback failed:', fallbackErr?.message || err?.message);
      if (err?.response) return res.status(err.response.status).json(err.response.data);
      res.status(502).json({ error: 'Search service unavailable' });
    }
  }
});

/**
 * GET /api/search/suggest?q=...&lang=en|bn&limit=8
 * Instant autocomplete using PostgreSQL full-text search.
 * Returns product titles, prices and images — no Spring Boot needed.
 */
router.get('/suggest', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  const lang = String(req.query.lang || 'en');
  const limit = Math.min(12, Math.max(1, parseInt(String(req.query.limit || '8'), 10) || 8));

  if (q.length < 2) { res.json({ suggestions: [] }); return; }

  const cacheKey = `bff:suggest:${q}:${lang}:${limit}`;
  if (isRedisConnected()) {
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(cacheKey);
      if (cached) { res.setHeader('X-Cache', 'HIT'); return res.json(JSON.parse(cached)); }
    } catch { /* ignore */ }
  }

  try {
    // PostgreSQL full-text search with prefix matching via ILIKE + tsquery
    const products = await prisma.$queryRaw<{
      id: string; title_en: string | null; title_bn: string | null; price: number | null; image: string | null; category: string | null; sku: string | null; brand: string | null;
    }[]>`
      SELECT
        p.id,
        p.title_en,
        p.title_bn,
        pp.price::float as price,
        pa.url as image,
        c.name_en as category,
        p.sku,
        COALESCE(b.name_en, p.brand) as brand
      FROM products p
      LEFT JOIN product_pricing pp ON pp.product_id = p.id AND pp.customer_type = 'retail'::"CustomerType"
      LEFT JOIN product_assets pa ON pa.product_id = p.id AND pa.is_primary = true AND pa.asset_type = 'image'
      LEFT JOIN product_category_map pcm ON pcm.product_id = p.id AND pcm.is_primary = true
      LEFT JOIN categories c ON c.id = pcm.category_id
      LEFT JOIN brands b ON b.id = p.brand_id
      LEFT JOIN product_tags pt ON pt.product_id = p.id
      LEFT JOIN tags tg ON tg.id = pt.tag_id
      WHERE
        p.status IN ('active', 'published')
        AND (
          p.title_en ILIKE ${`%${q}%`}
          OR p.title_bn ILIKE ${`%${q}%`}
          OR COALESCE(p.sku, '') ILIKE ${`%${q}%`}
          OR COALESCE(p.brand, '') ILIKE ${`%${q}%`}
          OR COALESCE(b.name_en, '') ILIKE ${`%${q}%`}
          OR COALESCE(b.name_bn, '') ILIKE ${`%${q}%`}
          OR COALESCE(c.name_en, '') ILIKE ${`%${q}%`}
          OR COALESCE(c.name_bn, '') ILIKE ${`%${q}%`}
          OR COALESCE(tg.name_en, '') ILIKE ${`%${q}%`}
          OR COALESCE(tg.name_bn, '') ILIKE ${`%${q}%`}
          OR COALESCE(tg.slug, '') ILIKE ${`%${q}%`}
          OR similarity(COALESCE(p.title_en, ''), ${q}) > 0.25
          OR similarity(COALESCE(p.title_bn, ''), ${q}) > 0.2
        )
      GROUP BY p.id, p.title_en, p.title_bn, pp.price, pa.url, c.name_en, p.sku, b.name_en, p.brand
      ORDER BY
        GREATEST(
          similarity(COALESCE(p.title_en, ''), ${q}),
          similarity(COALESCE(p.title_bn, ''), ${q})
        ) DESC,
        CASE WHEN p.title_en ILIKE ${`${q}%`} OR p.title_bn ILIKE ${`${q}%`} THEN 0 ELSE 1 END
      LIMIT ${limit}
    `;

    const suggestions = products.map((p) => ({
      id: p.id,
      title: (lang === 'bn' ? p.title_bn : p.title_en) ?? p.title_en ?? '',
      price: p.price,
      image: p.image,
      category: p.category,
    }));
    const result = { suggestions };
    if (isRedisConnected()) {
      getRedisClient()
        .then((r) => r.setEx(cacheKey, 30, JSON.stringify(result)))
        .catch(() => {});
    }

    res.setHeader('X-Cache', 'MISS');
    res.json(result);
  } catch (err: any) {
    // Fallback: simple Prisma ILIKE search if raw query fails
    try {
      const products = await prisma.product.findMany({
        where: {
          status: { in: ['active', 'published'] },
          OR: [
            { titleEn: { contains: q, mode: 'insensitive' } },
            { titleBn: { contains: q, mode: 'insensitive' } },
            { brandRelation: { nameEn: { contains: q, mode: 'insensitive' } } },
            { brandRelation: { nameBn: { contains: q, mode: 'insensitive' } } },
            { sku: { contains: q, mode: 'insensitive' } },
            { productTags: { some: { tags: { OR: [
              { name_en: { contains: q, mode: 'insensitive' } },
              { name_bn: { contains: q, mode: 'insensitive' } },
              { slug: { contains: q, mode: 'insensitive' } },
            ] } } } },
          ],
        },
        include: {
          pricing: { where: { customerType: 'retail' }, take: 1 },
          productAssets: { where: { isPrimary: true, assetType: 'image' }, take: 1 },
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
      });

      const suggestions = products.map((p) => ({
        id: p.id,
        title: (lang === 'bn' ? p.titleBn : p.titleEn) ?? p.titleEn,
        price: p.pricing[0] ? Number(p.pricing[0].price) : null,
        image: p.productAssets[0]?.url ?? null,
        category: null,
      }));

      res.json({ suggestions });
    } catch (fallbackErr) {
      console.error('[search/suggest] Fallback also failed:', fallbackErr);
      res.json({ suggestions: [] });
    }
  }
});

/**
 * GET /api/search/trending?lang=en|bn&limit=8
 * Returns top searched terms from search_logs (last 7 days).
 * Falls back to static trending if table is empty.
 */
router.get('/trending', async (req: Request, res: Response) => {
  const lang = String(req.query.lang || 'en');
  const limit = Math.min(20, Math.max(1, parseInt(String(req.query.limit || '8'), 10) || 8));

  const STATIC_TRENDING = {
    en: ['Press-on nails', 'Sheet masks', 'Tops', 'Skincare', 'Lipstick', 'Serum', 'Korean beauty', 'Fragrance'],
    bn: ['প্রেস-অন নেল', 'শিট মাস্ক', 'টপস', 'স্কিনকেয়ার', 'লিপস্টিক', 'সিরাম', 'কোরীয় বিউটি', 'পারফিউম'],
  };

  const cacheKey = `bff:trending:${lang}`;
  if (isRedisConnected()) {
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(cacheKey);
      if (cached) return res.json(JSON.parse(cached));
    } catch { /* ignore */ }
  }

  try {
    const rows = await prisma.$queryRaw<{ query: string; count: bigint }[]>`
      SELECT query, COUNT(*) as count
      FROM search_logs
      WHERE created_at > NOW() - INTERVAL '7 days'
        AND LENGTH(query) >= 2
      GROUP BY query
      ORDER BY count DESC
      LIMIT ${limit}
    `;

    const trending = rows.length > 0
      ? rows.map((r) => r.query)
      : (STATIC_TRENDING[lang as 'en' | 'bn'] ?? STATIC_TRENDING.en);

    const result = { trending };
    if (isRedisConnected()) {
      getRedisClient().then((r) => r.setEx(cacheKey, 300, JSON.stringify(result))).catch(() => {});
    }
    res.json(result);
  } catch {
    res.json({ trending: STATIC_TRENDING[lang as 'en' | 'bn'] ?? STATIC_TRENDING.en });
  }
});

/**
 * POST /api/search/log — log a search query for analytics
 */
router.post('/log', async (req: Request, res: Response) => {
  const body = req.body as { query?: string; resultCount?: number; locale?: string; source?: string };
  if (body.query && typeof body.query === 'string') {
    const visitorId = String(req.headers['x-device-id'] || req.headers['x-visitor-id'] || '').slice(0, 128);
    logSearch(body.query.trim(), {
      userId: req.user?.userId,
      visitorId,
      resultCount: Number(body.resultCount ?? 0) || 0,
      locale: body.locale,
      source: body.source || 'storefront',
    }).catch(() => {});
  }
  res.json({ ok: true });
});

async function logSearch(
  query: string,
  meta: { userId?: string; visitorId?: string; resultCount?: number; locale?: string; source?: string } = {},
) {
  if (!query || query.length < 2) return;
  const id = randomBytes(16).toString('hex');
  try {
    await prisma.searchLog.create({
      data: {
        id,
        query: query.slice(0, 200),
        userId: meta.userId || null,
        visitorId: meta.visitorId || null,
        resultCount: meta.resultCount ?? 0,
        locale: meta.locale ? String(meta.locale).slice(0, 8) : null,
        source: meta.source ? String(meta.source).slice(0, 32) : 'storefront',
      },
    });
  } catch {
    /* non-fatal until migration is applied */
  }
}

export default router;
