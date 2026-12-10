import { prisma } from '../lib/prisma';
import {
  deleteProductFromCatalog,
  syncProductToCatalog,
} from './meta/metaClient';
import {
  deleteProductFromMerchantCenter,
  isGoogleMerchantConfigured,
  syncProductToMerchantCenter,
} from './googleMerchantService';

const prismaAny = prisma as any;
const DEBOUNCE_MS = 3_000;
const DEFAULT_PAGE_SIZE = 100;

type PlatformResult = { ok: boolean; skipped?: boolean; error?: string };

export type AdsSyncResult = {
  productId: string;
  meta: PlatformResult;
  google: PlatformResult;
};

const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function storeBaseUrl(): string {
  return (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
}

type FlashAdPriceRow = {
  flash_price: number | string;
  original_price: number | string | null;
  sale_id: string;
  starts_at: Date;
  ends_at: Date;
};

async function lookupRunningFlashAdPrice(productId: string): Promise<{
  flashPrice: number;
  originalPrice: number;
  saleId: string;
  startsAt: Date;
  endsAt: Date;
} | null> {
  try {
    const rows = await prisma.$queryRaw<FlashAdPriceRow[]>`
      SELECT fsi.flash_price, fsi.original_price, fs.id AS sale_id, fs.starts_at, fs.ends_at
      FROM flash_sale_items fsi
      JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
      WHERE fsi.product_id = ${productId}
        AND fs.campaign_status = 'running'
        AND fs.is_active = TRUE
        AND fs.starts_at <= NOW()
        AND fs.ends_at >= NOW()
      ORDER BY fs.starts_at DESC
      LIMIT 1
    `;
    const row = rows?.[0];
    if (!row) return null;
    const flashPrice = Number(row.flash_price);
    if (!Number.isFinite(flashPrice) || flashPrice <= 0) return null;
    return {
      flashPrice,
      originalPrice: Number(row.original_price) || 0,
      saleId: row.sale_id,
      startsAt: new Date(row.starts_at),
      endsAt: new Date(row.ends_at),
    };
  } catch {
    return null;
  }
}

function toMerchantDate(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function countFlashLabeledProducts(): Promise<number> {
  try {
    const rows = await prisma.$queryRaw<Array<{ c: bigint }>>`
      SELECT COUNT(DISTINCT fsi.product_id)::bigint AS c
      FROM flash_sale_items fsi
      JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
      WHERE fs.campaign_status = 'running'
        AND fs.is_active = TRUE
        AND fs.starts_at <= NOW()
        AND fs.ends_at >= NOW()
    `;
    return Number(rows?.[0]?.c ?? 0);
  } catch {
    return 0;
  }
}

export function productStorefrontUrl(productId: string): string {
  return `${storeBaseUrl()}/en/product/${productId}`;
}

async function resolveMetaCatalogContext(): Promise<{
  catalogId: string | null;
  pageToken: string | undefined;
}> {
  const account = await prismaAny.meta_accounts.findFirst({
    where: { status: 'connected' },
    orderBy: { updated_at: 'desc' },
  });
  const catalogId = account?.catalog_id || process.env.META_CATALOG_ID || null;
  const pageToken = account?.page_access_token || process.env.META_PAGE_ACCESS_TOKEN || undefined;
  return { catalogId, pageToken };
}

function isFeedEligibleStatus(status: string | null | undefined): boolean {
  const s = String(status || '').toLowerCase();
  return s === 'active';
}

/**
 * Debounced fire-and-forget sync to Meta Catalog + Google Merchant Center.
 * Safe to call from request paths; never throws to callers.
 */
export function enqueueCatalogSync(productId: string, reason?: string): void {
  if (!productId) return;
  const existing = pendingTimers.get(productId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingTimers.delete(productId);
    void syncProductToAdsPlatforms(productId).then((r) => {
      if (!r.meta.ok && !r.meta.skipped) {
        console.warn(`[ads-catalog] meta sync failed ${productId} (${reason || 'n/a'}):`, r.meta.error);
      }
      if (!r.google.ok && !r.google.skipped) {
        console.warn(`[ads-catalog] google sync failed ${productId} (${reason || 'n/a'}):`, r.google.error);
      }
    });
  }, DEBOUNCE_MS);
  pendingTimers.set(productId, timer);
}

/**
 * Remove product from both ad catalogs (hard delete / hide).
 */
export function enqueueCatalogRemove(productId: string, reason?: string): void {
  if (!productId) return;
  const existing = pendingTimers.get(productId);
  if (existing) clearTimeout(existing);
  pendingTimers.delete(productId);
  void removeProductFromAdsPlatforms(productId).then((r) => {
    if (!r.meta.ok && !r.meta.skipped) {
      console.warn(`[ads-catalog] meta remove failed ${productId} (${reason || 'n/a'}):`, r.meta.error);
    }
    if (!r.google.ok && !r.google.skipped) {
      console.warn(`[ads-catalog] google remove failed ${productId} (${reason || 'n/a'}):`, r.google.error);
    }
  });
}

export async function syncProductToAdsPlatforms(productId: string): Promise<AdsSyncResult> {
  const empty: AdsSyncResult = {
    productId,
    meta: { ok: false, skipped: true, error: 'not_found' },
    google: { ok: false, skipped: true, error: 'not_found' },
  };

  try {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        pricing: { where: { customerType: 'retail' }, take: 1 },
        productAssets: { where: { isPrimary: true }, take: 1 },
      },
    });

    if (!product) {
      return removeProductFromAdsPlatforms(productId);
    }

    const status = String(product.status || '').toLowerCase();
    if (status === 'deleted' || status === 'archived' || status === 'draft') {
      if (status === 'deleted' || status === 'archived') {
        return removeProductFromAdsPlatforms(productId);
      }
      // drafts: skip until published
      return {
        productId,
        meta: { ok: true, skipped: true },
        google: { ok: true, skipped: true },
      };
    }

    const imageUrl = product.productAssets[0]?.url;
    const retailNow = Number(product.pricing[0]?.price || 0);
    const compareAt = Number(product.pricing[0]?.compareAt || 0);
    const flash = await lookupRunningFlashAdPrice(productId);
    const regularPrice = flash
      ? Number(flash.originalPrice) || compareAt || retailNow
      : retailNow;
    const salePrice = flash ? Number(flash.flashPrice) : null;
    const customLabel0 = flash ? 'flash_sale' : null;
    const salePriceEffectiveDate = flash
      ? `${toMerchantDate(flash.startsAt)}/${toMerchantDate(flash.endsAt)}`
      : null;
    const availability: 'in stock' | 'out of stock' =
      product.stock > 0 && isFeedEligibleStatus(product.status) ? 'in stock' : 'out of stock';
    const link = productStorefrontUrl(product.id);
    const brand = product.brand || 'BloomingBuy';
    const title = product.titleEn;
    const description = product.descriptionEn || product.titleEn;
    const sku = product.sku || null;

    let meta: PlatformResult = { ok: true, skipped: true };
    let google: PlatformResult = { ok: true, skipped: true };

    const { catalogId, pageToken } = await resolveMetaCatalogContext();
    if (catalogId && pageToken) {
      if (!imageUrl) {
        meta = { ok: false, error: 'missing_primary_image' };
      } else {
        meta = await syncProductToCatalog({
          catalogId,
          retailerId: product.id,
          name: title,
          description,
          price: regularPrice,
          salePrice,
          imageUrl,
          productUrl: link,
          brand,
          availability,
          pageToken,
          customLabel: customLabel0,
        });
      }
    }

    if (isGoogleMerchantConfigured()) {
      if (!imageUrl) {
        google = { ok: false, error: 'missing_primary_image' };
      } else {
        google = await syncProductToMerchantCenter({
          id: product.id,
          title,
          description,
          link,
          imageLink: imageUrl,
          price: regularPrice,
          salePrice,
          salePriceEffectiveDate,
          availability,
          brand,
          sku,
          customLabel0,
        });
      }
    }

    return { productId, meta, google };
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message || 'sync_failed';
    console.error('[ads-catalog] syncProductToAdsPlatforms', productId, msg);
    return {
      productId,
      meta: { ok: false, error: msg },
      google: { ok: false, error: msg },
    };
  }
}

