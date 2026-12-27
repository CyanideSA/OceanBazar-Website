import type { Locale } from '@bloomingbuy/shared-core';

/**
 * Blooming Buy Storefront Luxury Palette — WARM IVORY LIGHT THEME ONLY (DESIGN.md).
 * Never apply dark mode to the customer-facing Storefront app.
 */
export const STOREFRONT_COLORS = {
  canvas: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceSubtle: '#F5EFE6',
  plum: '#4B004B',
  plumSoft: '#6A036A',
  cta: '#830283',
  ctaPressed: '#4D0078',
  rose: '#D9266E',
  roseSoft: '#FDF2F8',
  indigo: '#2E0A71',
  gold: '#C9A86A',
  goldSoft: '#F2E4C6',
  goldTint: '#FFF8EC',
  goldInk: '#9A742A',
  border: '#E6D7BC',
  borderStrong: '#D9C9AA',
  textPrimary: '#2B0C2B',
  textSecondary: '#4A3B52',
  textMuted: '#6C5775',
  success: '#059669',
  successBg: '#ECFDF5',
  danger: '#E11D48',
  dangerBg: '#FFF1F2',
  warning: '#B45309',
  warningBg: '#FFFBEB',
} as const;

/** Optional Admin CRM surface themes (Light default, optional Dark for warehouse/night ops). */
export const ADMIN_THEME = {
  light: {
    bg: '#FAF8F4',
    card: '#FFFFFF',
    border: '#E8DEC8',
    text: '#1F1621',
    textDim: '#5C4D68',
    primary: '#4B004B',
    accent: '#830283',
    gold: '#9A742A',
  },
  dark: {
    bg: '#16081C',
    card: '#24102E',
    border: '#3E224D',
    text: '#FAF8F4',
    textDim: '#C9B6D3',
    primary: '#E6C27A',
    accent: '#B938B9',
    gold: '#E6C27A',
  },
} as const;

export const TOUCH_MIN = 48; // >= 48dp touch target everywhere

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

/**
 * Bangla typography guard: Hind Siliguri with taller line-height (1.65x+)
 * so juktakkhor ligatures and dari (।) never clip on narrow Android screens.
 */
export function getFontFamily(locale: Locale, variant: 'body' | 'heading' | 'bold' = 'body'): string {
  if (locale === 'bn') {
    return variant === 'bold' || variant === 'heading' ? 'HindSiliguri_700Bold' : 'HindSiliguri_400Regular';
  }
  if (variant === 'heading') return 'PlayfairDisplay_700Bold';
  if (variant === 'bold') return 'Poppins_600SemiBold';
  return 'Poppins_400Regular';
}

export function getLineHeight(locale: Locale, fontSize: number): number {
  return Math.round(fontSize * (locale === 'bn' ? 1.68 : 1.4));
}
