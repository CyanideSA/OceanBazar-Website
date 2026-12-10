const keyFor = (orderId: string) => `ob_guest_order_${orderId}`;

export function rememberGuestOrderAccess(orderId: string, token: string) {
  if (!orderId || !token) return;
  try {
    sessionStorage.setItem(keyFor(orderId), token);
    localStorage.setItem(keyFor(orderId), token);
  } catch {
    /* ignore */
  }
}

export function readGuestOrderToken(orderId?: string | null): string {
  if (!orderId || typeof window === 'undefined') return '';
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('token') || '';
    if (fromUrl) {
      rememberGuestOrderAccess(orderId, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(keyFor(orderId)) || localStorage.getItem(keyFor(orderId)) || '';
  } catch {
    return '';
  }
}

export function guestOrderHref(
  locale: string,
  orderId: string,
  token: string,
  extra?: Record<string, string>,
) {
  const params = new URLSearchParams({ guest: '1', token, ...(extra || {}) });
  return `/${locale}/account/orders/${orderId}?${params.toString()}`;
}

export function guestTrackHref(locale: string, orderNumber: string, phone: string) {
  const params = new URLSearchParams();
  if (orderNumber) params.set('orderNumber', orderNumber);
  if (phone) params.set('phone', phone);
  const qs = params.toString();
  return `/${locale}/order-tracking${qs ? `?${qs}` : ''}`;
}

export function guestInvoiceHref(locale: string, orderId: string, token: string) {
  const params = new URLSearchParams({ guest: '1', token });
  return `/${locale}/account/orders/${orderId}/invoice?${params.toString()}`;
}
