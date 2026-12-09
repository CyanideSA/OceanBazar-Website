/** Pulls the hosted SSLCommerz (or wallet) redirect URL off a place-order payload. */
export function normalizeSslGatewayUrl(data: { redirectUrl?: string | null } | null | undefined): string | null {
  const url = String(data?.redirectUrl || '').trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
