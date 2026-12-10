import type { Request } from 'express';
import { prisma } from './prisma';

let schemaReady = false;

export type OrderAdsAttribution = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  gclid?: string;
  fbclid?: string;
  landing?: string;
  promotion_id?: string;
  promotion_name?: string;
};

export async function ensureOrderAdsAttributionSchema(): Promise<void> {
  if (schemaReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS order_ads_attribution (
      order_id CHAR(8) PRIMARY KEY,
      utm_source TEXT,
      utm_medium TEXT,
      utm_campaign TEXT,
      utm_content TEXT,
      utm_term TEXT,
      gclid TEXT,
      fbclid TEXT,
      landing TEXT,
      promotion_id TEXT,
      promotion_name TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  schemaReady = true;
}

function pick(body: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = body[k];
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 500);
  }
  return undefined;
}

export function extractOrderAdsAttribution(req: Request): OrderAdsAttribution {
  const body = (req.body || {}) as Record<string, unknown>;
  const nested =
    body.ads && typeof body.ads === 'object' ? (body.ads as Record<string, unknown>) : body;
  return {
    utm_source: pick(nested, 'utm_source', 'utmSource'),
    utm_medium: pick(nested, 'utm_medium', 'utmMedium'),
    utm_campaign: pick(nested, 'utm_campaign', 'utmCampaign'),
    utm_content: pick(nested, 'utm_content', 'utmContent'),
    utm_term: pick(nested, 'utm_term', 'utmTerm'),
    gclid: pick(nested, 'gclid'),
    fbclid: pick(nested, 'fbclid'),
    landing: pick(nested, 'landing', 'landing_path'),
    promotion_id: pick(nested, 'promotion_id', 'promotionId', 'sale'),
    promotion_name: pick(nested, 'promotion_name', 'promotionName'),
  };
}

export async function storeOrderAdsAttribution(
  orderId: string,
  attr: OrderAdsAttribution,
): Promise<void> {
  if (!orderId) return;
  const has = Object.values(attr).some((v) => typeof v === 'string' && v.trim());
  if (!has) return;
  await ensureOrderAdsAttributionSchema();
  await prisma.$executeRaw`
    INSERT INTO order_ads_attribution (
      order_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term,
      gclid, fbclid, landing, promotion_id, promotion_name
    )
    VALUES (
      ${orderId}, ${attr.utm_source ?? null}, ${attr.utm_medium ?? null},
      ${attr.utm_campaign ?? null}, ${attr.utm_content ?? null}, ${attr.utm_term ?? null},
      ${attr.gclid ?? null}, ${attr.fbclid ?? null}, ${attr.landing ?? null},
      ${attr.promotion_id ?? null}, ${attr.promotion_name ?? null}
    )
    ON CONFLICT (order_id) DO UPDATE SET
      utm_source = COALESCE(EXCLUDED.utm_source, order_ads_attribution.utm_source),
      utm_medium = COALESCE(EXCLUDED.utm_medium, order_ads_attribution.utm_medium),
      utm_campaign = COALESCE(EXCLUDED.utm_campaign, order_ads_attribution.utm_campaign),
      utm_content = COALESCE(EXCLUDED.utm_content, order_ads_attribution.utm_content),
      utm_term = COALESCE(EXCLUDED.utm_term, order_ads_attribution.utm_term),
      gclid = COALESCE(EXCLUDED.gclid, order_ads_attribution.gclid),
      fbclid = COALESCE(EXCLUDED.fbclid, order_ads_attribution.fbclid),
      landing = COALESCE(EXCLUDED.landing, order_ads_attribution.landing),
      promotion_id = COALESCE(EXCLUDED.promotion_id, order_ads_attribution.promotion_id),
      promotion_name = COALESCE(EXCLUDED.promotion_name, order_ads_attribution.promotion_name)
  `;
}

export async function loadOrderAdsAttribution(orderId: string): Promise<OrderAdsAttribution | null> {
  if (!orderId) return null;
  try {
    await ensureOrderAdsAttributionSchema();
    const rows = await prisma.$queryRaw<OrderAdsAttribution[]>`
      SELECT utm_source, utm_medium, utm_campaign, utm_content, utm_term,
             gclid, fbclid, landing, promotion_id, promotion_name
      FROM order_ads_attribution WHERE order_id = ${orderId} LIMIT 1
    `;
    return rows?.[0] || null;
  } catch {
    return null;
  }
}

export async function persistOrderAdsFromRequest(orderId: string, req: Request): Promise<void> {
  try {
    await storeOrderAdsAttribution(orderId, extractOrderAdsAttribution(req));
  } catch {
    /* non-fatal */
  }
}
