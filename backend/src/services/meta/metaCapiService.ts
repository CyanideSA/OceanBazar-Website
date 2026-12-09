type PurchasePayload = {
  orderId: string;
  value: number;
  contents?: Array<{ id: string; quantity: number; item_price?: number }>;
  userData?: Record<string, unknown>;
};

/** No-op unless a Meta CAPI token is configured later. Purchase still completes. */
export async function sendMetaCapiPurchase(_payload: PurchasePayload): Promise<void> {
  return;
}
