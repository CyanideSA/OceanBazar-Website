import { prisma } from '../lib/prisma';
import { getRedisClient } from '../cache/redisClient';

export interface GrowthOpsConfig {
  telegram: {
    enabled: boolean;
    botToken: string;
    chatIds: string[];
    onNewOrder: boolean;
    onPayment: boolean;
    onCancelled: boolean;
  };
  sms: {
    enabled: boolean;
    provider: 'bulksmsbd' | 'alphasms' | 'sslwireless' | 'custom_http' | 'twilio';
    apiKey: string;
    senderId: string;
    customUrl: string;
    onOrderReceived: boolean;
    onOrderShipped: boolean;
    onOrderDelivered: boolean;
    templates: {
      received: string;
      shipped: string;
      delivered: string;
    };
  };
  pixels: {
    metaPixelId: string;
    metaCapiToken: string;
    ga4MeasurementId: string;
  };
  fraud: {
    enabled: boolean;
    hourlyPhoneCap: number;
    hourlyIpCap: number;
  };
  defaultCosts: {
    packagingCost: number;
    defaultCourierCost: number;
    codFeePercent: number;
    paymentFeePercent: number;
  };
  seo: {
    googleSiteVerification: string;
    bingSiteVerification: string;
    indexNowKey: string;
    indexNowEnabled: boolean;
  };
}

const CACHE_KEY = 'storefront:growth-ops-config:v1';
const CACHE_TTL = 120;

