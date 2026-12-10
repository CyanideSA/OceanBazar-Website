'use client';

/**
 * Once-per-browser-session cinema / wake flags for storefront scroll themes.
 * Any landing page counts — not homepage-only.
 */
export const OB_SESSION_REVEAL = {
  trust: 'ob_trust_cinema_v2',
  testimonials: 'ob_testimonials_cinema_v2',
  footer: 'ob_footer_woke_v1',
} as const;

export function hasSessionRevealPlayed(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return true; // fail closed: skip animation if storage blocked
  }
}

export function markSessionRevealPlayed(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(key, '1');
  } catch {
    /* ignore */
  }
}
