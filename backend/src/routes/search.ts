import { randomBytes } from 'crypto';
import { Router, Request, Response } from 'express';
import { getRedisClient, isRedisConnected } from '../cache/redisClient';
import { prisma } from '../lib/prisma';
import { optionalAuth } from '../middleware/auth';
import { runBanglishSmartSearch } from '../services/banglishSearchService';

const router = Router();
router.use(optionalAuth);
const SEARCH_CACHE_TTL = 90; // 90 seconds

/**
 * GET /api/search?q=...&category=...&minPrice=...&maxPrice=...&sort=...&page=...&limit=...
 * Direct PostgreSQL pg_trgm + 215+ Banglish synonyms smart search (Storefront Web, Admin CRM & Mobile Apps).
 */
router.get('/', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  const lang = String(req.query.lang || req.query.locale || 'en');
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(60, Math.max(1, parseInt(String(req.query.limit || '24'), 10) || 24));
  const includeAllStatuses = req.query.scope === 'admin';
  const categoryId = req.query.category ? String(req.query.category).trim() : undefined;
  const brand = req.query.brand ? String(req.query.brand).trim() : undefined;
  const minPrice = req.query.minPrice != null && req.query.minPrice !== '' ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query.maxPrice != null && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : undefined;
  const inStockOnly = req.query.inStock === 'true' || req.query.inStock === '1';
  const sort = req.query.sort ? String(req.query.sort) : undefined;

  try {
    const cacheKey = `bff:search:v2:${req.originalUrl}`;
    if (isRedisConnected() && !includeAllStatuses) {
      try {
        const redis = await getRedisClient();
        const cached = await redis.get(cacheKey);
        if (cached) {
          res.setHeader('X-Cache', 'HIT');
          res.json(JSON.parse(cached));
          return;
        }
      } catch { /* Redis unavailable */ }
    }

    let products: any[] = [];
    let total = 0;
    let expandedTerms: string[] = [];

    if (q.length > 0) {
      const smart = await runBanglishSmartSearch({
        query: q,
        limit,
        offset: (page - 1) * limit,
        includeAllStatuses,
        categoryId,
        brand,
        minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
        maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
        inStockOnly,
        sort,
      });
      expandedTerms = smart.expandedTerms;
      total = smart.total;
      products = smart.items.map((p) => ({
        id: p.id,
        title: (lang === 'bn' && p.titleBn ? p.titleBn : p.titleEn) || p.titleEn,
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        sku: p.sku,
        brand: p.brand,
        price: p.price,
        compareAt: p.compareAt,
        image: p.image,
        stock: p.stock,
        status: p.status,
      }));

      // Log search query + actual resultCount so "Searches with no results" is 100% accurate
      if (q.length >= 2 && !includeAllStatuses) {
        const visitorId = String(req.headers['x-device-id'] || req.headers['x-visitor-id'] || '').slice(0, 128);
        logSearch(q, {
          userId: req.user?.userId,
          visitorId,
          resultCount: total,
          locale: lang,
          source: String(req.headers['x-client-platform'] || 'search'),
        }).catch(() => {});
      }
    } else {
      const where: Record<string, unknown> = includeAllStatuses ? {} : { status: { in: ['active', 'published'] } };
      const [rows, cnt] = await Promise.all([
        prisma.product.findMany({
          where,
          include: {
            pricing: { where: { customerType: 'retail' }, take: 1 },
            productAssets: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
            brandRelation: true,
          },
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.product.count({ where }),
      ]);
      total = cnt;
      products = rows.map((p) => ({
        id: p.id,
        title: (lang === 'bn' && p.titleBn ? p.titleBn : p.titleEn) || p.titleEn,
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        sku: p.sku,
        brand: p.brandRelation?.nameEn || p.brand,
        price: p.pricing[0] ? Number(p.pricing[0].price) : 0,
        compareAt: p.pricing[0]?.compareAt ? Number(p.pricing[0].compareAt) : null,
        image: p.productAssets[0]?.url ?? null,
        stock: p.stock,
        status: p.status,
      }));
    }

    const payload = { products, total, page, limit, expandedTerms };
    if (isRedisConnected() && !includeAllStatuses) {
      getRedisClient()
        .then((redis) => redis.setEx(cacheKey, SEARCH_CACHE_TTL, JSON.stringify(payload)))
        .catch(() => {});
    }
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (err: any) {
    console.error('[search] smart search error:', err?.message);
    res.status(500).json({ products: [], total: 0, page, limit, error: 'Search temporarily unavailable' });
  }
});

/**
 * GET /api/search/suggest?q=...&lang=en|bn&limit=8
 * Instant Banglish & typo-tolerant autocomplete with photo, price & discount.
 */
router.get('/suggest', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  const lang = String(req.query.lang || 'en');
  const limit = Math.min(12, Math.max(1, parseInt(String(req.query.limit || '8'), 10) || 8));
  const includeAllStatuses = req.query.scope === 'admin';

  if (q.length < 2) { res.json({ suggestions: [] }); return; }

  const cacheKey = `bff:suggest:v2:${q.toLowerCase()}:${lang}:${limit}:${includeAllStatuses ? 'a' : 'p'}`;
  if (isRedisConnected()) {
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(cacheKey);
      if (cached) { res.setHeader('X-Cache', 'HIT'); res.json(JSON.parse(cached)); return; }
    } catch { /* ignore */ }
  }

  try {
    const smart = await runBanglishSmartSearch({ query: q, limit, includeAllStatuses });
    const suggestions = smart.items.map((p) => ({
      id: p.id,
      title: (lang === 'bn' && p.titleBn ? p.titleBn : p.titleEn) || p.titleEn,
      titleEn: p.titleEn,
      titleBn: p.titleBn,
      price: p.price,
      compareAt: p.compareAt,
      image: p.image,
      brand: p.brand,
      sku: p.sku,
      stock: p.stock,
    }));
    const result = { suggestions, expandedTerms: smart.expandedTerms };
    if (isRedisConnected()) {
      getRedisClient()
        .then((r) => r.setEx(cacheKey, 45, JSON.stringify(result)))
        .catch(() => {});
    }

    res.setHeader('X-Cache', 'MISS');
    res.json(result);
  } catch (err: any) {
    console.error('[search/suggest] failed:', err?.message);
    res.json({ suggestions: [] });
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
