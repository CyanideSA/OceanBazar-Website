export type Ga4Item = {
  item_id: string;
  item_name?: string;
  price: number;
  quantity: number;
};

type Line = {
  productId?: string;
  id?: string | number;
  title?: string;
  name?: string;
  unitPrice?: number;
  price?: number;
  quantity?: number;
};

/** Browser analytics helpers. No-ops when gtag is not installed. */
export function cartItemsToGa4(items: Line[] | null | undefined): Ga4Item[] {
  return (items || []).map((item) => ({
    item_id: String(item.productId || item.id || ''),
    item_name: item.title || item.name,
    price: Number(item.unitPrice ?? item.price ?? 0),
    quantity: Number(item.quantity ?? 1),
  }));
}

function gtag(...args: unknown[]) {
  const fn =
    typeof window !== 'undefined'
      ? (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag
      : undefined;
  if (typeof fn === 'function') fn(...args);
}

export function trackGa4ViewItem(payload: Record<string, unknown>) {
  gtag('event', 'view_item', { currency: 'BDT', ...payload });
}

export function trackGa4AddToCart(payload: Record<string, unknown>) {
  gtag('event', 'add_to_cart', { currency: 'BDT', ...payload });
}

export function trackGa4BeginCheckout(payload: Record<string, unknown>) {
  gtag('event', 'begin_checkout', { currency: 'BDT', ...payload });
}

export function trackGa4Purchase(payload: Record<string, unknown>) {
  gtag('event', 'purchase', { currency: 'BDT', ...payload });
}
