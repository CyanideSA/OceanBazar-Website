import type { BloomTier } from './types';

export const BLOOM_TIER_THRESHOLDS = { Bronze: 0, Silver: 10_000, Gold: 50_000 } as const;
export const BLOOM_SLAB_SIZE = 10_000;
export const BLOOM_SLAB_BASE_VALUE = 500;
export const BLOOM_SLAB_INCREMENT = 250;
export const BLOOM_MIN_REDEEMABLE = 1000;

export function getBloomTier(lifetimeSpend: number): BloomTier {
  if (lifetimeSpend >= BLOOM_TIER_THRESHOLDS.Gold) return 'Gold';
  if (lifetimeSpend >= BLOOM_TIER_THRESHOLDS.Silver) return 'Silver';
  return 'Bronze';
}

/**
 * Cumulative Bloom Points slab redemption formula:
 * Slab 1 (first 10,000 pts) = ৳500
 * Slab 2 (next 10,000 pts)  = ৳750
 * Slab N                     = ৳500 + (N - 1) * ৳250
 */
export function calculateBloomPointsValue(points: number): number {
  if (points <= 0) return 0;
  const fullSlabs = Math.floor(points / BLOOM_SLAB_SIZE);
  const remainder = points % BLOOM_SLAB_SIZE;
  let total = 0;
  for (let i = 1; i <= fullSlabs; i++) {
    total += BLOOM_SLAB_BASE_VALUE + (i - 1) * BLOOM_SLAB_INCREMENT;
  }
  if (remainder > 0) {
    const nextSlabFull = BLOOM_SLAB_BASE_VALUE + fullSlabs * BLOOM_SLAB_INCREMENT;
    total += Math.round((remainder / BLOOM_SLAB_SIZE) * nextSlabFull);
  }
  return total;
}

export function getNextBloomTierInfo(lifetimeSpend: number) {
  if (lifetimeSpend < BLOOM_TIER_THRESHOLDS.Silver) {
    return { nextTier: 'Silver' as BloomTier, remaining: BLOOM_TIER_THRESHOLDS.Silver - lifetimeSpend };
  }
  if (lifetimeSpend < BLOOM_TIER_THRESHOLDS.Gold) {
    return { nextTier: 'Gold' as BloomTier, remaining: BLOOM_TIER_THRESHOLDS.Gold - lifetimeSpend };
  }
  return null;
}
