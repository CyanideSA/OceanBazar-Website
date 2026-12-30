import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { requireRole } from '../../middleware/auth';

const router = Router();

function toCamel(s: string) {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}
function camelizeObj(obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[toCamel(k)] = v;
  return out;
}

const JSON_FIELDS = new Set([
  'hero_slides',
  'product_banners',
  'featured_product_ids',
  'best_deals_product_ids',
  'new_arrivals_product_ids',
  'testimonials',
  'trust_badges',
  'trust_badge_catalog',
  'storefront_popups',
  'frequently_searched',
  'homepage_edits',
  'page_content',
  'leadership_team',
  'app_download',
  'ob_points_rules',
]);

const STRING_LIMITS: Record<string, number> = {
  support_email: 255,
  support_phone: 50,
  facebook_url: 500,
  twitter_url: 500,
  instagram_url: 500,
  youtube_url: 500,
  threads_url: 500,
  business_inquiry_email: 255,
  legal_name: 255,
  trade_license_no: 100,
  tin_number: 100,
  logo_dark_url: 500,
  logo_light_url: 500,
  favicon_url: 500,
  default_courier: 50,
  default_hero_animation: 50,
  sslcommerz_store_id: 255,
  sslcommerz_store_password: 255,
  pathao_client_id: 255,
  pathao_client_secret: 255,
  pathao_store_id: 255,
  steadfast_api_key: 255,
  steadfast_secret_key: 255,
  redx_api_key: 255,
  paperfly_username: 255,
  paperfly_password: 255,
  paperfly_key: 255,
};

const ALLOWED = [
  'support_email',
  'support_phone',
  'facebook_url',
  'twitter_url',
  'instagram_url',
  'youtube_url',
  'threads_url',
  'contact_address',
  'business_inquiry_email',
  'legal_name',
  'trade_license_no',
  'tin_number',
  'registered_address',
  'management_details',
  'company_vision',
  'leadership_intro',
  'leadership_team',
  'hero_slides',
  'product_banners',
  'featured_product_ids',
  'best_deals_product_ids',
  'new_arrivals_product_ids',
  'testimonials',
  'trust_badges',
  'trust_badge_catalog',
  'storefront_popups',
  'frequently_searched',
  'homepage_edits',
  'page_content',
  'app_download',
  'ob_points_rules',
  'default_banner_rotation_ms',
  'testimonial_carousel_ms',
  'show_product_reviews',
  'use_display_order_boost',
  'default_hero_animation',
  'sslcommerz_store_id',
  'sslcommerz_store_password',
  'pathao_client_id',
  'pathao_client_secret',
  'pathao_store_id',
  'steadfast_api_key',
  'steadfast_secret_key',
  'redx_api_key',
  'paperfly_username',
  'paperfly_password',
  'paperfly_key',
  'logo_dark_url',
  'logo_light_url',
  'favicon_url',
  'default_courier',
];

