/**
 * BloomingBuy ads tracking contract.
 * Pushes GA4 ecommerce objects to dataLayer (GTM) and keeps UTM / flash promotion in session.
 */

const CURRENCY = 'BDT';
const UTM_KEY = 'ob_utm';
const PROMO_KEY = 'ob_promo';

export type AdsPromo = { id: string; name: string };

export type AdsUtm = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  gclid?: string;
  fbclid?: string;
  landing?: string;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function storageGet<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function storageSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  const json = JSON.stringify(value);
  try {
    sessionStorage.setItem(key, json);
    localStorage.setItem(key, json);
  } catch {
    /* quota / private */
  }
}

export function captureAdsAttributionFromLocation(): AdsUtm {
  if (typeof window === 'undefined') return {};
  const sp = new URLSearchParams(window.location.search);
  const next: AdsUtm = { ...(storageGet<AdsUtm>(UTM_KEY) || {}) };
  const keys: (keyof AdsUtm)[] = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'gclid',
    'fbclid',
  ];
  let changed = false;
  for (const k of keys) {
    const v = sp.get(k);
    if (v) {
      next[k] = v;
      changed = true;
    }
  }
  const sale = sp.get('sale');
  if (sale) {
    setAdsPromo({ id: sale, name: next.utm_campaign || `flash_${sale}` });
  }
  if (!next.landing) {
    next.landing = `${window.location.pathname}${window.location.search}`;
    changed = true;
  }
  if (changed) storageSet(UTM_KEY, next);
  return next;
}

export function getAdsUtm(): AdsUtm {
  return storageGet<AdsUtm>(UTM_KEY) || {};
}

export function setAdsPromo(promo: AdsPromo | null): void {
  if (!promo?.id) return;
  storageSet(PROMO_KEY, promo);
}

export function getAdsPromo(): AdsPromo | null {
  return storageGet<AdsPromo>(PROMO_KEY);
}

export function pushAdsEvent(eventName: string, ecommerce?: Record<string, unknown>, extra?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  const promo = getAdsPromo();
  const utm = getAdsUtm();
  const payload: Record<string, unknown> = {
    event: eventName,
    currency: CURRENCY,
    ...(extra || {}),
    ...(promo ? { promotion_id: promo.id, promotion_name: promo.name } : {}),
    ...(utm.utm_source ? { utm_source: utm.utm_source } : {}),
    ...(utm.utm_medium ? { utm_medium: utm.utm_medium } : {}),
    ...(utm.utm_campaign ? { utm_campaign: utm.utm_campaign } : {}),
  };
  if (ecommerce) {
    window.dataLayer.push({ ecommerce: null });
    payload.ecommerce = { currency: CURRENCY, ...ecommerce };
  }
  window.dataLayer.push(payload);
}

export function adsCheckoutFields(): Record<string, string | undefined> {
  const utm = getAdsUtm();
  const promo = getAdsPromo();
  return {
    utm_source: utm.utm_source,
    utm_medium: utm.utm_medium,
    utm_campaign: utm.utm_campaign,
    utm_content: utm.utm_content,
    utm_term: utm.utm_term,
    gclid: utm.gclid,
    fbclid: utm.fbclid,
    landing: utm.landing,
    promotion_id: promo?.id,
    promotion_name: promo?.name,
  };
}
