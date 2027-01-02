/** Customer-facing order statuses (Prisma OrderStatus). Ops hold/backorder are separate flags. */
export const CUSTOMER_ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
] as const;

export type CustomerOrderStatus = (typeof CUSTOMER_ORDER_STATUSES)[number];

/** Soft transition hints (mirror Java). CRM still allows any allowlisted status to avoid UI regressions. */
export const ORDER_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  pending: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'out_for_delivery', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'returned'],
  out_for_delivery: ['delivered', 'returned'],
  delivered: ['returned'],
  returned: [],
  cancelled: [],
};

export const FULFILLMENT_STATUSES = [
  'unreleased',
  'ready',
  'released',
  'picking',
  'picked',
  'packing',
  'packed',
  'suspended',
] as const;

export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export function isCustomerOrderStatus(status: string): status is CustomerOrderStatus {
  return (CUSTOMER_ORDER_STATUSES as readonly string[]).includes(status);
}

export function isFulfillmentStatus(status: string): status is FulfillmentStatus {
  return (FULFILLMENT_STATUSES as readonly string[]).includes(status);
}

export function isRecommendedTransition(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = ORDER_STATUS_TRANSITIONS[from];
  return Boolean(allowed?.includes(to));
}