function coerceValue(key: string, raw: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: raw };

  if (key === 'show_product_reviews' || key === 'use_display_order_boost') {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    if (raw === 'true' || raw === 1 || raw === '1') return { ok: true, value: true };
    if (raw === 'false' || raw === 0 || raw === '0') return { ok: true, value: false };
    return { ok: false, error: `${key} must be a boolean` };
  }

  if (key === 'default_banner_rotation_ms' || key === 'testimonial_carousel_ms') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${key} must be a non-negative number` };
    return { ok: true, value: Math.round(n) };
  }

  if (JSON_FIELDS.has(key)) {
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed !== null && typeof parsed === 'object') return { ok: true, value: parsed };
        return { ok: false, error: `${key} must be a JSON object or array` };
      } catch {
        return { ok: false, error: `${key} is not valid JSON` };
      }
    }
    if (typeof raw !== 'object') return { ok: false, error: `${key} must be an object or array` };
    return { ok: true, value: raw };
  }

  if (typeof raw === 'string') {
    const limit = STRING_LIMITS[key];
    if (limit && raw.length > limit) return { ok: false, error: `${key} exceeds ${limit} characters` };
    return { ok: true, value: raw };
  }

  return { ok: true, value: raw };
}

function buildUpdateData(body: Record<string, unknown>): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const updateData: Record<string, unknown> = { updated_at: new Date() };
  for (const key of ALLOWED) {
    const camelKey = toCamel(key);
    // Ignore duplicate *Json string keys from older clients
    if (Object.prototype.hasOwnProperty.call(body, `${camelKey}Json`)) {
      /* intentional no-op — prefer structured field */
    }
    let raw: unknown;
    if (body[key] !== undefined) raw = body[key];
    else if (body[camelKey] !== undefined) raw = body[camelKey];
    else continue;

    const coerced = coerceValue(key, raw);
    if (!coerced.ok) return coerced;
    updateData[key] = coerced.value;
  }
  return { ok: true, data: updateData };
}

const DEFAULT_APP_DOWNLOAD = {
  storefrontAndroidUrl: 'https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk',
  storefrontIosUrl: '',
  adminAndroidUrl: 'https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk',
  adminIosUrl: '',
};

function normalizeAppDownload(raw: unknown) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const cleanUrl = (v: unknown, fallback: string) => {
    if (v === undefined || v === null) return fallback;
    return String(v).trim().slice(0, 500);
  };
  return {
    storefrontAndroidUrl: cleanUrl(src.storefrontAndroidUrl ?? src.storefront_android_url, DEFAULT_APP_DOWNLOAD.storefrontAndroidUrl),
    storefrontIosUrl: cleanUrl(src.storefrontIosUrl ?? src.storefront_ios_url, DEFAULT_APP_DOWNLOAD.storefrontIosUrl),
    adminAndroidUrl: cleanUrl(src.adminAndroidUrl ?? src.admin_android_url, DEFAULT_APP_DOWNLOAD.adminAndroidUrl),
    adminIosUrl: cleanUrl(src.adminIosUrl ?? src.admin_ios_url, DEFAULT_APP_DOWNLOAD.adminIosUrl),
  };
}

// GET /api/admin/global-settings
router.get('/', async (_req: Request, res: Response) => {
  try {
    let settings = await prisma.site_settings.findFirst({ where: { id: 'default' } });
    if (!settings) {
      settings = await prisma.site_settings.create({ data: { id: 'default' } });
    }
    const pageContent =
      settings.page_content && typeof settings.page_content === 'object' && !Array.isArray(settings.page_content)
        ? (settings.page_content as Record<string, unknown>)
        : {};
    const appDownload = normalizeAppDownload(settings.app_download);
    res.json({
      ...settings,
      ...camelizeObj(settings as unknown as Record<string, unknown>),
      appDownload,
      heroSlidesMid1: Array.isArray(pageContent.heroSlidesMid1) ? pageContent.heroSlidesMid1 : [],
      heroSlidesMid2: Array.isArray(pageContent.heroSlidesMid2) ? pageContent.heroSlidesMid2 : [],
      heroSlidesMid3: Array.isArray(pageContent.heroSlidesMid3) ? pageContent.heroSlidesMid3 : [],
      categoryProductBanners: Array.isArray(pageContent.categoryProductBanners)
        ? pageContent.categoryProductBanners
        : [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load settings';
    console.error('[global-settings] GET failed:', err);
    // #region agent log
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'ba147f' },
      body: JSON.stringify({
        sessionId: 'ba147f',
        runId: 'p0-502',
        hypothesisId: 'A',
        location: 'global-settings.ts:GET',
        message: 'get_failed',
        data: { err: message.slice(0, 200), code: (err as { code?: string })?.code || null },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    res.status(500).json({ error: message, code: (err as { code?: string })?.code });
  }
});

// PUT /api/admin/global-settings
router.put('/', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const built = buildUpdateData(body);
    if (!built.ok) {
      return res.status(400).json({ error: built.error });
    }

    // Merge separated hero slide sections & category product banners cleanly into page_content JSON
    const extraKeys = ['heroSlidesMid1', 'heroSlidesMid2', 'heroSlidesMid3', 'categoryProductBanners'] as const;
    const hasExtraPageContent = extraKeys.some((k) => body[k] !== undefined);
    if (hasExtraPageContent || built.data.page_content !== undefined) {
      const existingRow = await prisma.site_settings.findFirst({
        where: { id: 'default' },
        select: { page_content: true },
      });
      const existingPageContent =
        existingRow?.page_content &&
        typeof existingRow.page_content === 'object' &&
        !Array.isArray(existingRow.page_content)
          ? (existingRow.page_content as Record<string, unknown>)
          : {};
      const basePageContent: Record<string, unknown> =
        built.data.page_content && typeof built.data.page_content === 'object' && !Array.isArray(built.data.page_content)
          ? {
              ...(Array.isArray(existingPageContent.homepageFeaturedCategoryIds)
                ? { homepageFeaturedCategoryIds: existingPageContent.homepageFeaturedCategoryIds }
                : {}),
              ...(built.data.page_content as Record<string, unknown>),
            }
          : { ...existingPageContent };

      for (const k of extraKeys) {
        if (body[k] === undefined) continue;
        let val = body[k];
        if (typeof val === 'string') {
          try {
            val = JSON.parse(val);
          } catch {
            return res.status(400).json({ error: `${k} is not valid JSON` });
          }
        }
        if (Array.isArray(val)) {
          basePageContent[k] = val;
        }
      }
      built.data.page_content = basePageContent;
    }

    // #region agent log
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'ba147f' },
      body: JSON.stringify({
        sessionId: 'ba147f',
        runId: 'p0-502',
        hypothesisId: 'B',
        location: 'global-settings.ts:PUT',
        message: 'put_attempt',
        data: { keys: Object.keys(built.data).filter((k) => k !== 'updated_at') },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    if (built.data.app_download !== undefined) {
      built.data.app_download = normalizeAppDownload(built.data.app_download);
    }

    const settings = await prisma.site_settings.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...built.data },
      update: built.data,
    });

    // Keep mobile_app_releases in-app update URLs in sync whenever appDownload links are saved
    if (built.data.app_download) {
      const normalizedLinks = normalizeAppDownload(built.data.app_download);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dbAny = prisma as any;
      try {
        await Promise.all([
          dbAny.mobileAppRelease.upsert({
            where: { app: 'store' },
            create: {
              id: 'mob_store_default',
              app: 'store',
              runtimeVersion: '1.0.0',
              otaVersion: '1.0.0-ota.1',
              minVersion: '1.0.0',
              latestVersion: '1.0.0',
              forceUpdate: true,
              playStoreUrl: normalizedLinks.storefrontAndroidUrl || null,
              appStoreUrl: normalizedLinks.storefrontIosUrl || null,
              active: true,
            },
            update: {
              playStoreUrl: normalizedLinks.storefrontAndroidUrl || null,
              appStoreUrl: normalizedLinks.storefrontIosUrl || null,
            },
          }),
          dbAny.mobileAppRelease.upsert({
            where: { app: 'admin' },
            create: {
              id: 'mob_admin_default',
              app: 'admin',
              runtimeVersion: '1.0.0',
              otaVersion: '1.0.0-ota.1',
              minVersion: '1.0.0',
              latestVersion: '1.0.0',
              forceUpdate: true,
              playStoreUrl: normalizedLinks.adminAndroidUrl || null,
              appStoreUrl: normalizedLinks.adminIosUrl || null,
              active: true,
            },
            update: {
              playStoreUrl: normalizedLinks.adminAndroidUrl || null,
              appStoreUrl: normalizedLinks.adminIosUrl || null,
            },
          }),
        ]);
      } catch (syncErr) {
        console.warn('[global-settings] mobile_app_releases sync warning (non-fatal):', syncErr);
      }
    }

    try {
      const { getRedisClient } = await import('../../cache/redisClient');
      const redis = await getRedisClient();
      if (redis) {
        await redis.del('storefront:settings');
        const productCacheKeys = await redis.keys('bff:products:*').catch(() => [] as string[]);
        if (productCacheKeys.length > 0) {
          await redis.del(productCacheKeys).catch(() => {});
        }
      }
    } catch {
      /* non-fatal */
    }

    // Fire-and-forget storefront ISR revalidation (web container).
    const revalidateUrl = process.env.STOREFRONT_REVALIDATE_URL;
    const revalidateSecret = process.env.REVALIDATE_SECRET;
    if (revalidateUrl && revalidateSecret) {
      fetch(revalidateUrl, {
        method: 'POST',
        headers: { 'x-revalidate-secret': revalidateSecret },
      }).catch((err) => {
        console.warn('[global-settings] storefront revalidate failed:', (err as Error)?.message);
      });
    }

    await prisma.auditLog
      .create({
        data: {
          adminId: req.admin!.adminId,
          action: 'UPDATE_GLOBAL_SETTINGS',
          targetType: 'site_settings',
          targetId: 'default',
          details: { updatedKeys: Object.keys(built.data).filter((k) => k !== 'updated_at') },
        },
      })
      .catch((auditErr) => {
        console.warn('[global-settings] audit log failed (non-fatal):', (auditErr as Error)?.message);
      });

    // #region agent log
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'ba147f' },
      body: JSON.stringify({
        sessionId: 'ba147f',
        runId: 'p0-502',
        hypothesisId: 'B',
        location: 'global-settings.ts:PUT',
        message: 'put_ok',
        data: { id: settings.id },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    return res.json({
      ...settings,
      ...camelizeObj(settings as unknown as Record<string, unknown>),
      appDownload: normalizeAppDownload(settings.app_download),
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : 'Failed to save settings';
    console.error('[global-settings] PUT failed:', code, message);
    // #region agent log
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'ba147f' },
      body: JSON.stringify({
        sessionId: 'ba147f',
        runId: 'p0-502',
        hypothesisId: 'A',
        location: 'global-settings.ts:PUT',
        message: 'put_failed',
        data: { code: code || null, err: message.slice(0, 240) },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    if (code === 'P2022' || code === 'P2021') {
      return res.status(500).json({
        error: message,
        code,
        hint: 'run migrations',
      });
    }
    if (code === 'P2002' || code === 'P2003') {
      return res.status(409).json({ error: message, code });
    }
    return res.status(500).json({ error: message, code });
  }
});

export default router;
