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
 * Deterministic per-product social-proof review count [19, 168] and star rating [4.6, 5.0].
 * Organic distribution (heavier around 4.8–5.0, avoids round multiples of 10).
 */
export function computeProductReviewBoost(productId: string): { ratingAvg: number; reviewCount: number } {
  const key = String(productId || 'bb');
  const uCount = fnv1aHash(`rev_cnt:${key}`);
  const uStar = fnv1aHash(`rev_avg:${key}`);

  let count = 19 + (uCount % 150);
  if (count % 10 === 0) count += 4;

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
): { ratingAvg: number | null; reviewCount: number } {
  const realCount = Math.max(0, Math.floor(Number(realReviewCount) || 0));
  const realAvg = realRatingAvg != null && Number.isFinite(Number(realRatingAvg)) ? Number(realRatingAvg) : null;
  if (!enabled) {
    return { ratingAvg: realAvg, reviewCount: realCount };
  }
  const boost = computeProductReviewBoost(productId);
  const totalCount = realCount + boost.reviewCount;
  // Blend real ratings with boosted rating weighted by count
  const blended =
    realCount > 0 && realAvg != null
      ? (realAvg * realCount + boost.ratingAvg * boost.reviewCount) / totalCount
      : boost.ratingAvg;
  return {
    ratingAvg: Math.round(blended * 10) / 10,
    reviewCount: totalCount,
  };
}
