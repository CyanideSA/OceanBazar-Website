import type { ProductPricingTier, TaxPolicy, TierBand, UserMode } from './types';

export interface PricingResult {
  unitPrice: number;
  discountPct: number;
  lineTotal: number;
  tierApplied: number;
  isWholesaleApplied: boolean;
}

export const COD_LIMIT_DEFAULT = 5000;
export const FREE_SHIPPING_THRESHOLD_DEFAULT = 5000;
export const BASE_SHIPPING_FEE_DEFAULT = 25;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseTierBands(pricing: ProductPricingTier | null | undefined): TierBand[] {
  const raw = pricing?.tierBands;
  if (!Array.isArray(raw)) return [];
  const bands: TierBand[] = [];
  for (const band of raw) {
    const minQty = Number(band?.minQty);
    const maxQty = band?.maxQty == null ? null : Number(band.maxQty);
    const discountPct = Number(band?.discountPct ?? 0);
    const price = band?.price == null ? null : Number(band.price);
    if (!Number.isFinite(minQty) || minQty < 1) continue;
    if (maxQty != null && (!Number.isFinite(maxQty) || maxQty < minQty)) continue;
    if (!Number.isFinite(discountPct) || discountPct < 0) continue;
    bands.push({ minQty, maxQty, discountPct, price });
  }
  return bands.sort((a, b) => a.minQty - b.minQty);
}

function resolveBand(bands: TierBand[], qty: number): { index: number; band: TierBand } | null {
  for (let i = bands.length - 1; i >= 0; i -= 1) {
    const band = bands[i];
    if (qty >= band.minQty && (band.maxQty == null || qty <= band.maxQty)) {
      return { index: i + 1, band };
    }
  }
  return null;
}

export function calculateProductPrice(
  mode: UserMode,
  pricing: { retail: ProductPricingTier | null; wholesale: ProductPricingTier | null } | undefined,
  qty: number,
  moq = 1,
  variantPriceOverride?: number | null
): PricingResult {
  if (!pricing?.retail) {
    return { unitPrice: 0, discountPct: 0, lineTotal: 0, tierApplied: 0, isWholesaleApplied: false };
  }
  const retail: ProductPricingTier = variantPriceOverride != null
    ? { ...pricing.retail, price: variantPriceOverride }
    : pricing.retail;
  const wholesale: ProductPricingTier | null = pricing.wholesale
    ? variantPriceOverride != null
      ? { ...pricing.wholesale, price: variantPriceOverride }
      : pricing.wholesale
    : null;

  const useWholesale = mode === 'wholesale' && wholesale != null && qty >= Math.max(1, moq);
  const active = useWholesale ? wholesale! : retail;
  const base = Number(active.price || 0);
  let discountPct = 0;
  let tierApplied = 0;

  const bands = parseTierBands(active);
  if ((useWholesale || qty > 1) && bands.length > 0) {
    const hit = resolveBand(bands, qty);
    if (hit) {
      tierApplied = hit.index;
      discountPct = hit.band.discountPct;
      const unitPrice = round2(
        hit.band.price != null && Number.isFinite(hit.band.price)
          ? hit.band.price
          : base * (1 - discountPct / 100)
      );
      return {
        unitPrice,
        discountPct,
        lineTotal: round2(unitPrice * qty),
        tierApplied,
        isWholesaleApplied: useWholesale,
      };
    }
  }

  if (useWholesale || qty > 1) {
    const t1 = active.tier1MinQty ?? Infinity;
    const t2 = active.tier2MinQty ?? Infinity;
    const t3 = active.tier3MinQty ?? Infinity;
    if (qty >= t3 && active.tier3Discount != null) {
      discountPct = Number(active.tier3Discount);
      tierApplied = 3;
    } else if (qty >= t2 && active.tier2Discount != null) {
      discountPct = Number(active.tier2Discount);
      tierApplied = 2;
    } else if (qty >= t1 && active.tier1Discount != null) {
      discountPct = Number(active.tier1Discount);
      tierApplied = 1;
    }
  }

  const unitPrice = round2(base * (1 - discountPct / 100));
  return {
    unitPrice,
    discountPct,
    lineTotal: round2(unitPrice * qty),
    tierApplied,
    isWholesaleApplied: useWholesale,
  };
}

export interface DynamicCheckoutTotals {
  merchandiseSubtotal: number;
  couponDiscount: number;
  pointsDiscount: number;
  taxableAmount: number;
  vatAmount: number;
  vatRatePercent: number;
  priceInclusive: boolean;
  shippingFee: number;
  freeShippingUnlocked: boolean;
  amountToFreeShipping: number;
  grandTotal: number;
}

/**
 * Dynamic VAT Inclusive / Exclusive checkout preview mirroring Contabo Finance & VAT policy.
 */
export function calculateDynamicCheckoutTotals(params: {
  merchandiseSubtotal: number;
  couponDiscount?: number;
  pointsDiscount?: number;
  couponFreeShipping?: boolean;
  couponFreeVat?: boolean;
  shippingFeeOverride?: number | null;
  freeShippingThreshold?: number;
  taxPolicy?: TaxPolicy | null;
}): DynamicCheckoutTotals {
  const subtotal = Math.max(0, round2(params.merchandiseSubtotal));
  const couponDiscount = Math.min(subtotal, Math.max(0, round2(params.couponDiscount || 0)));
  const pointsDiscount = Math.min(subtotal - couponDiscount, Math.max(0, round2(params.pointsDiscount || 0)));
  const taxableAmount = Math.max(0, round2(subtotal - couponDiscount - pointsDiscount));

  const vatRate = params.taxPolicy?.vatRate ?? 0.075;
  const vatRatePercent = params.taxPolicy?.vatRatePercent ?? round2(vatRate * 100);
  const priceInclusive = params.taxPolicy?.priceInclusive !== false;

  let vatAmount = 0;
  if (!params.couponFreeVat && vatRate > 0 && taxableAmount > 0) {
    vatAmount = priceInclusive
      ? round2(taxableAmount - taxableAmount / (1 + vatRate))
      : round2(taxableAmount * vatRate);
  }

  const threshold = params.freeShippingThreshold ?? FREE_SHIPPING_THRESHOLD_DEFAULT;
  const freeShippingUnlocked = Boolean(params.couponFreeShipping) || subtotal >= threshold;
  const amountToFreeShipping = freeShippingUnlocked ? 0 : round2(Math.max(0, threshold - subtotal));
  const shippingFee = freeShippingUnlocked
    ? 0
    : round2(params.shippingFeeOverride ?? BASE_SHIPPING_FEE_DEFAULT);

  const grandTotal = round2(
    priceInclusive
      ? taxableAmount + shippingFee
      : taxableAmount + vatAmount + shippingFee
  );

  return {
    merchandiseSubtotal: subtotal,
    couponDiscount,
    pointsDiscount,
    taxableAmount,
    vatAmount,
    vatRatePercent,
    priceInclusive,
    shippingFee,
    freeShippingUnlocked,
    amountToFreeShipping,
    grandTotal,
  };
}
