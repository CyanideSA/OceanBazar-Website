import { resolvePublicApiBase } from '@/lib/api';
import { adsCheckoutFields } from '@/lib/adsDataLayer';

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!match?.[1]) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function newEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ob_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function sendBrowserCapi(
  eventName: 'AddToCart' | 'InitiateCheckout' | 'ViewContent' | 'Search',
  payload: {
    eventId?: string;
    value?: number;
    contentIds?: string[];
    contents?: Array<{ id: string; quantity?: number; item_price?: number }>;
    numItems?: number;
    searchString?: string;
  },
): string {
  const eventId = payload.eventId || newEventId();
  if (typeof window === 'undefined') return eventId;
  const cookies = { fbp: readCookie('_fbp'), fbc: readCookie('_fbc') };
  const utm = adsCheckoutFields();
  const body = {
    eventName,
    eventId,
    eventSourceUrl: window.location.href,
    value: payload.value,
    contentIds: payload.contentIds,
    contents: payload.contents,
    numItems: payload.numItems,
    searchString: payload.searchString,
    fbp: cookies.fbp,
    fbc: cookies.fbc,
    utm_source: utm.utm_source,
    utm_medium: utm.utm_medium,
    utm_campaign: utm.utm_campaign,
  };
  try {
    fetch(`${resolvePublicApiBase()}/api/tracking/capi`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
  return eventId;
}
