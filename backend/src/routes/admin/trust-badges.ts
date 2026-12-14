import { Router, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth';
import { generateSlug, isValidEntityId } from '../../utils/hexId';
import { prisma } from '../../lib/prisma';
import { seedDemoTrustBadges } from '../../lib/trustBadgeSeed';

/**
 * Admin trust-badge catalog.
 * Mounted at /api/admin/trust-badges (requireAdmin on the parent router).
 *
 * GET    /                 list (includes productCount)
 * GET    /:id              one badge plus linked products
 * POST   /                 create
 * PUT    /reorder          body { ids: string[] }
 * PUT    /:id              update
 * PUT    /:id/products     body { productIds: string[] }
 * DELETE /:id
 * POST   /seed-demo        idempotent authentic-skin-safe + quality-verified
 */
const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const editors = requireRole('super_admin', 'admin');

function fail(res: Response, err: any, fallback: string) {
  console.error('[trust-badges]', err);
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'A trust badge with that slug already exists' });
    return;
  }
  if (err?.code === 'P2025') {
    res.status(404).json({ error: 'Trust badge not found' });
    return;
  }
  if (err?.code === 'P2021') {
    res.status(500).json({ error: 'Trust badge tables are missing. Apply migration 20261213120000_product_trust_badges.' });
    return;
  }
  res.status(500).json({ error: err?.message || fallback });
}

function slugify(raw: string): string {
  const slug = generateSlug(String(raw || '')).slice(0, 80);
  return slug || 'badge';
}

async function uniqueSlug(base: string, ignoreId?: string): Promise<string> {
  const root = slugify(base);
  let slug = root;
  let n = 2;
  while (n < 100) {
    const found = await db.trustBadge.findUnique({ where: { slug } });
    if (!found || found.id === ignoreId) return slug;
    slug = `${root}-${n++}`.slice(0, 120);
  }
  return `${root}-${Date.now()}`.slice(0, 120);
}

function cleanColor(raw: unknown): string | undefined {
  const value = String(raw ?? '').trim();
  if (!value) return undefined;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
}

function toDto(row: any, productCount = 0, products?: any[]) {
  const badge: Record<string, unknown> = {
    id: row.id,
    slug: row.slug,
    nameEn: row.nameEn || '',
    nameBn: row.nameBn || '',
    descriptionEn: row.descriptionEn || '',
    descriptionBn: row.descriptionBn || '',
    description: row.descriptionEn || '',
    iconType: row.iconType || 'lucide',
    iconKey: row.iconKey || 'shield',
    icon: row.iconKey || 'shield',
    iconUrl: row.iconUrl || null,
    color: row.color || '#0f766e',
    active: row.active !== false,
    showOnHome: row.showOnHome !== false,
    sortOrder: Number(row.sortOrder ?? 0),
    productCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (products) badge.products = products;
  return badge;
}

async function productCounts(): Promise<Map<string, number>> {
  const rows = await db.productTrustBadge.groupBy({
    by: ['badgeId'],
    _count: { productId: true },
  });
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.badgeId, row._count?.productId || 0);
  return counts;
}

function linkedProducts(row: any) {
  const links = Array.isArray(row?.products) ? row.products : [];
  return links
    .map((link: any) => {
      const product = link.product;
      if (!product) return null;
      return {
        id: product.id,
        titleEn: product.titleEn,
        titleBn: product.titleBn,
        sku: product.sku,
        status: product.status,
        sortOrder: Number(link.sortOrder ?? 0),
      };
    })
    .filter(Boolean);
}

async function replaceProducts(badgeId: string, productIds: string[]) {
  const ids = [...new Set(productIds.map((id) => String(id || '').trim().toUpperCase()))].filter((id) => isValidEntityId(id));
  if (ids.length) {
    const found = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const foundSet = new Set(found.map((p) => p.id));
    const missing = ids.filter((id) => !foundSet.has(id));
    if (missing.length) {
      return { error: `Unknown product ids: ${missing.join(', ')}` as string, ids: [] as string[] };
    }
  }
  await db.$transaction([
    db.productTrustBadge.deleteMany({ where: { badgeId } }),
    ...(ids.length
      ? [db.productTrustBadge.createMany({
          data: ids.map((productId, sortOrder) => ({ productId, badgeId, sortOrder })),
          skipDuplicates: true,
        })]
      : []),
  ]);
  return { ids };
}