export async function removeProductFromAdsPlatforms(productId: string): Promise<AdsSyncResult> {
  let meta: PlatformResult = { ok: true, skipped: true };
  let google: PlatformResult = { ok: true, skipped: true };

  try {
    const { catalogId, pageToken } = await resolveMetaCatalogContext();
    if (catalogId && pageToken) {
      meta = await deleteProductFromCatalog({
        catalogId,
        retailerId: productId,
        pageToken,
      });
    }

    if (isGoogleMerchantConfigured()) {
      google = await deleteProductFromMerchantCenter(productId);
    }
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message || 'remove_failed';
    console.error('[ads-catalog] removeProductFromAdsPlatforms', productId, msg);
    return {
      productId,
      meta: { ok: false, error: msg },
      google: { ok: false, error: msg },
    };
  }

  return { productId, meta, google };
}

export type BackfillResult = {
  synced: number;
  total: number;
  errors: string[];
  metaConfigured: boolean;
  googleConfigured: boolean;
};

/**
 * Paginate active (+ OOS) catalog products into Meta + GMC.
 * Includes out-of-stock so availability stays accurate.
 */
export async function backfillAdsCatalogs(opts?: {
  pageSize?: number;
  maxProducts?: number;
}): Promise<BackfillResult> {
  const pageSize = Math.max(1, Math.min(opts?.pageSize || DEFAULT_PAGE_SIZE, 200));
  const maxProducts = opts?.maxProducts && opts.maxProducts > 0 ? opts.maxProducts : Number.POSITIVE_INFINITY;

  const { catalogId, pageToken } = await resolveMetaCatalogContext();
  const metaConfigured = Boolean(catalogId && pageToken);
  const googleConfigured = isGoogleMerchantConfigured();

  let synced = 0;
  let total = 0;
  const errors: string[] = [];
  let cursor: string | undefined;

  while (total < maxProducts) {
    const batch = await prisma.product.findMany({
      where: { status: { in: ['active'] } },
      take: Math.min(pageSize, maxProducts - total),
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    if (!batch.length) break;

    for (const row of batch) {
      total += 1;
      const r = await syncProductToAdsPlatforms(row.id);
      const metaOk = r.meta.ok || r.meta.skipped;
      const googleOk = r.google.ok || r.google.skipped;
      if (metaOk && googleOk) synced += 1;
      else {
        if (!metaOk && r.meta.error) errors.push(`${row.id}:meta:${r.meta.error}`);
        if (!googleOk && r.google.error) errors.push(`${row.id}:google:${r.google.error}`);
      }
    }

    cursor = batch[batch.length - 1]?.id;
    if (batch.length < pageSize) break;
  }

  return {
    synced,
    total,
    errors: errors.slice(0, 40),
    metaConfigured,
    googleConfigured,
  };
}
