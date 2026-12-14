import { Router, Request, Response } from 'express';
import { getRedisClient } from '../cache/redisClient';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { validateCoupon, applyCoupon, type CouponType } from '../utils/couponRules';
import { calculateOrderTotals } from '../utils/pricing';
import { getActiveTaxPolicy, getActiveGatewayFeePolicy } from '../services/taxVatSystem';

const router = Router();

const CACHE_KEY = 'storefront:settings';
const CACHE_TTL = 300; // 5 minutes

function toCamel(s: string) { return s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()); }
function camelizeObj(obj: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== null && v !== undefined) out[toCamel(k)] = v;
  return out;
}

/**
 * GET /api/storefront/settings
 * Returns public-facing site settings (hero slides, trust badges, etc.).
 * Reads from BFF Prisma DB (authoritative) with Java Core API as secondary.
 * Cached in Redis to avoid DB hits on every page load.
 */
router.get('/settings', async (_req: Request, res: Response) => {
  try {
    // Try Redis cache first
    let redis: Awaited<ReturnType<typeof getRedisClient>> | null = null;
    try {
      redis = await getRedisClient();
    } catch { /* redis unavailable */ }
    if (redis) {
      try {
        const cached = await redis.get(CACHE_KEY);
        if (cached) {
          return res.json(JSON.parse(cached));
        }
      } catch { /* cache miss, proceed */ }
    }

    // Read from BFF Prisma DB (authoritative for CRM-saved settings)
    let dbRow: Record<string, any> | null = null;
    try {
      dbRow = await prisma.site_settings.findFirst({ where: { id: 'default' } });
    } catch (err) {
      console.error('[storefront/settings] prisma findFirst failed:', err);
      // Do not cache empty fallback when DB is broken
      return res.status(500).json({
        error: 'Failed to load storefront settings',
        code: (err as { code?: string })?.code,
        hint: 'run migrations',
      });
    }
    const db = dbRow ? camelizeObj(dbRow as Record<string, any>) : {};

    // Merge: DB fields take priority, then defaults (no unauthenticated Java admin call)
    const m = (key: string, fallback: any = '') => db[key] ?? fallback;

    const popups = Array.isArray(m('storefrontPopups', [])) ? m('storefrontPopups', []) : [];
    const activePopups = popups
      .filter((p: { enabled?: boolean }) => p && p.enabled !== false)
      .sort((a: { sortOrder?: number }, b: { sortOrder?: number }) => (Number(a?.sortOrder) || 0) - (Number(b?.sortOrder) || 0));

    const [taxPolicy, gatewayFeePolicy] = await Promise.all([
      getActiveTaxPolicy().catch(() => null),
      getActiveGatewayFeePolicy().catch(() => null),
    ]);

    const publicSettings = {
      heroSlides: m('heroSlides', []),
      testimonials: m('testimonials', []),
      trustBadges: m('trustBadges', []),
      storefrontPopups: activePopups,
      frequentlySearched: m('frequentlySearched', []),
      homepageEdits: m('homepageEdits', []),
      featuredProductIds: m('featuredProductIds', []),
      bestDealsProductIds: m('bestDealsProductIds', []),
      newArrivalsProductIds: m('newArrivalsProductIds', []),
      defaultBannerRotationMs: Number(m('defaultBannerRotationMs', 6000)),
      testimonialCarouselMs: Number(m('testimonialCarouselMs', 6000)),
      supportEmail: m('supportEmail'),
      supportPhone: m('supportPhone'),
      facebookUrl: m('facebookUrl'),
      instagramUrl: m('instagramUrl'),
      twitterUrl: m('twitterUrl'),
      youtubeUrl: m('youtubeUrl'),
      logoDarkUrl: m('logoDarkUrl'),
      logoLightUrl: m('logoLightUrl'),
      faviconUrl: m('faviconUrl'),
      contactAddress: m('contactAddress'),
      onlinePaymentsEnabled: false,
      paymentNotice: 'Cash on Delivery only — online payment methods are currently disabled',
      taxPolicy: taxPolicy
        ? {
            vatRatePercent: taxPolicy.vatRatePercent,
            vatRate: taxPolicy.vatRate,
            priceInclusive: taxPolicy.priceInclusive,
            taxType: taxPolicy.taxType,
          }
        : {
            vatRatePercent: 7.5,
            vatRate: 0.075,
            priceInclusive: true,
            taxType: 'VAT',
          },
      gatewayFeePolicy: gatewayFeePolicy
        ? {
            provider: gatewayFeePolicy.provider,
            feeRatePercent: gatewayFeePolicy.feeRatePercent,
            feeRate: gatewayFeePolicy.feeRate,
            passThroughToCustomer: gatewayFeePolicy.passThroughToCustomer,
          }
        : {
            provider: 'Online Gateway',
            feeRatePercent: 2.5,
            feeRate: 0.025,
            passThroughToCustomer: false,
          },
    };

    // Cache for next requests
    if (redis) {
      try {
        await redis.set(CACHE_KEY, JSON.stringify(publicSettings), { EX: CACHE_TTL });
      } catch { /* non-fatal */ }
    }

    return res.json(publicSettings);
  } catch (err: any) {
    console.error('[storefront/settings]', err);
    return res.status(500).json({
      error: err?.message || 'Failed to load storefront settings',
      code: err?.code,
    });
  }
});