function readFields(body: Record<string, unknown>, opts: { partial: boolean }) {
  const data: Record<string, unknown> = {};
  const set = (key: string, value: unknown) => {
    if (opts.partial && value === undefined) return;
    data[key] = value;
  };
  if (!opts.partial || body.nameEn !== undefined) set('nameEn', String(body.nameEn ?? '').trim());
  if (!opts.partial || body.nameBn !== undefined) set('nameBn', String(body.nameBn ?? '').trim());
  if (!opts.partial || body.descriptionEn !== undefined || body.description !== undefined) {
    set('descriptionEn', String(body.descriptionEn ?? body.description ?? '').trim() || null);
  }
  if (!opts.partial || body.descriptionBn !== undefined) {
    set('descriptionBn', String(body.descriptionBn ?? '').trim() || null);
  }
  if (!opts.partial || body.iconType !== undefined) set('iconType', String(body.iconType || 'lucide').slice(0, 20));
  if (!opts.partial || body.iconKey !== undefined || body.icon !== undefined) {
    set('iconKey', String(body.iconKey ?? body.icon ?? 'shield').slice(0, 64) || 'shield');
  }
  if (!opts.partial || body.iconUrl !== undefined) {
    const url = String(body.iconUrl ?? '').trim();
    set('iconUrl', url ? url.slice(0, 500) : null);
  }
  if (!opts.partial || body.color !== undefined) set('color', cleanColor(body.color) || '#0f766e');
  if (!opts.partial || body.active !== undefined) set('active', body.active !== false);
  if (!opts.partial || body.showOnHome !== undefined) set('showOnHome', body.showOnHome !== false);
  if (body.sortOrder !== undefined && body.sortOrder !== null && body.sortOrder !== '') {
    set('sortOrder', Number(body.sortOrder) || 0);
  }
  return data;
}

async function bustStorefront() {
  try {
    const { invalidateCache } = await import('../../cache/cacheMiddleware');
    await Promise.all([
      invalidateCache('bff:products'),
      invalidateCache('bff:product-detail'),
    ]);
  } catch { /* non-fatal */ }
  try {
    const { getRedisClient } = await import('../../cache/redisClient');
    const redis = await getRedisClient();
    if (redis) await redis.del('storefront:settings');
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

async function audit(req: Request, action: string, targetId: string, details: Record<string, unknown>) {
  try {
    if (!req.admin?.adminId) return;
    await prisma.auditLog.create({
      data: {
        adminId: req.admin.adminId,
        action,
        targetType: 'trust_badge',
        targetId,
        details: details as any,
      },
    });
  } catch { /* non-fatal */ }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const [rows, counts] = await Promise.all([
      db.trustBadge.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] }),
      productCounts(),
    ]);
    res.json({ badges: rows.map((row: any) => toDto(row, counts.get(row.id) || 0)) });
  } catch (err: any) {
    fail(res, err, 'Failed to load trust badges');
  }
});

router.put('/reorder', editors, async (req: Request, res: Response) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id: unknown) => String(id)) : [];
    if (!ids.length) {
      res.status(400).json({ error: 'ids must be a non-empty array' });
      return;
    }
    await db.$transaction(ids.map((id: string, sortOrder: number) => (
      db.trustBadge.update({ where: { id }, data: { sortOrder } })
    )));
    await bustStorefront();
    const rows = await db.trustBadge.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] });
    const counts = await productCounts();
    res.json({ badges: rows.map((row: any) => toDto(row, counts.get(row.id) || 0)) });
  } catch (err: any) {
    fail(res, err, 'Failed to reorder trust badges');
  }
});

router.post('/seed-demo', editors, async (req: Request, res: Response) => {
  try {
    const result = await seedDemoTrustBadges(prisma as any);
    await bustStorefront();
    await audit(req, 'SEED_TRUST_BADGES', 'demo', result);
    const rows = await db.trustBadge.findMany({
      where: { slug: { in: ['authentic-skin-safe', 'quality-verified'] } },
      orderBy: { sortOrder: 'asc' },
    });
    const counts = await productCounts();
    res.json({
      ...result,
      badges: rows.map((row: any) => toDto(row, counts.get(row.id) || 0)),
    });
  } catch (err: any) {
    fail(res, err, 'Failed to seed demo trust badges');
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    const row = await db.trustBadge.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: {
        products: {
          orderBy: { sortOrder: 'asc' },
          include: {
            product: { select: { id: true, titleEn: true, titleBn: true, sku: true, status: true } },
          },
        },
      },
    });
    if (!row) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }
    const products = linkedProducts(row);
    res.json({ badge: toDto(row, products.length, products) });
  } catch (err: any) {
    fail(res, err, 'Failed to load trust badge');
  }
});

