import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();
const TRUST_BADGE_ATTR = '__ob_trust_badge_ids';

/** GET /api/trust-badges — active catalog badges with product counts */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const settings = await prisma.site_settings.findFirst({ where: { id: 'default' } });
    const raw = (settings as any)?.trust_badge_catalog;
    const catalog = Array.isArray(raw) ? raw : [];
    const badges = catalog
      .filter((b: any) => b && b.active !== false)
      .map((b: any, idx: number) => ({
        id: Number(b.id) || idx + 1,
        nameEn: String(b.nameEn || ''),
        nameBn: String(b.nameBn || ''),
        icon: String(b.icon || 'shield'),
        slug: String(b.slug || ''),
        description: String(b.description || ''),
        sortOrder: Number(b.sortOrder ?? idx) || 0,
        active: true,
      }))
      .sort((a: any, b: any) => a.sortOrder - b.sortOrder);

    const rows = await prisma.productAttribute.findMany({
      where: { attrKey: TRUST_BADGE_ATTR },
      select: { attrValue: true },
    });
    const counts = new Map<number, number>();
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.attrValue || '[]');
        if (!Array.isArray(parsed)) continue;
        for (const n of parsed) {
          const id = Number(n);
          if (!Number.isFinite(id) || id <= 0) continue;
          counts.set(id, (counts.get(id) || 0) + 1);
        }
      } catch {
        /* ignore */
      }
    }

    res.json({
      badges: badges.map((b: any) => ({ ...b, productCount: counts.get(b.id) || 0 })),
    });
  } catch (err: any) {
    console.error('[trust-badges public] failed:', err);
    res.json({ badges: [] });
  }
});

export default router;