/**
 * GET /api/storefront/coupons
 * Returns currently active, non-exhausted coupons for checkout (public).
 */
router.get('/coupons', async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        active: true,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
      },
      select: {
        id: true,
        code: true,
        type: true,
        value: true,
        minOrder: true,
        maxUses: true,
        usedCount: true,
        expiresAt: true,
      },
      orderBy: { startsAt: 'desc' },
    });
    const available = coupons
      .filter((c) => !c.maxUses || c.usedCount < c.maxUses)
      .map((c) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: Number(c.value ?? 0),
        minOrder: Number(c.minOrder ?? 0),
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        expiresAt: c.expiresAt,
      }));
    res.json({ coupons: available });
  } catch (err) {
    console.error('[storefront/coupons GET]', err);
    res.json({ coupons: [] });
  }
});

/**
 * POST /api/storefront/coupons/validate
 * Public coupon validation for both guest checkout and logged-in shoppers.
 */
router.post('/coupons/validate', async (req: Request, res: Response) => {
  try {
    const { code, subtotal: rawSubtotal } = req.body as { code?: string; subtotal?: number };
    const normalizedCode = String(code || '').trim().toUpperCase();
    if (!normalizedCode) {
      res.status(400).json({ valid: false, error: 'Please enter a coupon code.' });
      return;
    }

    const coupon = await prisma.coupon.findUnique({ where: { code: normalizedCode } });
    if (!coupon) {
      res.status(404).json({ valid: false, error: 'Invalid coupon code.' });
      return;
    }

    const subtotal = Math.max(0, Number(rawSubtotal ?? 0) || 0);
    const couponData = {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type as CouponType,
      value: Number(coupon.value),
      minOrder: Number(coupon.minOrder),
      maxUses: coupon.maxUses,
      usedCount: coupon.usedCount,
      startsAt: coupon.startsAt,
      expiresAt: coupon.expiresAt,
      active: coupon.active,
    };

    const check = validateCoupon({ coupon: couponData, subtotal });
    if (!check.valid) {
      res.status(400).json({ valid: false, error: check.error || 'Coupon not applicable.' });
      return;
    }

    const applied = applyCoupon(couponData, subtotal);
    const totals = calculateOrderTotals(subtotal, applied.discountAmount, 0, {
      couponFreeShipping: applied.freeShipping,
      couponFreeService: applied.freeService,
      couponFreeVat: applied.freeVat,
    });

    res.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        value: Number(coupon.value),
        minOrder: Number(coupon.minOrder),
      },
      discountAmount: applied.discountAmount,
      freeShipping: applied.freeShipping,
      freeService: applied.freeService,
      freeVat: applied.freeVat,
      subtotal: totals.subtotal,
      gst: totals.gst,
      shippingFee: totals.shippingFee,
      serviceFee: totals.serviceFee,
      total: totals.total,
    });
  } catch (err: any) {
    console.error('[storefront/coupons/validate POST]', err);
    res.status(500).json({ valid: false, error: err?.message || 'Could not validate coupon.' });
  }
});

/**
 * GET /api/storefront/notifications
 * Authenticated customer notifications only. Query-string userId is ignored.
 */
router.get('/notifications', requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  try {
    const notifications = await prisma.notifications.findMany({
      where: {
        OR: [
          { user_id: userId },
          { audience: 'all' },
          { audience: 'customers' },
        ],
      },
      orderBy: { created_at: 'desc' },
      take: 20,
    });
    res.json({ notifications });
  } catch {
    res.json({ notifications: [] });
  }
});

router.post('/notifications/:id/read', requireAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const userId = req.user!.userId;
  try {
    await prisma.notifications.updateMany({
      where: { id, OR: [{ user_id: userId }, { audience: 'all' }, { audience: 'customers' }] },
      data: { read_status: true },
    });
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Could not mark notification as read' });
  }
});

router.post('/notifications/read-all', requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  try {
    await prisma.notifications.updateMany({
      where: { user_id: userId, read_status: false },
      data: { read_status: true },
    });
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Could not mark notifications as read' });
  }
});

export default router;