router.post('/', editors, async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const nameEn = String(body.nameEn || '').trim();
    if (!nameEn) {
      res.status(400).json({ error: 'nameEn is required' });
      return;
    }
    const data = readFields(body, { partial: false });
    data.slug = body.slug ? await uniqueSlug(String(body.slug)) : await uniqueSlug(nameEn);
    if (data.sortOrder === undefined) {
      const agg = await db.trustBadge.aggregate({ _max: { sortOrder: true } });
      data.sortOrder = (agg?._max?.sortOrder ?? -1) + 1;
    }
    const created = await db.trustBadge.create({ data });
    if (Array.isArray(body.productIds)) {
      const replaced = await replaceProducts(created.id, body.productIds as string[]);
      if (replaced.error) {
        res.status(400).json({ error: replaced.error, badge: toDto(created, 0, []) });
        return;
      }
    }
    await bustStorefront();
    await audit(req, 'CREATE_TRUST_BADGE', created.id, { slug: created.slug });
    const full = await db.trustBadge.findUnique({
      where: { id: created.id },
      include: {
        products: {
          orderBy: { sortOrder: 'asc' },
          include: { product: { select: { id: true, titleEn: true, titleBn: true, sku: true, status: true } } },
        },
      },
    });
    const products = linkedProducts(full);
    res.status(201).json({ badge: toDto(full, products.length, products) });
  } catch (err: any) {
    fail(res, err, 'Failed to create trust badge');
  }
});

router.put('/:id/products', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    const badge = await db.trustBadge.findUnique({ where: { id } });
    if (!badge) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }
    const productIds = Array.isArray(req.body?.productIds) ? req.body.productIds as string[] : null;
    if (!productIds) {
      res.status(400).json({ error: 'productIds must be an array' });
      return;
    }
    const replaced = await replaceProducts(id, productIds);
    if (replaced.error) {
      res.status(400).json({ error: replaced.error });
      return;
    }
    await bustStorefront();
    await audit(req, 'SET_TRUST_BADGE_PRODUCTS', id, { count: replaced.ids.length });
    res.json({ ok: true, productIds: replaced.ids });
  } catch (err: any) {
    fail(res, err, 'Failed to update badge products');
  }
});

router.put('/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    const existing = await db.trustBadge.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const data = readFields(body, { partial: true });
    if (body.slug !== undefined) {
      const next = slugify(String(body.slug || existing.nameEn));
      if (next !== existing.slug) data.slug = await uniqueSlug(next, id);
    }
    if (data.nameEn !== undefined && !String(data.nameEn).trim()) {
      res.status(400).json({ error: 'nameEn is required' });
      return;
    }
    const updated = await db.trustBadge.update({ where: { id }, data });
    if (Array.isArray(body.productIds)) {
      const replaced = await replaceProducts(id, body.productIds as string[]);
      if (replaced.error) {
        res.status(400).json({ error: replaced.error });
        return;
      }
    }
    await bustStorefront();
    await audit(req, 'UPDATE_TRUST_BADGE', id, { slug: updated.slug });
    const full = await db.trustBadge.findUnique({
      where: { id },
      include: {
        products: {
          orderBy: { sortOrder: 'asc' },
          include: { product: { select: { id: true, titleEn: true, titleBn: true, sku: true, status: true } } },
        },
      },
    });
    const products = linkedProducts(full);
    res.json({ badge: toDto(full, products.length, products) });
  } catch (err: any) {
    fail(res, err, 'Failed to update trust badge');
  }
});

router.delete('/:id', editors, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    const existing = await db.trustBadge.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Trust badge not found' });
      return;
    }
    await db.trustBadge.delete({ where: { id } });
    await bustStorefront();
    await audit(req, 'DELETE_TRUST_BADGE', id, { slug: existing.slug });
    res.json({ ok: true });
  } catch (err: any) {
    fail(res, err, 'Failed to delete trust badge');
  }
});

export default router;
