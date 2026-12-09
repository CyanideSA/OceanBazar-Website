type Line = {
  productId?: string;
  id?: string | number;
  unitPrice?: number;
  price?: number;
  quantity?: number;
};

export type MetaItem = {
  id: string;
  quantity: number;
  item_price: number;
};

export function cartItemsToMeta(items: Line[] | null | undefined): MetaItem[] {
  return (items || []).map((item) => ({
    id: String(item.productId || item.id || ''),
    quantity: Number(item.quantity ?? 1),
    item_price: Number(item.unitPrice ?? item.price ?? 0),
  }));
}

export function getMetaBrowserCookies(): { fbp?: string; fbc?: string } {
  if (typeof document === 'undefined') return {};
  const read = (name: string) => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : undefined;
  };
  return { fbp: read('_fbp'), fbc: read('_fbc') };
}

function fbq(...args: unknown[]) {
  const fn = (typeof window !== 'undefined' ? (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq : undefined);
  if (typeof fn === 'function') fn(...args);
}

export function trackMetaInitiateCheckout(payload: Record<string, unknown>) {
  fbq('track', 'InitiateCheckout', payload);
}

export function trackMetaPurchase(payload: Record<string, unknown>) {
  fbq('track', 'Purchase', payload);
}