export function getDefaultGrowthOpsConfig(): GrowthOpsConfig {
  const envChatIds = String(process.env.TELEGRAM_ADMIN_CHAT_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    telegram: {
      enabled: Boolean(process.env.TELEGRAM_BOT_TOKEN && envChatIds.length > 0),
      botToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
      chatIds: envChatIds,
      onNewOrder: true,
      onPayment: true,
      onCancelled: true,
    },
    sms: {
      enabled: false,
      provider: 'bulksmsbd',
      apiKey: '',
      senderId: 'BloomingBuy',
      customUrl: '',
      onOrderReceived: true,
      onOrderShipped: true,
      onOrderDelivered: true,
      templates: {
        received: 'Dear {name}, your Blooming Buy order #{order_id} (BDT {total}) is confirmed! Track: {tracking_url}',
        shipped: 'Great news {name}! Blooming Buy order #{order_id} has been shipped. Track live: {tracking_url}',
        delivered: 'Thank you {name}! Your Blooming Buy order #{order_id} has been delivered. Enjoy your purchase!',
      },
    },
    pixels: {
      metaPixelId: (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim(),
      metaCapiToken: (process.env.META_CAPI_ACCESS_TOKEN || '').trim(),
      ga4MeasurementId: (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-K5R5FBQYKP').trim(),
    },
    fraud: {
      enabled: true,
      hourlyPhoneCap: 3,
      hourlyIpCap: 6,
    },
    defaultCosts: {
      packagingCost: 25,
      defaultCourierCost: 70,
      codFeePercent: 1,
      paymentFeePercent: 0,
    },
    seo: {
      googleSiteVerification: (process.env.GOOGLE_SITE_VERIFICATION || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '').trim(),
      bingSiteVerification: (process.env.BING_SITE_VERIFICATION || process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || '').trim(),
      indexNowKey: (process.env.INDEXNOW_KEY || 'bb8f4e2a9c1d7e6f3a0b5c8d2e1f4a7b').trim(),
      indexNowEnabled: true,
    },
  };
}

function mergeConfig(raw: any): GrowthOpsConfig {
  const d = getDefaultGrowthOpsConfig();
  if (!raw || typeof raw !== 'object') return d;
  return {
    telegram: {
      enabled: typeof raw.telegram?.enabled === 'boolean' ? raw.telegram.enabled : d.telegram.enabled,
      botToken: String(raw.telegram?.botToken || d.telegram.botToken || '').trim(),
      chatIds: Array.isArray(raw.telegram?.chatIds)
        ? raw.telegram.chatIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
        : d.telegram.chatIds,
      onNewOrder: raw.telegram?.onNewOrder !== false,
      onPayment: raw.telegram?.onPayment !== false,
      onCancelled: raw.telegram?.onCancelled !== false,
    },
    sms: {
      enabled: Boolean(raw.sms?.enabled),
      provider: ['bulksmsbd', 'alphasms', 'sslwireless', 'custom_http', 'twilio'].includes(raw.sms?.provider)
        ? raw.sms.provider
        : d.sms.provider,
      apiKey: String(raw.sms?.apiKey || '').trim(),
      senderId: String(raw.sms?.senderId || d.sms.senderId).trim(),
      customUrl: String(raw.sms?.customUrl || '').trim(),
      onOrderReceived: raw.sms?.onOrderReceived !== false,
      onOrderShipped: raw.sms?.onOrderShipped !== false,
      onOrderDelivered: raw.sms?.onOrderDelivered !== false,
      templates: {
        received: String(raw.sms?.templates?.received || d.sms.templates.received),
        shipped: String(raw.sms?.templates?.shipped || d.sms.templates.shipped),
        delivered: String(raw.sms?.templates?.delivered || d.sms.templates.delivered),
      },
    },
    pixels: {
      metaPixelId: String(raw.pixels?.metaPixelId || d.pixels.metaPixelId || '').trim(),
      metaCapiToken: String(raw.pixels?.metaCapiToken || d.pixels.metaCapiToken || '').trim(),
      ga4MeasurementId: String(raw.pixels?.ga4MeasurementId || d.pixels.ga4MeasurementId || '').trim(),
    },
    fraud: {
      enabled: raw.fraud?.enabled !== false,
      hourlyPhoneCap: Math.max(1, Math.min(50, Number(raw.fraud?.hourlyPhoneCap) || d.fraud.hourlyPhoneCap)),
      hourlyIpCap: Math.max(1, Math.min(100, Number(raw.fraud?.hourlyIpCap) || d.fraud.hourlyIpCap)),
    },
    defaultCosts: {
      packagingCost: Math.max(0, Number(raw.defaultCosts?.packagingCost ?? d.defaultCosts.packagingCost) || 0),
      defaultCourierCost: Math.max(0, Number(raw.defaultCosts?.defaultCourierCost ?? d.defaultCosts.defaultCourierCost) || 0),
      codFeePercent: Math.max(0, Math.min(20, Number(raw.defaultCosts?.codFeePercent ?? d.defaultCosts.codFeePercent) || 0)),
      paymentFeePercent: Math.max(0, Math.min(20, Number(raw.defaultCosts?.paymentFeePercent ?? d.defaultCosts.paymentFeePercent) || 0)),
    },
    seo: {
      googleSiteVerification: String(raw.seo?.googleSiteVerification ?? d.seo.googleSiteVerification ?? '').trim(),
      bingSiteVerification: String(raw.seo?.bingSiteVerification ?? d.seo.bingSiteVerification ?? '').trim(),
      indexNowKey: String(raw.seo?.indexNowKey || d.seo.indexNowKey || 'bb8f4e2a9c1d7e6f3a0b5c8d2e1f4a7b').trim().replace(/[^a-zA-Z0-9-]/g, ''),
      indexNowEnabled: raw.seo?.indexNowEnabled !== false,
    },
  };
}

export async function getGrowthOpsConfig(bypassCache = false): Promise<GrowthOpsConfig> {
  if (!bypassCache) {
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(CACHE_KEY);
      if (cached) return mergeConfig(JSON.parse(cached));
    } catch { /* non-fatal */ }
  }
  try {
    const row = await prisma.site_settings.findUnique({
      where: { id: 'default' },
      select: { growth_ops_config: true },
    });
    const merged = mergeConfig(row?.growth_ops_config);
    try {
      const redis = await getRedisClient();
      await redis.setEx(CACHE_KEY, CACHE_TTL, JSON.stringify(merged));
    } catch { /* non-fatal */ }
    return merged;
  } catch {
    return getDefaultGrowthOpsConfig();
  }
}

export async function saveGrowthOpsConfig(patch: Partial<GrowthOpsConfig>): Promise<GrowthOpsConfig> {
  const current = await getGrowthOpsConfig(true);
  const next = mergeConfig({
    telegram: { ...current.telegram, ...(patch.telegram || {}) },
    sms: {
      ...current.sms,
      ...(patch.sms || {}),
      templates: { ...current.sms.templates, ...(patch.sms?.templates || {}) },
    },
    pixels: { ...current.pixels, ...(patch.pixels || {}) },
    fraud: { ...current.fraud, ...(patch.fraud || {}) },
    defaultCosts: { ...current.defaultCosts, ...(patch.defaultCosts || {}) },
    seo: { ...current.seo, ...(patch.seo || {}) },
  });

  await prisma.site_settings.upsert({
    where: { id: 'default' },
    create: { id: 'default', growth_ops_config: next as any, updated_at: new Date() },
    update: { growth_ops_config: next as any, updated_at: new Date() },
  });

  try {
    const redis = await getRedisClient();
    await redis.del(CACHE_KEY);
    await redis.del('storefront:settings');
  } catch { /* non-fatal */ }

  return next;
}

/** Public-safe subset exposed to Storefront Web & Mobile App (no tokens/secrets). */
export async function getPublicPixelsConfig(): Promise<{
  metaPixelId: string;
  ga4MeasurementId: string;
}> {
  const cfg = await getGrowthOpsConfig();
  return {
    metaPixelId: cfg.pixels.metaPixelId,
    ga4MeasurementId: cfg.pixels.ga4MeasurementId,
  };
}

export async function getPublicSeoVerificationConfig(): Promise<{
  google: string;
  bing: string;
  indexNowKey: string;
  indexNowEnabled: boolean;
}> {
  const cfg = await getGrowthOpsConfig();
  return {
    google: cfg.seo.googleSiteVerification,
    bing: cfg.seo.bingSiteVerification,
    indexNowKey: cfg.seo.indexNowKey,
    indexNowEnabled: cfg.seo.indexNowEnabled,
  };
}
