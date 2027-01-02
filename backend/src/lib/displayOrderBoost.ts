import { prisma } from './prisma';

function fnv1aHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic per-product social-proof order offset in [48, 279].
 * Stable across page refreshes & devices (never flickers), unique per product,
 * and adds on top of real order counts so real sales still increment naturally.
 */
export function computeProductOrderBoost(productId: string): number {
  const u = fnv1aHash(String(productId || 'bb'));
  let offset = 48 + (u % 232);
  if (offset % 10 === 0) offset += 3;
  return offset;
}

/**
 * Deterministic per-product social-proof review count and star rating [4.6, 5.0].
 * Review count is derived as a natural organic fraction (32%–74%) of that exact product's
 * order boost so displayed reviews are ALWAYS strictly less than displayed orders.
 */
export function computeProductReviewBoost(productId: string): { ratingAvg: number; reviewCount: number } {
  const key = String(productId || 'bb');
  const orderBoost = computeProductOrderBoost(key);
  const uRatio = fnv1aHash(`rev_cnt:${key}`);
  const uStar = fnv1aHash(`rev_avg:${key}`);

  // Natural review-to-order ratio between 32% and 74%
  const ratio = 0.32 + ((uRatio % 43) / 100);
  let count = Math.max(12, Math.floor(orderBoost * ratio));
  if (count % 10 === 0 && count + 3 < orderBoost) count += 3;
  // Hard invariant: never exceed the product's order count
  count = Math.min(count, Math.max(1, orderBoost - 3));

  // Weighted organic ratings: 4.6 (10%), 4.7 (15%), 4.8 (25%), 4.9 (30%), 5.0 (20%)
  const bucket = uStar % 20;
  const ratingAvg =
    bucket < 2 ? 4.6 :
    bucket < 5 ? 4.7 :
    bucket < 10 ? 4.8 :
    bucket < 16 ? 4.9 :
    5.0;

  return { ratingAvg, reviewCount: count };
}

export async function isDisplayOrderBoostEnabled(): Promise<boolean> {
  try {
    const row = await prisma.site_settings.findFirst({
      where: { id: 'default' },
      select: { use_display_order_boost: true },
    });
    if (row && typeof row.use_display_order_boost === 'boolean') {
      return row.use_display_order_boost;
    }
    return true;
  } catch {
    return true;
  }
}

export function applyDisplayOrderBoost(
  productId: string,
  realOrderCount: number,
  enabled: boolean,
): number {
  const base = Math.max(0, Math.floor(Number(realOrderCount) || 0));
  if (!enabled) return base;
  return base + computeProductOrderBoost(productId);
}

export function applyDisplayReviewBoost(
  productId: string,
  realRatingAvg: number | null | undefined,
  realReviewCount: number | null | undefined,
  enabled: boolean,
  displayedOrderCount?: number,
): { ratingAvg: number | null; reviewCount: number } {
  const realCount = Math.max(0, Math.floor(Number(realReviewCount) || 0));
  const realAvg = realRatingAvg != null && Number.isFinite(Number(realRatingAvg)) ? Number(realRatingAvg) : null;
  if (!enabled) {
    const cappedReal =
      displayedOrderCount != null && Number.isFinite(displayedOrderCount) && displayedOrderCount >= 0
        ? Math.min(realCount, Math.floor(displayedOrderCount))
        : realCount;
    return { ratingAvg: realAvg, reviewCount: cappedReal };
  }
  const boost = computeProductReviewBoost(productId);
  const rawTotal = realCount + boost.reviewCount;
  const maxAllowed =
    displayedOrderCount != null && Number.isFinite(displayedOrderCount)
      ? Math.max(0, Math.floor(displayedOrderCount))
      : computeProductOrderBoost(productId) + realCount;
  const totalCount = Math.min(rawTotal, maxAllowed);
  // Blend real ratings with boosted rating weighted by count
  const blended =
    realCount > 0 && realAvg != null && rawTotal > 0
      ? (realAvg * realCount + boost.ratingAvg * boost.reviewCount) / rawTotal
      : boost.ratingAvg;
  return {
    ratingAvg: Math.round(blended * 10) / 10,
    reviewCount: totalCount,
  };
}
