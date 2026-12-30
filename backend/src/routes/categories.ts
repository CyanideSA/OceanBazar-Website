import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { routeParam } from '../utils/params';
import { cacheResponse } from '../cache/cacheMiddleware';
import { CategoryListResponseSchema } from '../contracts/category.contract';
import { parseContract } from '../lib/contractValidate';

const router = Router();
const categoryCache = cacheResponse({ ttlSeconds: 1800, keyPrefix: 'bff:categories' });

// GET /api/categories — full two-level tree + curated homepage category IDs (cached 30 min)
router.get('/', categoryCache, async (_req: Request, res: Response) => {
  const childInclude = {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      children: { orderBy: { sortOrder: 'asc' as const } },
    },
  };

  const [categories, hpSetting] = await Promise.all([
    prisma.category.findMany({
      where: { parentId: null },
      include: {
        children: childInclude,
      },
      orderBy: { sortOrder: 'asc' },
    }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (prisma as any).site_settings.findFirst({ where: { key: 'homepage_categories' } }).catch(() => null),
  ]);

  let homepageCategoryIds: string[] | null = null;
  if (hpSetting?.value != null) {
    try {
      const parsed = JSON.parse(String(hpSetting.value));
      if (Array.isArray(parsed)) {
        homepageCategoryIds = parsed.map((id) => String(id).trim()).filter(Boolean);
      }
    } catch {
      homepageCategoryIds = null;
    }
  }

  res.json(parseContract(CategoryListResponseSchema, { categories, homepageCategoryIds }, 'categories.list'));
});

// GET /api/categories/:id
router.get('/:id', async (req: Request, res: Response) => {
  const category = await prisma.category.findUnique({
    where: { id: routeParam(req.params.id) },
    include: { children: true, parent: true },
  });
  if (!category) { res.status(404).json({ error: 'Category not found' }); return; }
  res.json({ category });
});

export default router;
