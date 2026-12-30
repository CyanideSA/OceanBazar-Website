/**
 * Admin Studio — catalog tree, full product editor, brands, coupons, shipments list.
 */
import { Router, Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { requireAdmin, requireRole } from '../../middleware/auth';
import { canViewProfitAndFinance } from '../../middleware/rbac';
import { runBanglishSmartSearch } from '../../services/banglishSearchService';
import { routeParam } from '../../utils/params';
import { uploadImage, uploadMedia } from '../../services/cloudinaryService';
import { generateEntityId, generateSlug } from '../../utils/hexId';
import { invalidateCache, invalidateStorefrontCatalogCache } from '../../cache/cacheMiddleware';
import sanitizeHtml from 'sanitize-html';
import { appendFileSync } from 'fs';
import { join } from 'path';
import { prisma } from '../../lib/prisma';

const ALLOWED_HTML: sanitizeHtml.IOptions = {
  allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li',
    'table', 'thead', 'tbody', 'tr', 'td', 'th', 'img', 'a', 'h2', 'h3', 'span', 'div', 'blockquote'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'style', 'width', 'height'],
    span: ['style'],
    td: ['style'],
    th: ['style'],
    div: ['style'],
    table: ['style'],
    p: ['style'],
    h2: ['style'],
    h3: ['style'],
  },
  allowedSchemes: ['http', 'https'],
};

const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prismaAny = prisma as any;

/** Prisma rejects plain `null` for Json? — use DbNull instead. */
function jsonOrDbNull(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === null || value === undefined) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

router.use(requireAdmin);

/**
 * After any mutating request that touches products, purge the relevant
 * Redis cache prefixes so storefront reads are never stale.
 */
router.use('/products', (req: Request, res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        Promise.all([
          invalidateCache('bff:products'),
          invalidateCache('bff:product-detail'),
          invalidateCache('bff:product-compare'),
          invalidateCache('bff:product-filters'),
        ]).catch(() => { /* non-fatal */ });
      }
    });
  }
  next();
});

// ─── Catalog tree (DB) — category → subcategory → products ───────────────────

