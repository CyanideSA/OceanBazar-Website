import { prisma } from './prisma';

/**
 * Deterministic per-product social-proof offset in [48, 279].
 * Stable across page refreshes & devices (never flickers), unique per product,
 * and adds on top of real order counts so real sales still increment naturally.
 */
export function computeProductOrderBoost(productId: string): number {
  const key = String(productId || 'bb');
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = h >>> 0;
  // Spread across 48..279 and avoid multiples of 10 so counts look organic
  let offset = 48 + (u % 232);
  if (offset % 10 === 0) offset += 3;
  return offset;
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
