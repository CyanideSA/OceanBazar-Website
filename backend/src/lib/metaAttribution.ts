import type { Request } from 'express';
import { getRedisClient } from '../cache/redisClient';
import type { MetaCapiUserData } from '../services/meta/metaCapiService';

const ATTR_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const KEY_PREFIX = 'ob:meta_attr:';

export type MetaBrowserAttribution = {
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  userAgent?: string;
};

function cookieValue(req: Request, name: string): string | undefined {
  const direct = (req as Request & { cookies?: Record<string, string> }).cookies?.[name];
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const raw = req.headers.cookie || '';
  const match = raw.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!match?.[1]) return undefined;
  try {
    return decodeURIComponent(match[1].trim());
  } catch {
    return match[1].trim();
  }
}

function clientIpFromReq(req: Request): string | undefined {
  const xf = String(req.headers['x-forwarded-for'] || '')
    .split(',')[0]
    ?.trim();
  if (xf) return xf;
  const real = String(req.headers['x-real-ip'] || '').trim();
  if (real) return real;
  return req.socket?.remoteAddress || undefined;
}

/** Read Meta browser cookies + request IP/UA for CAPI match quality. */
export function extractMetaAttributionFromRequest(req: Request): MetaBrowserAttribution {
  const body = (req.body || {}) as Record<string, unknown>;
  const fbp =
    cookieValue(req, '_fbp') ||
    (typeof body.fbp === 'string' ? body.fbp.trim() : undefined) ||
    (typeof body._fbp === 'string' ? body._fbp.trim() : undefined);
  const fbc =
    cookieValue(req, '_fbc') ||
    (typeof body.fbc === 'string' ? body.fbc.trim() : undefined) ||
    (typeof body._fbc === 'string' ? body._fbc.trim() : undefined);
  return {
    fbp: fbp || undefined,
    fbc: fbc || undefined,
    clientIp: clientIpFromReq(req),
    userAgent: String(req.headers['user-agent'] || '').trim() || undefined,
  };
}

export async function storeMetaAttributionForOrder(
  orderId: string,
  attr: MetaBrowserAttribution,
): Promise<void> {
  if (!orderId) return;
  if (!attr.fbp && !attr.fbc && !attr.clientIp && !attr.userAgent) return;
  try {
    const redis = await getRedisClient();
    await redis.setEx(`${KEY_PREFIX}${orderId}`, ATTR_TTL_SEC, JSON.stringify(attr));
  } catch {
    /* non-fatal */
  }
}

export async function loadMetaAttributionForOrder(
  orderId: string,
): Promise<MetaBrowserAttribution | null> {
  if (!orderId) return null;
  try {
    const redis = await getRedisClient();
    const raw = await redis.get(`${KEY_PREFIX}${orderId}`);
    if (!raw) return null;
    return JSON.parse(raw) as MetaBrowserAttribution;
  } catch {
    return null;
  }
}

export async function mergeCapiUserData(
  orderId: string,
  base: MetaCapiUserData,
  req?: Request,
): Promise<MetaCapiUserData> {
  const fromReq = req ? extractMetaAttributionFromRequest(req) : {};
  const stored = await loadMetaAttributionForOrder(orderId);
  return {
    ...base,
    fbp: fromReq.fbp || stored?.fbp || base.fbp,
    fbc: fromReq.fbc || stored?.fbc || base.fbc,
    clientIp: fromReq.clientIp || stored?.clientIp || base.clientIp,
    userAgent: fromReq.userAgent || stored?.userAgent || base.userAgent,
  };
}