router.get('/catalog-tree', async (_req: Request, res: Response) => {
  const tree = await prismaAny.category.findMany({
    where: { parentId: null },
    orderBy: { sortOrder: 'asc' },
    include: {
      children: {
        orderBy: { sortOrder: 'asc' },
        include: {
          productCategories: {
            include: {
              product: {
                select: {
                  id: true,
                  titleEn: true,
                  titleBn: true,
                  status: true,
                  stock: true,
                  brand: true,
                  isFeatured: true,
                  importSource: true,
                },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
        },
      },
    },
  });
  res.json({ tree });
});

// ─── Brands CRUD ─────────────────────────────────────────────────────────────

async function uniqueBrandSlug(nameEn: string, excludeId?: string): Promise<string> {
  const base = generateSlug(nameEn) || `brand-${Date.now()}`;
  let candidate = base;
  let n = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.brand.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${base}-${n++}`;
  }
}

router.get('/brands', async (req: Request, res: Response) => {
  try {
    const search = String(req.query.q || '').trim();
    const where: any = {};
    if (search) {
      where.OR = [
        { nameEn: { contains: search, mode: 'insensitive' } },
        { nameBn: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
      ];
    }
    const brands = await prisma.brand.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
    res.json({ brands });
  } catch (err: any) {
    console.error('[admin/brands GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to load brands' });
  }
});

router.get('/brands/search', async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || '').trim();
    const brands = await prisma.brand.findMany({
      where: q ? { OR: [{ nameEn: { contains: q, mode: 'insensitive' } }, { nameBn: { contains: q, mode: 'insensitive' } }] } : {},
      orderBy: { nameEn: 'asc' },
      take: 20,
    });
    res.json({ brands });
  } catch (err: any) {
    console.error('[admin/brands/search GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to search brands' });
  }
});

router.get('/brands/:id', async (req: Request, res: Response) => {
  try {
    const brand = await prisma.brand.findUnique({
      where: { id: routeParam(req.params.id) },
      include: { _count: { select: { products: true } } },
    });
    if (!brand) { res.status(404).json({ error: 'Brand not found' }); return; }
    res.json({ brand });
  } catch (err: any) {
    console.error('[admin/brands/:id GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to load brand' });
  }
});

router.post('/brands', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { nameEn, nameBn, logoUrl, sortOrder, active } = req.body as {
      nameEn?: string;
      nameBn?: string;
      logoUrl?: string | null;
      sortOrder?: number;
      active?: boolean;
    };
    const trimmedEn = String(nameEn || '').trim();
    if (!trimmedEn) {
      res.status(400).json({ error: 'Brand name (English) is required' });
      return;
    }
    const slug = await uniqueBrandSlug(trimmedEn);
    const brand = await prisma.brand.create({
      data: {
        id: generateEntityId(),
        nameEn: trimmedEn,
        nameBn: String(nameBn || '').trim() || trimmedEn,
        slug,
        logoUrl: logoUrl || null,
        sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0,
        active: active !== false,
      },
      include: { _count: { select: { products: true } } },
    });
    void invalidateCache('bff:brands');
    void invalidateStorefrontCatalogCache();
    res.status(201).json({ brand });
  } catch (err: any) {
    console.error('[admin/brands POST]', err);
    res.status(500).json({ error: err?.message || 'Failed to create brand' });
  }
});

router.put('/brands/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const id = routeParam(req.params.id);
    const existing = await prisma.brand.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Brand not found' });
      return;
    }
    const { nameEn, nameBn, logoUrl, sortOrder, active } = req.body as {
      nameEn?: string;
      nameBn?: string;
      logoUrl?: string | null;
      sortOrder?: number;
      active?: boolean;
    };
    const nextNameEn = nameEn !== undefined ? String(nameEn).trim() : existing.nameEn;
    if (!nextNameEn) {
      res.status(400).json({ error: 'Brand name (English) cannot be empty' });
      return;
    }
    const nameChanged = nextNameEn !== existing.nameEn;
    const nextSlug = nameChanged ? await uniqueBrandSlug(nextNameEn, id) : existing.slug;
    const nextNameBn =
      nameBn !== undefined
        ? (String(nameBn).trim() || nextNameEn)
        : (nameChanged && existing.nameBn === existing.nameEn ? nextNameEn : existing.nameBn);

    const brand = await prisma.$transaction(async (tx) => {
      const updated = await tx.brand.update({
        where: { id },
        data: {
          nameEn: nextNameEn,
          nameBn: nextNameBn,
          slug: nextSlug,
          ...(logoUrl !== undefined && { logoUrl: logoUrl || null }),
          ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) || 0 }),
          ...(active !== undefined && { active: Boolean(active) }),
        },
        include: { _count: { select: { products: true } } },
      });

      if (nameChanged || logoUrl !== undefined) {
        // Sync denormalized products.brand / brandLogoUrl for all products linked to this brand
        await tx.product.updateMany({
          where: {
            OR: [
              { brandId: id },
              { brand: { equals: existing.nameEn, mode: 'insensitive' } },
            ],
          },
          data: {
            brandId: id,
            brand: nextNameEn,
            ...(logoUrl !== undefined && { brandLogoUrl: logoUrl || null }),
          },
        });
      }

      return updated;
    });

    void invalidateCache('bff:brands');
    void invalidateStorefrontCatalogCache();
    res.json({ brand });
  } catch (err: any) {
    console.error('[admin/brands PUT]', err);
    res.status(500).json({ error: err?.message || 'Failed to update brand' });
  }
});

router.delete('/brands/:id', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    await prisma.brand.update({ where: { id: routeParam(req.params.id) }, data: { active: false } });
    void invalidateCache('bff:brands');
    void invalidateStorefrontCatalogCache();
    res.json({ message: 'Brand deactivated' });
  } catch (err: any) {
    console.error('[admin/brands DELETE]', err);
    res.status(500).json({ error: err?.message || 'Failed to deactivate brand' });
  }
});

// ─── Product detail (full) ───────────────────────────────────────────────────

router.get('/products/:id', async (req: Request, res: Response) => {
  const product = await prisma.product.findUnique({
    where: { id: routeParam(req.params.id) },
    include: { pricing: true, productAssets: { orderBy: { sortOrder: 'asc' } }, productCategories: { include: { category: true } } },
  });
  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  const safeProduct: any = { ...product };
  if (!canViewProfitAndFinance(req.admin?.role)) {
    delete safeProduct.costPrice;
  } else if (safeProduct.costPrice != null) {
    safeProduct.costPrice = Number(safeProduct.costPrice);
  }
  res.json({ product: safeProduct });
});

// ─── Product update (full: pricing + images + flags) ─────────────────────────

router.put('/products/:id', requireRole('super_admin', 'admin', 'moderator'), async (req: Request, res: Response) => {
  try {
  const id = routeParam(req.params.id);
  const b = req.body as {
    titleEn?: string;
    titleBn?: string;
    descriptionEn?: string;
    descriptionBn?: string;
    categoryId?: string;
    brand?: string | null;
    brandLogoUrl?: string | null;
    brandId?: string | null;
    sku?: string | null;
    pricingMode?: 'non_tiered' | 'tiered';
    moq?: number;
    stock?: number;
    costPrice?: number | null;
    lowStockThreshold?: number | null;
    tags?: string[];
    status?: 'active' | 'published' | 'draft' | 'archived' | 'suspended';
    isFeatured?: boolean;
    isBestSeller?: boolean;
    isBestRated?: boolean;
    seoTitle?: string | null;
    seoDescription?: string | null;
    weight?: number | null;
    weightUnit?: string | null;
    specifications?: string | unknown[] | Record<string, unknown> | null;
    attributesExtra?: string | unknown[] | Record<string, unknown> | null;
    retail?: {
      price: number;
      compareAt?: number | null;
      tier1MinQty?: number | null;
      tier1Discount?: number | null;
      tier2MinQty?: number | null;
      tier2Discount?: number | null;
      tier3MinQty?: number | null;
      tier3Discount?: number | null;
      tierBands?: unknown;
    };
    wholesale?: {
      price: number;
      compareAt?: number | null;
      tier1MinQty?: number | null;
      tier1Discount?: number | null;
      tier2MinQty?: number | null;
      tier2Discount?: number | null;
      tier3MinQty?: number | null;
      tier3Discount?: number | null;
      tierBands?: unknown;
    } | null;
    productAssets?: Array<{
      id?: number;
      url: string;
      publicId?: string;
      assetType?: 'image' | 'video';
      isPrimary?: boolean;
      sortOrder?: number;
      altEn?: string | null;
      altBn?: string | null;
      colorKey?: string | null;
      fileSize?: number | null;
      mimeType?: string | null;
    }>;
  };

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  await prisma.$transaction(async (tx) => {
    let resolvedBrandId = b.brandId;
    let resolvedBrandName = b.brand;
    let resolvedBrandLogoUrl = b.brandLogoUrl;

    if (b.brandId !== undefined) {
      if (b.brandId) {
        const brandRow = await tx.brand.findUnique({ where: { id: b.brandId } });
        if (brandRow) {
          resolvedBrandId = brandRow.id;
          resolvedBrandName = brandRow.nameEn;
          if (resolvedBrandLogoUrl === undefined) resolvedBrandLogoUrl = brandRow.logoUrl;
        }
      } else {
        resolvedBrandId = null;
      }
    }

    await (tx as any).product.update({
      where: { id },
      data: {
        ...(b.titleEn !== undefined && { titleEn: b.titleEn }),
        ...(b.titleBn !== undefined && { titleBn: b.titleBn }),
        ...(b.descriptionEn !== undefined && { descriptionEn: b.descriptionEn ? sanitizeHtml(b.descriptionEn, ALLOWED_HTML) : b.descriptionEn }),
        ...(b.descriptionBn !== undefined && { descriptionBn: b.descriptionBn ? sanitizeHtml(b.descriptionBn, ALLOWED_HTML) : b.descriptionBn }),
        ...(resolvedBrandName !== undefined && { brand: resolvedBrandName }),
        ...(resolvedBrandId !== undefined && { brandId: resolvedBrandId }),
        ...(resolvedBrandLogoUrl !== undefined && { brandLogoUrl: resolvedBrandLogoUrl }),
        ...(b.sku !== undefined && { sku: b.sku }),
        ...(b.pricingMode !== undefined && { pricingMode: b.pricingMode }),
        ...(b.moq !== undefined && { moq: b.moq }),
        ...(b.stock !== undefined && { stock: b.stock }),
        ...(canViewProfitAndFinance(req.admin?.role) && b.costPrice !== undefined && {
          costPrice: b.costPrice === null || b.costPrice === ('' as any) ? null : Number(b.costPrice),
        }),
        ...(b.lowStockThreshold !== undefined && b.lowStockThreshold !== null && {
          lowStockThreshold: Math.max(0, Math.floor(Number(b.lowStockThreshold))),
        }),
        ...(b.status !== undefined && { status: b.status }),
        ...(b.isFeatured !== undefined && { isFeatured: b.isFeatured }),
        ...(b.isBestSeller !== undefined && { isBestSeller: b.isBestSeller }),
        ...(b.isBestRated !== undefined && { isBestRated: b.isBestRated }),
        ...(b.seoTitle !== undefined && { seoTitle: b.seoTitle }),
        ...(b.seoDescription !== undefined && { seoDescription: b.seoDescription }),
        ...(b.weight !== undefined && { weight: b.weight }),
        ...(b.weightUnit !== undefined && { weightUnit: b.weightUnit }),
        ...(b.specifications !== undefined && { specifications: jsonOrDbNull(b.specifications) }),
        ...(b.attributesExtra !== undefined && { attributesExtra: jsonOrDbNull(b.attributesExtra) }),
      },
    });

    // Update product_category_map if categoryId provided
    if (b.categoryId) {
      const cat = await tx.category.findUnique({ where: { id: b.categoryId } });
      if (cat) {
        await (tx as any).productCategoryMap.deleteMany({ where: { productId: id } });
        await (tx as any).productCategoryMap.create({
          data: { productId: id, categoryId: b.categoryId, isPrimary: true, sortOrder: 0 },
        });
      }
    }

    if (b.productAssets) {
      await tx.productAsset.deleteMany({ where: { productId: id } });
      if (b.productAssets.length) {
        await tx.productAsset.createMany({
          data: b.productAssets.map((img, i) => ({
            productId: id,
            url: img.url,
            assetType: img.assetType ?? 'image',
            isPrimary: img.isPrimary ?? i === 0,
            sortOrder: img.sortOrder ?? i,
            altEn: img.altEn ?? null,
            altBn: img.altBn ?? null,
            colorKey: img.colorKey ?? null,
            fileSize: img.fileSize != null ? BigInt(img.fileSize) : null,
            mimeType: img.mimeType ?? null,
          })),
        });
      }
    }

    if (b.retail || b.wholesale !== undefined) {
      await tx.productPricing.deleteMany({ where: { productId: id } });
      const rows: {
        productId: string;
        customerType: 'retail' | 'wholesale';
        price: number;
        compareAt: number | null;
        tier1MinQty: number | null;
        tier1Discount: number | null;
        tier2MinQty: number | null;
        tier2Discount: number | null;
        tier3MinQty: number | null;
        tier3Discount: number | null;
        tierBands?: Prisma.InputJsonValue;
      }[] = [];

      function normalizedBands(br: { tierBands?: unknown }): Prisma.InputJsonValue | undefined {
        const raw = br.tierBands;
        if (!raw || !Array.isArray(raw) || raw.length < 1) return undefined;
        return raw as unknown as Prisma.InputJsonValue;
      }

      if (b.retail) {
        rows.push({
          productId: id,
          customerType: 'retail',
          price: b.retail.price,
          compareAt: b.retail.compareAt ?? null,
          tier1MinQty: b.retail.tier1MinQty !== undefined ? b.retail.tier1MinQty : null,
          tier1Discount: b.retail.tier1Discount !== undefined ? b.retail.tier1Discount : null,
          tier2MinQty: b.retail.tier2MinQty !== undefined ? b.retail.tier2MinQty : null,
          tier2Discount: b.retail.tier2Discount !== undefined ? b.retail.tier2Discount : null,
          tier3MinQty: b.retail.tier3MinQty !== undefined ? b.retail.tier3MinQty : null,
          tier3Discount: b.retail.tier3Discount !== undefined ? b.retail.tier3Discount : null,
          tierBands: normalizedBands(b.retail),
        });
      }
      if (b.wholesale) {
        rows.push({
          productId: id,
          customerType: 'wholesale',
          price: b.wholesale.price,
          compareAt: b.wholesale.compareAt ?? null,
          tier1MinQty: b.wholesale.tier1MinQty !== undefined ? b.wholesale.tier1MinQty : null,
          tier1Discount: b.wholesale.tier1Discount !== undefined ? b.wholesale.tier1Discount : null,
          tier2MinQty: b.wholesale.tier2MinQty !== undefined ? b.wholesale.tier2MinQty : null,
          tier2Discount: b.wholesale.tier2Discount !== undefined ? b.wholesale.tier2Discount : null,
          tier3MinQty: b.wholesale.tier3MinQty !== undefined ? b.wholesale.tier3MinQty : null,
          tier3Discount: b.wholesale.tier3Discount !== undefined ? b.wholesale.tier3Discount : null,
          tierBands: normalizedBands(b.wholesale),
        });
      }
      if (rows.length) await tx.productPricing.createMany({ data: rows });
    }
  });

  const product = await prisma.product.findUnique({
    where: { id },
    include: { pricing: true, productAssets: { orderBy: { sortOrder: 'asc' } }, productCategories: { include: { category: true } } },
  });
  void invalidateStorefrontCatalogCache();
  res.json({ product });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : 'Product update failed';
    console.error('[studio] PUT /products/:id failed:', code, message);
    if (code === 'P2022' || code === 'P2021') {
      res.status(500).json({ error: message, code, hint: 'run migrations' });
      return;
    }
    if (code === 'P2002' || code === 'P2003') {
      res.status(409).json({ error: message, code });
      return;
    }
    res.status(500).json({ error: message, code });
  }
});

// ─── Move product (drag-drop category change) ────────────────────────────────

async function assignProductCategory(productId: string, categoryId: string): Promise<void> {
  await prismaAny.productCategoryMap.deleteMany({ where: { productId } });
  await prismaAny.productCategoryMap.create({
    data: { productId, categoryId, isPrimary: true, sortOrder: 0 },
  });
}

router.patch('/products/:id/category', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const { categoryId } = req.body as { categoryId: string };
  const productId = routeParam(req.params.id);
  if (!categoryId) { res.status(400).json({ error: 'categoryId required' }); return; }
  const cat = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!cat) { res.status(404).json({ error: 'Category not found' }); return; }
  await assignProductCategory(productId, categoryId);
  const product = await prismaAny.product.findUnique({
    where: { id: productId },
    include: { productCategories: { include: { category: true } } },
  });
  res.json({ product });
});

router.patch('/products/:id/move', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const { categoryId } = req.body as { categoryId: string };
  const productId = routeParam(req.params.id);
  if (!categoryId) { res.status(400).json({ error: 'categoryId required' }); return; }
  const cat = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!cat) { res.status(404).json({ error: 'Category not found' }); return; }
  await assignProductCategory(productId, categoryId);
  const product = await prismaAny.product.findUnique({
    where: { id: productId },
    include: { productCategories: { include: { category: true } } },
  });
  res.json({ product });
});

// ─── Categories update / delete ──────────────────────────────────────────────

router.put('/categories/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const { name, nameEn, nameBn, parentId, icon, imageUrl, sortOrder } = req.body as {
    name?: string;
    nameEn?: string;
    nameBn?: string;
    parentId?: string | null;
    icon?: string | null;
    imageUrl?: string | null;
    sortOrder?: number;
  };
  const id = routeParam(req.params.id);
  if (parentId === id) {
    res.status(400).json({ error: 'Category cannot be its own parent' });
    return;
  }
  const resolvedNameEn = nameEn !== undefined ? nameEn : name;
  const category = await prisma.category.update({
    where: { id },
    data: {
      ...(resolvedNameEn !== undefined && { nameEn: String(resolvedNameEn).trim() }),
      ...(nameBn !== undefined && { nameBn: String(nameBn).trim() }),
      ...(parentId !== undefined && { parentId }),
      ...(icon !== undefined && { icon: icon ? String(icon).trim() : null }),
      ...(imageUrl !== undefined && { imageUrl: imageUrl ? String(imageUrl).trim() : null }),
      ...(sortOrder !== undefined && { sortOrder }),
    },
  });
  void invalidateCache('bff:categories');
  void invalidateStorefrontCatalogCache();
  res.json({ category });
});

router.delete('/categories/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const id = routeParam(req.params.id);
    const category = await prisma.category.findUnique({
      where: { id },
      select: { id: true, nameEn: true, parentId: true },
    });
    if (!category) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Reparent direct child subcategories to this category's parent (or root if top-level)
      const movedChildren = await tx.category.updateMany({
        where: { parentId: id },
        data: { parentId: category.parentId ?? null },
      });

      // 2. Preserve product category links: reparent products to parentId if present, then unlink deleted category
      const existingMaps = await tx.productCategoryMap.findMany({
        where: { categoryId: id },
        select: { productId: true },
      });
      if (category.parentId && existingMaps.length > 0) {
        const productIds = existingMaps.map((m) => m.productId);
        const alreadyOnParent = await tx.productCategoryMap.findMany({
          where: { categoryId: category.parentId, productId: { in: productIds } },
          select: { productId: true },
        });
        const existingSet = new Set(alreadyOnParent.map((m) => m.productId));
        const toCreate = productIds
          .filter((pid) => !existingSet.has(pid))
          .map((productId) => ({ productId, categoryId: category.parentId! }));
        if (toCreate.length > 0) {
          await tx.productCategoryMap.createMany({ data: toCreate, skipDuplicates: true });
        }
      }
      await tx.productCategoryMap.deleteMany({ where: { categoryId: id } });

      // 3. Clear any AdsPage references pointing to this category
      await (tx as any).adsPage
        ?.updateMany({
          where: { categoryId: id },
          data: { categoryId: category.parentId ?? null },
        })
        .catch(() => {});

      // 4. Delete the category itself
      await tx.category.delete({ where: { id } });

      return {
        movedSubcategories: movedChildren.count,
        movedProducts: existingMaps.length,
        newParentId: category.parentId ?? null,
      };
    });

    void invalidateCache('bff:categories');
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true, ...result });
  } catch (err: any) {
    console.error('[studio] DELETE /categories/:id failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to delete category' });
  }
});

// (Coupons CRUD is mounted on /api/admin/coupons via routes/admin/coupons.ts)

// ─── Shipments (list + status) ───────────────────────────────────────────────

router.get('/shipments', async (_req: Request, res: Response) => {
  const shipments = await prisma.shipment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          user: { select: { name: true, email: true, phone: true } },
        },
      },
    },
  });
  res.json({ shipments });
});

router.put('/shipments/:id', async (req: Request, res: Response) => {
  const { status, estimatedDelivery } = req.body as {
    status?: string;
    estimatedDelivery?: string | null;
  };
  const shipment = await prisma.shipment.update({
    where: { id: routeParam(req.params.id) },
    data: {
      ...(status && { status: status as 'pending' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'returned' }),
      ...(estimatedDelivery !== undefined && {
        estimatedDelivery: estimatedDelivery ? new Date(estimatedDelivery) : null,
      }),
    },
  });
  res.json({ shipment });
});

// ─── Product detail alias ────────────────────────────────────────────────────

router.get('/products/:id/detail', async (req: Request, res: Response) => {
  try {
    const product = await prismaAny.product.findUnique({
      where: { id: routeParam(req.params.id) },
      include: {
        pricing: true,
        brandRelation: true,
        productAssets: { orderBy: { sortOrder: 'asc' } },
        productCategories: { include: { category: true } },
        productTags: { include: { tags: true } },
        variants: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!product) { res.status(404).json({ error: 'Product not found' }); return; }
    res.json({ product });
  } catch (err: unknown) {
    console.error('[studio] GET /products/:id/detail failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load product detail' });
  }
});

// ─── Product Assets ──────────────────────────────────────────────────────────

router.get('/products/:id/assets', async (req: Request, res: Response) => {
  const assets = await prisma.productAsset.findMany({
    where: { productId: routeParam(req.params.id) },
    orderBy: { sortOrder: 'asc' },
  });
  res.json({ assets });
});

router.post('/products/:id/assets/upload', requireRole('super_admin', 'admin'), memUpload.single('file'), async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    if (!req.file) { res.status(400).json({ error: 'No file' }); return; }
    const mime = req.file.mimetype || '';
    const requestedType = String(req.body.assetType || '').toLowerCase();
    const isVideo = requestedType === 'video' || mime.startsWith('video/');
    const rt: 'image' | 'video' | 'auto' = isVideo ? 'video' : mime.startsWith('image/') ? 'image' : 'auto';
    const uploaded = await uploadMedia(req.file.buffer, isVideo ? 'products/videos' : 'products', { resourceType: rt });
    const count = await prisma.productAsset.count({ where: { productId } });
    const assetType = isVideo ? 'video' : (requestedType || 'image');
    const shouldBePrimary = !isVideo && (req.body.isPrimary === 'true' || count === 0);
    const asset = await prisma.productAsset.create({
      data: {
        productId,
        url: uploaded.secureUrl || uploaded.url,
        assetType,
        isPrimary: shouldBePrimary,
        sortOrder: count,
        mimeType: mime || null,
        fileSize: req.file.size ? BigInt(req.file.size) : null,
      },
    });
    void invalidateStorefrontCatalogCache();
    res.status(201).json({
      asset: {
        ...asset,
        fileSize: asset.fileSize != null ? Number(asset.fileSize) : null,
      },
    });
  } catch (err: any) {
    console.error('[studio] POST /products/:id/assets/upload failed:', err?.message || err);
    res.status(err?.http_code && err.http_code >= 400 && err.http_code < 500 ? err.http_code : 500).json({
      error: err?.message || 'Asset upload failed',
    });
  }
});

router.put('/products/:id/assets/:assetId', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    const assetId = parseInt(routeParam(req.params.assetId), 10);
    if (!Number.isFinite(assetId)) { res.status(400).json({ error: 'Invalid assetId' }); return; }
    const { url, assetType, isPrimary, sortOrder, altEn, altBn } = req.body || {};
    if (isPrimary === true) {
      await prisma.productAsset.updateMany({ where: { productId, assetType: 'image' }, data: { isPrimary: false } });
    }
    const asset = await prisma.productAsset.update({
      where: { id: assetId },
      data: {
        ...(url !== undefined && { url }),
        ...(assetType !== undefined && { assetType }),
        ...(isPrimary !== undefined && { isPrimary: Boolean(isPrimary) }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
        ...(altEn !== undefined && { altEn }),
        ...(altBn !== undefined && { altBn }),
      },
    });
    void invalidateStorefrontCatalogCache();
    res.json({ asset: { ...asset, fileSize: asset.fileSize != null ? Number(asset.fileSize) : null } });
  } catch (err: any) {
    console.error('[studio] PUT /products/:id/assets/:assetId failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to update asset' });
  }
});

router.delete('/products/:id/assets/:assetId', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const assetId = parseInt(routeParam(req.params.assetId), 10);
    if (!Number.isFinite(assetId)) { res.status(400).json({ error: 'Invalid assetId' }); return; }
    await prisma.productAsset.delete({ where: { id: assetId } });
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[studio] DELETE /products/:id/assets/:assetId failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to delete asset' });
  }
});

router.patch('/products/:id/assets/reorder', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const items = Array.isArray(req.body) ? (req.body as Array<{ id: number | string; sortOrder: number }>) : [];
    await Promise.all(
      items
        .map((item) => ({ id: Number(item.id), sortOrder: Number(item.sortOrder) }))
        .filter((item) => Number.isFinite(item.id))
        .map((item) => prisma.productAsset.update({ where: { id: item.id }, data: { sortOrder: item.sortOrder } })),
    );
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[studio] PATCH /products/:id/assets/reorder failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to reorder assets' });
  }
});

// ─── Product Pricing ─────────────────────────────────────────────────────────

router.get('/products/:id/pricing', async (req: Request, res: Response) => {
  const pricing = await prisma.productPricing.findMany({ where: { productId: routeParam(req.params.id) } });
  res.json({ pricing });
});

router.post('/products/:id/pricing', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const productId = routeParam(req.params.id);
  const row = req.body as Record<string, unknown>;
  const existing = await prisma.productPricing.findFirst({ where: { productId, customerType: row.customerType as 'retail' | 'wholesale' } });
  let pricing;
  if (existing) {
    pricing = await prisma.productPricing.update({ where: { id: existing.id }, data: { ...row as any, productId } });
  } else {
    pricing = await prismaAny.productPricing.create({ data: { id: generateEntityId(), productId, ...row } });
  }
  res.json({ pricing });
});

router.put('/products/:id/pricing/replace', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const productId = routeParam(req.params.id);
  const rows = req.body as Array<Record<string, unknown>>;
  await prisma.productPricing.deleteMany({ where: { productId } });
  const created = await Promise.all(rows.map((r) => prismaAny.productPricing.create({ data: { id: generateEntityId(), productId, ...r } })));
  res.json({ pricing: created });
});

router.put('/products/:id/pricing/:rowId', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const pricing = await prisma.productPricing.update({ where: { id: parseInt(routeParam(req.params.rowId)) }, data: req.body });
  res.json({ pricing });
});

router.delete('/products/:id/pricing/:rowId', requireRole('super_admin'), async (req: Request, res: Response) => {
  await prisma.productPricing.delete({ where: { id: parseInt(routeParam(req.params.rowId)) } });
  res.json({ ok: true });
});

// ─── Product Tags ────────────────────────────────────────────────────────────

router.get('/products/:id/tags', async (req: Request, res: Response) => {
  const productTags = await prismaAny.productTag.findMany({
    where: { productId: routeParam(req.params.id) },
    include: { tags: true },
  });
  res.json({ tags: productTags });
});

router.put('/products/:id/tags', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    const rawIds = Array.isArray(req.body?.tagIds) ? req.body.tagIds : [];
    const tagIds = rawIds.map((t: unknown) => Number(t)).filter((n: number) => Number.isFinite(n));
    await prismaAny.productTag.deleteMany({ where: { productId } });
    if (tagIds.length) {
      await prismaAny.productTag.createMany({ data: tagIds.map((tagId: number) => ({ productId, tagId })), skipDuplicates: true });
    }
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[studio] PUT /products/:id/tags failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to update tags' });
  }
});

// ─── Product trust badges ────────────────────────────────────────────────────

function productIdParam(req: Request): string {
  const raw = routeParam(req.params.id).trim();
  return /^[0-9a-f]{8}$/i.test(raw) ? raw.toUpperCase() : raw;
}

router.get('/products/:id/trust-badges', async (req: Request, res: Response) => {
  try {
    const productId = productIdParam(req);
    const links = await prismaAny.productTrustBadge.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
      include: { badge: true },
    });
    const badges = links
      .map((link: { badge?: Record<string, unknown> | null; sortOrder?: number }) => link.badge)
      .filter(Boolean);
    res.json({
      badges,
      badgeIds: links.map((link: { badgeId: string }) => link.badgeId),
    });
  } catch (err: any) {
    console.error('[studio] GET /products/:id/trust-badges failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to load product trust badges' });
  }
});

router.put('/products/:id/trust-badges', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = productIdParam(req);
    const badgeIds = Array.isArray(req.body?.badgeIds)
      ? [...new Set((req.body.badgeIds as unknown[]).map((id) => String(id || '').trim()).filter(Boolean))]
      : null;
    if (!badgeIds) {
      res.status(400).json({ error: 'badgeIds must be an array' });
      return;
    }
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    if (badgeIds.length) {
      const found = await prismaAny.trustBadge.findMany({
        where: { id: { in: badgeIds } },
        select: { id: true },
      });
      const foundSet = new Set(found.map((b: { id: string }) => b.id));
      const missing = badgeIds.filter((id) => !foundSet.has(id));
      if (missing.length) {
        res.status(400).json({ error: 'Unknown trust badges', missing });
        return;
      }
    }
    await prismaAny.$transaction([
      prismaAny.productTrustBadge.deleteMany({ where: { productId } }),
      ...(badgeIds.length
        ? [prismaAny.productTrustBadge.createMany({
            data: badgeIds.map((badgeId, sortOrder) => ({ productId, badgeId, sortOrder })),
            skipDuplicates: true,
          })]
        : []),
    ]);
    res.json({ ok: true, badgeIds });
  } catch (err: any) {
    console.error('[studio] PUT /products/:id/trust-badges failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to update product trust badges' });
  }
});

router.get('/products/:id/blog-posts', async (req: Request, res: Response) => {
  try {
    const productId = productIdParam(req);
    const links = await prismaAny.blogPostProduct.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
      include: {
        post: {
          select: {
            id: true,
            slug: true,
            titleEn: true,
            titleBn: true,
            coverImageUrl: true,
            status: true,
            isPinned: true,
            publishedAt: true,
          },
        },
      },
    });
    const posts = links.map((link: { post?: Record<string, unknown> | null }) => link.post).filter(Boolean);
    res.json({
      posts,
      postIds: links.map((link: { postId: string }) => link.postId),
    });
  } catch (err: any) {
    console.error('[studio] GET /products/:id/blog-posts failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to load product blog posts' });
  }
});

router.put('/products/:id/blog-posts', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = productIdParam(req);
    const postIds = Array.isArray(req.body?.postIds)
      ? [...new Set((req.body.postIds as unknown[]).map((id) => String(id || '').trim()).filter(Boolean))]
      : null;
    if (!postIds) {
      res.status(400).json({ error: 'postIds must be an array' });
      return;
    }
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    if (postIds.length) {
      const found = await prismaAny.blogPost.findMany({
        where: { id: { in: postIds } },
        select: { id: true },
      });
      const foundSet = new Set(found.map((p: { id: string }) => p.id));
      const missing = postIds.filter((id) => !foundSet.has(id));
      if (missing.length) {
        res.status(400).json({ error: 'Unknown blog posts', missing });
        return;
      }
    }
    await prismaAny.$transaction([
      prismaAny.blogPostProduct.deleteMany({ where: { productId } }),
      ...(postIds.length
        ? [prismaAny.blogPostProduct.createMany({
            data: postIds.map((postId, sortOrder) => ({ productId, postId, sortOrder })),
            skipDuplicates: true,
          })]
        : []),
    ]);
    try {
      const { invalidateCache, invalidateStorefrontCatalogCache } = await import('../../cache/cacheMiddleware');
      await Promise.all([invalidateCache('bff:blog'), invalidateStorefrontCatalogCache()]);
    } catch { /* non-fatal */ }
    res.json({ ok: true, postIds });
  } catch (err: any) {
    console.error('[studio] PUT /products/:id/blog-posts failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to update product blog posts' });
  }
});

// ─── Product Variants ────────────────────────────────────────────────────────

router.get('/products/:id/variants', async (req: Request, res: Response) => {
  const variants = await prisma.productVariant.findMany({
    where: { productId: routeParam(req.params.id) },
    orderBy: { sortOrder: 'asc' },
  });
  res.json({ variants });
});

router.post('/products/:id/variants', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const variant = await prisma.productVariant.create({
    data: {
      id: generateEntityId(),
      productId: routeParam(req.params.id),
      sku: (b.sku as string | null) ?? null,
      nameEn: String(b.nameEn ?? b.name_en ?? ''),
      nameBn: String(b.nameBn ?? b.name_bn ?? b.nameEn ?? b.name_en ?? ''),
      attributes: (b.attributes ?? {}) as object,
      priceOverride: (b.priceOverride ?? b.price_override ?? null) as number | null,
      stock: Number(b.stock ?? 0),
      weight: (b.weight ?? null) as number | null,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : (b.is_active !== undefined ? Boolean(b.is_active) : true),
      sortOrder: Number(b.sortOrder ?? b.sort_order ?? 0),
    },
  });
  res.status(201).json({ variant });
});

router.put('/products/:id/variants/:variantId', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  if (b.sku !== undefined) data.sku = b.sku;
  if (b.nameEn !== undefined || b.name_en !== undefined) data.nameEn = String(b.nameEn ?? b.name_en ?? '');
  if (b.nameBn !== undefined || b.name_bn !== undefined) data.nameBn = String(b.nameBn ?? b.name_bn ?? '');
  if (b.attributes !== undefined) data.attributes = b.attributes;
  if (b.priceOverride !== undefined || b.price_override !== undefined) data.priceOverride = b.priceOverride ?? b.price_override ?? null;
  if (b.stock !== undefined) data.stock = Number(b.stock);
  if (b.weight !== undefined) data.weight = b.weight;
  if (b.isActive !== undefined || b.is_active !== undefined) data.isActive = Boolean(b.isActive ?? b.is_active);
  if (b.sortOrder !== undefined || b.sort_order !== undefined) data.sortOrder = Number(b.sortOrder ?? b.sort_order);
  const variant = await prisma.productVariant.update({
    where: { id: routeParam(req.params.variantId) },
    data,
  });
  res.json({ variant });
});

router.delete('/products/:id/variants/:variantId', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const variantId = routeParam(req.params.variantId);
    const orderRef = await prisma.orderItem.count({ where: { variantId } });
    if (orderRef > 0) {
      await prisma.productVariant.update({ where: { id: variantId }, data: { isActive: false } });
      res.json({ ok: true, softDeleted: true });
      return;
    }
    await prisma.productVariant.delete({ where: { id: variantId } });
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Variant delete failed';
    res.status(500).json({ error: message });
  }
});

/** Atomic replace used by adminApi.replaceProductVariants */
router.put('/products/:id/variants', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    const body = req.body as { variants?: Array<Record<string, unknown>> };
    const incoming = Array.isArray(body.variants) ? body.variants : Array.isArray(req.body) ? (req.body as Array<Record<string, unknown>>) : [];

    const existing = await prisma.productVariant.findMany({ where: { productId } });
    const keepIds = new Set(
      incoming
        .map((v) => (typeof v.id === 'string' ? v.id : null))
        .filter((id): id is string => Boolean(id)),
    );

    await prisma.$transaction(async (tx) => {
      for (const row of existing) {
        if (keepIds.has(row.id)) continue;
        const orderRef = await tx.orderItem.count({ where: { variantId: row.id } });
        if (orderRef > 0) {
          await tx.productVariant.update({ where: { id: row.id }, data: { isActive: false } });
        } else {
          await tx.productVariant.delete({ where: { id: row.id } });
        }
      }

      for (let i = 0; i < incoming.length; i++) {
        const v = incoming[i];
        const id = typeof v.id === 'string' && v.id.length ? v.id : generateEntityId();
        const data = {
          sku: (v.sku as string | null) ?? null,
          nameEn: String(v.nameEn ?? v.name_en ?? ''),
          nameBn: String(v.nameBn ?? v.name_bn ?? v.nameEn ?? v.name_en ?? ''),
          attributes: (v.attributes ?? {}) as object,
          priceOverride: (v.priceOverride ?? v.price_override ?? null) as number | null,
          compareAtPrice: (v.compareAtPrice ?? v.compare_at_price ?? null) as number | null,
          optionValueIds: jsonOrDbNull(v.optionValueIds ?? v.option_value_ids ?? null),
          assetIds: jsonOrDbNull(v.assetIds ?? v.asset_ids ?? null),
          stock: Number(v.stock ?? 0),
          weight: (v.weight ?? null) as number | null,
          isActive: v.isActive !== undefined ? Boolean(v.isActive) : v.is_active !== undefined ? Boolean(v.is_active) : true,
          sortOrder: Number(v.sortOrder ?? v.sort_order ?? i),
        };
        await tx.productVariant.upsert({
          where: { id },
          create: { id, productId, ...data },
          update: data,
        });
      }
    });

    const variants = await prisma.productVariant.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
    });
    void invalidateStorefrontCatalogCache();
    res.json({ variants });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Variants replace failed';
    console.error('[studio] PUT /products/:id/variants failed:', message);
    res.status(500).json({ error: message });
  }
});

// ─── Product Options (atomic replace) ────────────────────────────────────────

router.get('/products/:id/options', async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    const options = await prisma.productOption.findMany({
      where: { productId },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ options });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load options';
    res.status(500).json({ error: message });
  }
});

router.put('/products/:id/options', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.id);
    const body = req.body as { options?: Array<Record<string, unknown>> };
    const incoming = Array.isArray(body.options) ? body.options : [];

    await prisma.$transaction(async (tx) => {
      const existing = await tx.productOption.findMany({
        where: { productId },
        select: { id: true },
      });
      if (existing.length) {
        await tx.productOptionValue.deleteMany({ where: { optionId: { in: existing.map((o) => o.id) } } });
        await tx.productOption.deleteMany({ where: { productId } });
      }

      for (let i = 0; i < incoming.length; i++) {
        const opt = incoming[i];
        const optionId = typeof opt.id === 'string' && opt.id.length ? opt.id : `po_${generateEntityId()}`;
        await tx.productOption.create({
          data: {
            id: optionId,
            productId,
            nameEn: String(opt.nameEn ?? opt.name_en ?? ''),
            nameBn: (opt.nameBn ?? opt.name_bn ?? null) as string | null,
            kind: String(opt.kind ?? 'text'),
            sortOrder: Number(opt.sortOrder ?? opt.sort_order ?? i),
          },
        });
        const values = Array.isArray(opt.values) ? (opt.values as Array<Record<string, unknown>>) : [];
        for (let j = 0; j < values.length; j++) {
          const val = values[j];
          await tx.productOptionValue.create({
            data: {
              id: typeof val.id === 'string' && val.id.length ? val.id : `ov_${generateEntityId()}`,
              optionId,
              valueEn: String(val.valueEn ?? val.value_en ?? ''),
              valueBn: (val.valueBn ?? val.value_bn ?? null) as string | null,
              hex: (val.hex ?? null) as string | null,
              assetIds: jsonOrDbNull(val.assetIds ?? val.asset_ids ?? null),
              sortOrder: Number(val.sortOrder ?? val.sort_order ?? j),
            },
          });
        }
      }
    });

    const options = await prisma.productOption.findMany({
      where: { productId },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    });
    void invalidateStorefrontCatalogCache();
    res.json({ options });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Options replace failed';
    console.error('[studio] PUT /products/:id/options failed:', message);
    res.status(500).json({ error: message });
  }
});

// ─── Product Category Map ────────────────────────────────────────────────────

router.get('/products/:id/categories', async (req: Request, res: Response) => {
  const maps = await prismaAny.productCategoryMap.findMany({
    where: { productId: routeParam(req.params.id) },
    include: { category: true },
  });
  res.json({ categories: maps });
});

router.put('/products/:id/categories', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const productId = routeParam(req.params.id);
  const { categoryIds } = req.body as { categoryIds: string[] };
  await prismaAny.productCategoryMap.deleteMany({ where: { productId } });
  if (categoryIds?.length) {
    await prismaAny.productCategoryMap.createMany({
      data: categoryIds.map((cid, i) => ({ productId, categoryId: cid, isPrimary: i === 0, sortOrder: i })),
      skipDuplicates: true,
    });
  }
  res.json({ ok: true });
});

// ─── Product Metrics + Click tracking ───────────────────────────────────────

router.get('/products/:id/metrics', async (req: Request, res: Response) => {
  const metrics = await prismaAny.productMetrics.findUnique({ where: { productId: routeParam(req.params.id) } });
  res.json({ metrics: metrics || { productId: req.params.id, views: 0, totalOrders: 0, totalQuantitySold: 0, totalRevenue: 0 } });
});

router.post('/products/:id/track-click', async (req: Request, res: Response) => {
  const productId = routeParam(req.params.id);
  await prismaAny.productMetrics.upsert({
    where: { productId },
    update: { views: { increment: 1 } },
    create: { productId, views: 1 },
  });
  res.json({ ok: true });
});

// ─── Product Bulk Upload (CSV) ───────────────────────────────────────────────

router.post('/products/bulk-upload', requireRole('super_admin', 'admin'), memUpload.single('file'), async (req: Request, res: Response) => {
  if (!req.file) { res.status(400).json({ error: 'No file' }); return; }
  res.status(200).json({ message: 'Bulk upload received. Processing not yet implemented.', filename: req.file.originalname });
});

// ─── Catalog Search ──────────────────────────────────────────────────────────

router.get('/search', async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) { res.json({ products: [], categories: [] }); return; }
    const [smart, categories] = await Promise.all([
      runBanglishSmartSearch({ query: q, limit: 20, includeAllStatuses: true }),
      prisma.category.findMany({
        where: { OR: [{ nameEn: { contains: q, mode: 'insensitive' } }, { nameBn: { contains: q, mode: 'insensitive' } }] },
        select: { id: true, nameEn: true, nameBn: true, imageUrl: true, icon: true, parentId: true },
        take: 12,
      }),
    ]);
    res.json({
      products: smart.items.map((p) => ({
        id: p.id,
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        sku: p.sku,
        status: p.status,
        price: p.price,
        retailPrice: p.price,
        image: p.image,
        primaryImage: p.image,
        stock: p.stock,
      })),
      categories,
      expandedTerms: smart.expandedTerms,
    });
  } catch (err: any) {
    console.error('[admin/search]', err);
    res.status(500).json({ error: err?.message || 'Search failed' });
  }
});

// ─── Homepage Categories ─────────────────────────────────────────────────────

router.get('/homepage/categories', async (_req: Request, res: Response) => {
  try {
    const setting = await prisma.site_settings.findFirst({
      where: { id: 'default' },
      select: { page_content: true },
    });
    const pageContent =
      setting?.page_content && typeof setting.page_content === 'object' && !Array.isArray(setting.page_content)
        ? (setting.page_content as Record<string, unknown>)
        : {};
    const raw = pageContent.homepageFeaturedCategoryIds;
    const configured = Array.isArray(raw);
    const categoryIds = configured
      ? raw.map((id: unknown) => String(id).trim()).filter(Boolean)
      : null;
    res.json({ categoryIds, configured });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load homepage categories';
    console.error('[studio] GET /homepage/categories failed:', message);
    res.status(500).json({ error: message });
  }
});

router.post('/homepage/categories', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const raw = Array.isArray(req.body?.categoryIds) ? req.body.categoryIds : [];
    const categoryIds = [...new Set(raw.map((id: unknown) => String(id).trim()).filter(Boolean))];
    const existing = await prisma.site_settings.findFirst({
      where: { id: 'default' },
      select: { page_content: true },
    });
    const basePageContent =
      existing?.page_content && typeof existing.page_content === 'object' && !Array.isArray(existing.page_content)
        ? { ...(existing.page_content as Record<string, unknown>) }
        : {};
    const nextPageContent = {
      ...basePageContent,
      homepageFeaturedCategoryIds: categoryIds,
    };
    await prisma.site_settings.upsert({
      where: { id: 'default' },
      update: { page_content: nextPageContent as any },
      create: { id: 'default', page_content: nextPageContent as any },
    });
    void invalidateCache('bff:categories');
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true, categoryIds, configured: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save homepage categories';
    console.error('[studio] POST /homepage/categories failed:', message);
    res.status(500).json({ error: message });
  }
});

// ─── Banners ─────────────────────────────────────────────────────────────────

router.get('/banners', async (req: Request, res: Response) => {
  const productId = req.query.productId as string | undefined;
  const where = productId ? { productId } : {};
  const banners = await prisma.productBanner.findMany({ where, orderBy: { sortOrder: 'asc' } }).catch(() => []);
  res.json({ banners });
});

router.post('/banners', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { productId, categoryId, imageUrl, linkUrl, title, placement, sortOrder, enabled } = req.body || {};
    if (!imageUrl) { res.status(400).json({ error: 'imageUrl is required' }); return; }
    const banner = await prisma.productBanner.create({
      data: {
        productId: productId ?? null,
        categoryId: categoryId ?? null,
        imageUrl,
        linkUrl: linkUrl ?? null,
        title: title ?? null,
        placement: placement ?? 'ALL',
        sortOrder: Number(sortOrder ?? 0),
        enabled: enabled ?? true,
      },
    });
    void invalidateStorefrontCatalogCache();
    res.status(201).json({ banner });
  } catch (err: any) {
    console.error('[studio] POST /banners failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to create banner' });
  }
});

router.put('/banners/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) { res.status(400).json({ error: 'Invalid banner id' }); return; }
    const { imageUrl, linkUrl, title, placement, sortOrder, enabled } = req.body || {};
    const banner = await prisma.productBanner.update({
      where: { id },
      data: {
        ...(imageUrl !== undefined && { imageUrl }),
        ...(linkUrl !== undefined && { linkUrl }),
        ...(title !== undefined && { title }),
        ...(placement !== undefined && { placement }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
        ...(enabled !== undefined && { enabled: Boolean(enabled) }),
      },
    });
    void invalidateStorefrontCatalogCache();
    res.json({ banner });
  } catch (err: any) {
    console.error('[studio] PUT /banners/:id failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to update banner' });
  }
});

router.delete('/banners/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) { res.status(400).json({ error: 'Invalid banner id' }); return; }
    await prisma.productBanner.delete({ where: { id } });
    void invalidateStorefrontCatalogCache();
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[studio] DELETE /banners/:id failed:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to delete banner' });
  }
});

// ─── Tag Groups + Tags ───────────────────────────────────────────────────────

type TagRow = {
  id: number;
  group_id: number | null;
  name_en: string;
  name_bn: string;
  slug: string;
  sortOrder: number;
  _count?: { productTags: number };
};

function presentTag(t: TagRow) {
  return {
    id: t.id,
    groupId: t.group_id,
    nameEn: t.name_en,
    nameBn: t.name_bn,
    slug: t.slug,
    sortOrder: t.sortOrder,
    productCount: t._count?.productTags ?? 0,
  };
}

function tagWriteData(body: Record<string, unknown>, { partial }: { partial: boolean }) {
  const data: Record<string, unknown> = {};
  const nameEn = body.nameEn ?? body.name_en;
  const nameBn = body.nameBn ?? body.name_bn;
  if (!partial || nameEn !== undefined) data.name_en = String(nameEn ?? '').trim();
  if (!partial || nameBn !== undefined) data.name_bn = String(nameBn ?? nameEn ?? '').trim();
  if (!partial || body.slug !== undefined) data.slug = String(body.slug ?? '').trim();
  if (body.sortOrder !== undefined || body.sort_order !== undefined) {
    data.sortOrder = Number(body.sortOrder ?? body.sort_order ?? 0);
  }
  if (!partial || body.groupId !== undefined || body.group_id !== undefined) {
    const raw = body.groupId ?? body.group_id;
    data.group_id = raw === '' || raw == null ? null : Number(raw);
  }
  return data;
}

function groupWriteData(body: Record<string, unknown>) {
  const nameEn = String(body.nameEn ?? body.name_en ?? '').trim();
  const nameBn = String(body.nameBn ?? body.name_bn ?? nameEn).trim();
  return {
    name_en: nameEn,
    name_bn: nameBn,
    slug: String(body.slug ?? '').trim(),
    sort_order: Number(body.sortOrder ?? body.sort_order ?? 0),
  };
}

router.get('/tag-groups', async (_req: Request, res: Response) => {
  try {
    const [groups, loose] = await Promise.all([
      prisma.tag_groups.findMany({
        orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
        include: {
          tags: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            include: { _count: { select: { productTags: true } } },
          },
        },
      }),
      prisma.tags.findMany({
        where: { group_id: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { productTags: true } } },
      }),
    ]);
    const payload = groups.map((g) => ({
      id: g.id,
      nameEn: g.name_en,
      nameBn: g.name_bn,
      slug: g.slug,
      sortOrder: g.sort_order,
      tags: g.tags.map((t) => presentTag(t)),
    }));
    if (loose.length) {
      payload.push({
        id: 0,
        nameEn: 'Ungrouped',
        nameBn: '',
        slug: 'ungrouped',
        sortOrder: 9999,
        synthetic: true,
        tags: loose.map((t) => presentTag(t)),
      } as typeof payload[number] & { synthetic: boolean });
    }
    res.json({ groups: payload });
  } catch (err) {
    console.error('[admin/tag-groups]', err);
    res.json({ groups: [] });
  }
});

router.post('/tag-groups', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const group = await prisma.tag_groups.create({ data: groupWriteData(req.body as Record<string, unknown>) });
    res.status(201).json({
      group: { id: group.id, nameEn: group.name_en, nameBn: group.name_bn, slug: group.slug, sortOrder: group.sort_order },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.put('/tag-groups/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const group = await prisma.tag_groups.update({
      where: { id: parseInt(routeParam(req.params.id), 10) },
      data: groupWriteData(req.body as Record<string, unknown>),
    });
    res.json({
      group: { id: group.id, nameEn: group.name_en, nameBn: group.name_bn, slug: group.slug, sortOrder: group.sort_order },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.delete('/tag-groups/:id', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    await prisma.tag_groups.delete({ where: { id: parseInt(routeParam(req.params.id), 10) } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/tags', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawNameEn = String(body.nameEn ?? body.name_en ?? '').trim();
    const rawNameBn = String(body.nameBn ?? body.name_bn ?? rawNameEn).trim();
    if (!rawNameEn) {
      res.status(400).json({ error: 'Tag name is required' });
      return;
    }
    const existingByName = await prisma.tags.findFirst({
      where: {
        OR: [
          { name_en: { equals: rawNameEn, mode: 'insensitive' } },
          { name_bn: { equals: rawNameEn, mode: 'insensitive' } },
        ],
      },
      include: { _count: { select: { productTags: true } } },
    });
    if (existingByName) {
      res.json({ tag: presentTag(existingByName), existing: true });
      return;
    }
    const requestedSlug = String(body.slug ?? '').trim();
    const asciiBase = (requestedSlug || rawNameEn)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    let slug = asciiBase || `tag-${Date.now()}`;
    let suffix = 2;
    while (await prisma.tags.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${asciiBase || 'tag'}-${suffix++}`;
    }
    const data = tagWriteData({ ...body, nameEn: rawNameEn, nameBn: rawNameBn, slug }, { partial: false });
    const tag = await prisma.tags.create({
      data: data as never,
      include: { _count: { select: { productTags: true } } },
    });
    res.status(201).json({ tag: presentTag(tag) });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.put('/tags/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const tag = await prisma.tags.update({
      where: { id: parseInt(routeParam(req.params.id), 10) },
      data: tagWriteData(req.body as Record<string, unknown>, { partial: true }) as never,
    });
    res.json({ tag: presentTag(tag) });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.delete('/tags/:id', requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    await prisma.tags.delete({ where: { id: parseInt(routeParam(req.params.id), 10) } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
