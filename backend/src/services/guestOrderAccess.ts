import crypto from 'crypto';

const TTL_MS = 90 * 24 * 60 * 60 * 1000;
const CLIENT = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

const JWT_SIGNING_SECRET = process.env.JWT_SECRET_KEY;
if (!JWT_SIGNING_SECRET) {
  throw new Error('JWT_SECRET_KEY environment variable must be set for guestOrderAccess');
}

function secret(): string {
  return JWT_SIGNING_SECRET!;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function hmac(value: string): string {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

export function signGuestOrderToken(orderId: string, userId: string, ttlMs = TTL_MS): string {
  const exp = Date.now() + ttlMs;
  const payload = b64url(JSON.stringify({ o: orderId, u: userId, exp }));
  return `${payload}.${hmac(`${orderId}|${userId}|${exp}`)}`;
}

export function verifyGuestOrderToken(
  token: string | undefined | null,
): { orderId: string; userId: string } | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadPart, sig] = token.split('.');
  if (!payloadPart || !sig) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
      o?: string;
      u?: string;
      exp?: number;
    };
    if (!parsed.o || !parsed.u || !parsed.exp || parsed.exp < Date.now()) return null;
    const expected = hmac(`${parsed.o}|${parsed.u}|${parsed.exp}`);
    const left = Buffer.from(sig);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    return { orderId: parsed.o, userId: parsed.u };
  } catch {
    return null;
  }
}

export function guestOrderPageUrl(orderId: string, token: string, locale = 'en'): string {
  const params = new URLSearchParams({ guest: '1', token });
  return `${CLIENT}/${locale}/account/orders/${encodeURIComponent(orderId)}?${params.toString()}`;
}
