/**
 * Resolve admin/storefront color option values to a CSS color.
 * Staff often type names ("Red", "Golden") or bare hex ("ff0000") into the hex field.
 */

const NAMED_COLORS: Record<string, string> = {
  red: '#ef4444',
  maroon: '#800000',
  burgundy: '#800020',
  yellow: '#eab308',
  golden: '#d4af37',
  gold: '#ffd700',
  pink: '#ec4899',
  rose: '#f43f5e',
  green: '#22c55e',
  'pista-green': '#b8df71',
  pistagreen: '#b8df71',
  pistachio: '#b8df71',
  olive: '#808000',
  blue: '#3b82f6',
  navy: '#1e3a8a',
  'sky-blue': '#38bdf8',
  skyblue: '#87ceeb',
  cyan: '#06b6d4',
  teal: '#14b8a6',
  ash: '#64748b',
  gray: '#6b7280',
  grey: '#6b7280',
  silver: '#c0c0c0',
  black: '#0f172a',
  white: '#ffffff',
  orange: '#f97316',
  purple: '#a855f7',
  violet: '#8b5cf6',
  brown: '#92400e',
  beige: '#f5f5dc',
  cream: '#fffdd0',
  ivory: '#fffff0',
  magenta: '#ff00ff',
  lavender: '#c4b5fd',
  coral: '#ff7f50',
  peach: '#ffcba4',
  turquoise: '#40e0d0',
  indigo: '#6366f1',
  charcoal: '#36454f',
  chocolate: '#7b3f00',
  mustard: '#ffdb58',
  wine: '#722f37',
  rust: '#b7410e',
  khaki: '#c3b091',
  mint: '#98ff98',
};

function expandShortHex(hex: string): string {
  const h = hex.replace('#', '');
  if (h.length !== 3) return `#${h}`;
  return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
}

function lookupNamed(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, '-');
  if (NAMED_COLORS[key]) return NAMED_COLORS[key];
  const compact = key.replace(/-/g, '');
  if (NAMED_COLORS[compact]) return NAMED_COLORS[compact];
  return null;
}

/** Return a usable CSS color (#rrggbb / rgb()) or null. */
export function resolveOptionCssColor(
  raw?: string | null,
  labelFallback?: string | null,
): string | null {
  const tryOne = (value: string | null | undefined): string | null => {
    if (value == null) return null;
    const t = String(value).trim();
    if (!t) return null;
    if (/^rgba?\(/i.test(t) || /^hsla?\(/i.test(t)) return t;
    if (/^#([0-9a-f]{8})$/i.test(t)) return `#${t.slice(1, 7)}`;
    if (/^#([0-9a-f]{6})$/i.test(t)) return t.toLowerCase();
    if (/^#([0-9a-f]{3})$/i.test(t)) return expandShortHex(t).toLowerCase();
    if (/^([0-9a-f]{6})$/i.test(t)) return `#${t.toLowerCase()}`;
    if (/^([0-9a-f]{3})$/i.test(t)) return expandShortHex(t).toLowerCase();
    return lookupNamed(t);
  };

  return tryOne(raw) || tryOne(labelFallback);
}

/** Prefer storing canonical #rrggbb in variant attributes. */
export function normalizeOptionHexForStorage(
  raw?: string | null,
  labelFallback?: string | null,
): string | null {
  return resolveOptionCssColor(raw, labelFallback);
}
