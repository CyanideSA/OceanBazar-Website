/**
 * Customer-facing Blooming Buy identity.
 * Operational hosts, mailbox domains, storage keys, and API identifiers stay as they are.
 */

export const BRAND_NAME = 'Blooming Buy';
export const BRAND_TAGLINE = 'Quality & Integrity';

/**
 * Support line already printed on transactional email.
 * Override in the environment when the public number changes.
 */
export const SUPPORT_PHONE_DISPLAY =
  process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+880 1349 358 825';

export function supportPhoneE164(display: string = SUPPORT_PHONE_DISPLAY): string {
  return display.replace(/[^\d]/g, '');
}

export function whatsappHref(message?: string): string {
  const phone = supportPhoneE164();
  if (!phone) return '/contact';
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${phone}${text}`;
}

/** Facebook page URL doubles as the Messenger entry until a dedicated m.me link is configured. */
export function messengerHref(facebookUrl?: string | null): string | null {
  const url = String(facebookUrl || '').trim();
  return url && url !== '#' ? url : null;
}
