import { calculateOrderTotals, GST_RATE, BASE_SHIPPING_FEE, BASE_SERVICE_FEE, FREE_FEES_THRESHOLD } from '@/lib/pricing';

export type CouponPreview = { type: string; value: number; minOrder?: number };

export function isCouponEligibleForSubtotal(subtotal: number, coupon: CouponPreview | null): boolean {
  if (!coupon) return false;
  if (coupon.minOrder != null && coupon.minOrder > 0 && subtotal < coupon.minOrder) return false;
  return true;
}

export function couponWaivers(type: string | null | undefined): {
  freeShipping: boolean;
  freeService: boolean;
  freeVat: boolean;
} {
  if (type === 'free_fees') return { freeShipping: true, freeService: true, freeVat: true };
  return {
    freeShipping: type === 'free_shipping',
    freeService: type === 'free_service',
    freeVat: type === 'free_vat',
  };
}

/** Match backend order coupon logic. */
export function couponDiscountAmount(subtotal: number, coupon: CouponPreview | null): number {
  if (!coupon || !isCouponEligibleForSubtotal(subtotal, coupon)) return 0;
  if (coupon.type === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(coupon.value) || 0));
    return Math.min(subtotal, Math.round(((subtotal * pct) / 100) * 100) / 100);
  }
  if (coupon.type === 'fixed') {
    return Math.min(subtotal, Math.max(0, Number(coupon.value) || 0));
  }
  return 0;
}

export function previewOrderTotals(
  merchandiseSubtotal: number,
  coupon: CouponPreview | null,
  obBdtDiscount: number,
  extras?: {
    retailQuantityOrder?: boolean;
    vatRate?: number;
    priceInclusive?: boolean;
  },
) {
  const eligible = isCouponEligibleForSubtotal(merchandiseSubtotal, coupon);
  const cDisc = eligible ? couponDiscountAmount(merchandiseSubtotal, coupon) : 0;
  const w = eligible ? couponWaivers(coupon?.type) : { freeShipping: false, freeService: false, freeVat: false };
  const totals = calculateOrderTotals(merchandiseSubtotal, cDisc, obBdtDiscount, {
    couponFreeShipping: w.freeShipping,
    couponFreeService: w.freeService,
    couponFreeVat: w.freeVat,
    retailQuantityOrder: extras?.retailQuantityOrder,
    vatRate: extras?.vatRate,
    priceInclusive: extras?.priceInclusive ?? true,
  });
  return totals;
}

export const checkoutMeta = {
  gstRate: GST_RATE,
  shippingFlat: BASE_SHIPPING_FEE,
  serviceFlat: BASE_SERVICE_FEE,
  freeFeesThreshold: FREE_FEES_THRESHOLD,
  codLimit: 5000,
  /** SSLCommerz fee is merchant expense — never shown or added to customer checkout */
  gatewayFeeRate: 0.025,
  passThroughGatewayFee: false,
  vatInclusive: true,
};

/** VAT rate as a display percentage — 7.5% must not round to "8%". */
export function formatVatPercent(rate: number = GST_RATE): string {
  const percent = rate * 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(1);
}

/** Customer-facing SSL / online payment fee (not applied to COD). */
export function customerPaymentFee(
  orderTotalBeforeFee: number,
  paymentMethod: string | null | undefined,
): { feeAmount: number; totalWithFee: number; applied: boolean } {
  const method = String(paymentMethod || '').toLowerCase();
  const online =
    method === 'sslcommerz' ||
    method === 'bkash' ||
    method === 'nagad' ||
    method === 'rocket' ||
    method === 'upay';
  if (!online || !checkoutMeta.passThroughGatewayFee) {
    return { feeAmount: 0, totalWithFee: orderTotalBeforeFee, applied: false };
  }
  const feeAmount = Math.round(orderTotalBeforeFee * checkoutMeta.gatewayFeeRate * 100) / 100;
  return {
    feeAmount,
    totalWithFee: Math.round((orderTotalBeforeFee + feeAmount) * 100) / 100,
    applied: feeAmount > 0,
  };
}
