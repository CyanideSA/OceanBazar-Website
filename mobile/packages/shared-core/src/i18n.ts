import type { Locale } from './types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBdt(amount: number | null | undefined, locale: Locale = 'en'): string {
  const safe = Number(amount || 0);
  const formatted = Math.round(safe).toLocaleString('en-IN');
  return locale === 'bn' ? `৳${toBanglaDigits(formatted)}` : `৳${formatted}`;
}

export function pickLocaleText(
  locale: Locale,
  en?: string | null,
  bn?: string | null,
  fallback = ''
): string {
  const e = String(en || '').trim();
  const b = String(bn || '').trim();
  return locale === 'bn' ? b || e || fallback : e || b || fallback;
}

/** Normalize Bangladesh mobile number to canonical +8801XXXXXXXXX or 01XXXXXXXXX. */
export function normalizeBdPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('8801') && digits.length === 13) return `+${digits}`;
  if (digits.startsWith('01') && digits.length === 11) return `+88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `+880${digits}`;
  return String(raw || '').trim();
}

export function isValidBdPhone(raw: string): boolean {
  const norm = normalizeBdPhone(raw);
  return /^\+8801[3-9]\d{8}$/.test(norm);
}

/** Compare dotted semver strings (e.g. '1.2.0' > '1.1.9'). Returns -1, 0, or 1. */
export function compareSemver(a: string, b: string): number {
  const pa = String(a || '0.0.0').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const av = pa[i] || 0;
    const bv = pb[i] || 0;
    if (av < bv) return -1;
    if (av > bv) return 1;
  }
  return 0;
}

/** Normalize any media URL (upgrades cleartext http:// -> https:// for Android release builds & handles relative /brand/ paths). */
export function normalizeMediaUrl(url: string | null | undefined): string {
  let raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('//')) raw = `https:${raw}`;
  if (raw.startsWith('/')) raw = `https://bloomingbuy.shop${raw}`;
  if (/^http:\/\/(res\.cloudinary\.com|bloomingbuy\.shop|api\.bloomingbuy\.shop)/i.test(raw)) {
    raw = raw.replace(/^http:\/\//i, 'https://');
  }
  return raw;
}

/** Optimize Cloudinary image URL for Bangladesh mobile screens (HTTPS + WebP/AVIF auto + width cap). */
export function optimizeCloudinaryUrl(url: string | null | undefined, width = 600): string {
  const raw = normalizeMediaUrl(url);
  if (!raw) return '';
  if (!raw.includes('res.cloudinary.com') || !raw.includes('/image/upload/')) return raw;
  if (/\.gif(\?|#|$)/i.test(raw)) return raw;
  if (raw.includes('/f_auto') || raw.includes(',w_')) return raw;
  return raw.replace('/image/upload/', `/image/upload/f_auto,q_auto:good,w_${width},c_limit/`);
}
