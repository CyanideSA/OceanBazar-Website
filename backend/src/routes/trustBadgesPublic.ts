import { Router, Request, Response } from 'express';
import { routeParam } from '../utils/params';
import { prisma } from '../lib/prisma';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

function toPublic(row: any, productCount = 0, products?: any[]) {
  const badge: Record<string, unknown> = {
    id: row.id,
    slug: row.slug,
    nameEn: row.nameEn || '',
    nameBn: row.nameBn || '',
    descriptionEn: row.descriptionEn || '',
    descriptionBn: row.descriptionBn || '',
    description: row.descriptionEn || '',
    iconType: row.iconType || 'preset',
    iconKey: row.iconKey || 'ShieldCheck',
    icon: row.iconKey || 'ShieldCheck',
    iconUrl: row.iconUrl || null,
    color: row.color || '#4B004B',
    active: true,
    showOnHome: row.showOnHome !== false,
    sortOrder: Number(row.sortOrder ?? 0),
    productCount,
  };
  if (products) badge.products = products;
  return badge;
}

async function activeProductCounts(): Promise<Map<string, number>> {
  const links = await db.productTrustBadge.findMany({
    where: { product: { status: { in: ['active', 'published'] } } },
    select: { badgeId: true },
  });
  const counts = new Map<string, number>();
  for (const link of links) counts.set(link.badgeId, (counts.get(link.badgeId) || 0) + 1);
  return counts;
}

function primaryImage(product: any): string | null {
  const assets = Array.isArray(product?.productAssets) ? product.productAssets : [];
  const sorted = [...assets].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const hit = sorted.find((a) => a?.url || a?.secureUrl);
  return hit?.url || hit?.secureUrl || null;
}

/** GET /api/trust-badges — active badges with product counts + up to 4 thumbs */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [rows, counts] = await Promise.all([
      db.trustBadge.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        include: {
          products: {
            where: { product: { status: { in: ['active', 'published'] } } },
            orderBy: { sortOrder: 'asc' },
            take: 4,
            include: {
              product: {
                select: {
                  id: true,
                  titleEn: true,
                  titleBn: true,
                  productAssets: {
                    select: { url: true, sortOrder: true },
                    orderBy: { sortOrder: 'asc' },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      }),
      activeProductCounts(),
    ]);
    res.json({
      badges: rows.map((row: any) => {
        const products = (row.products || [])
          .map((link: any) => {
            const p = link.product;
            if (!p) return null;
            return {
              id: p.id,
              title: p.titleEn,
              imageUrl: primaryImage(p),
              thumbnailUrl: primaryImage(p),
            };
          })
          .filter(Boolean);
        return toPublic(row, counts.get(row.id) || 0, products);
      }),
    });
  } catch (err: any) {
    console.error('[trust-badges public] failed:', err);
    res.json({ badges: [] });
  }
});

/** GET /api/trust-badges/:slugOrId — one active badge + paginated products */
router.get('/:slugOrId', async (req: Request, res: Response) => {
  try {
    const key = routeParam(req.params.slugOrId).trim();
    if (!key) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 24));
    const lang = String(req.query.lang || 'en');

    const row = await db.trustBadge.findFirst({
      where: { active: true, OR: [{ slug: key }, { id: key }] },
    });
    if (!row) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }

    const where = {
      badgeId: row.id,
      product: { status: { in: ['active', 'published'] } },
    };
    const [total, links] = await Promise.all([
      db.productTrustBadge.count({ where }),
      db.productTrustBadge.findMany({
        where,
        orderBy: { sortOrder: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          product: {
            select: {
              id: true,
              titleEn: true,
              titleBn: true,
              sku: true,
              stock: true,
              productAssets: {
                select: { url: true, sortOrder: true },
                orderBy: { sortOrder: 'asc' },
                take: 1,
              },
              pricing: {
                select: { price: true, compareAt: true },
                take: 1,
              },
            },
          },
        },
      }),
    ]);

    const products = links
      .map((link: any) => {
        const p = link.product;
        if (!p) return null;
        const title = lang === 'bn' ? p.titleBn || p.titleEn : p.titleEn || p.titleBn;
        return {
          id: p.id,
          title,
          titleEn: p.titleEn,
          titleBn: p.titleBn,
          sku: p.sku,
          stock: p.stock,
          imageUrl: primaryImage(p),
          price: p.pricing?.[0]?.price != null ? Number(p.pricing[0].price) : null,
        };
      })
      .filter(Boolean);

    res.json({
      badge: toPublic(row, total, products),
      products,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 0 },
    });
  } catch (err: any) {
    console.error('[trust-badges public] get failed:', err);
    res.status(500).json({ error: 'Failed to load trust badge' });
  }
});

export default router;
