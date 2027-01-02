import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { getRedisClient } from '../cache/redisClient';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { validateCoupon, applyCoupon, type CouponType } from '../utils/couponRules';
import { calculateOrderTotals } from '../utils/pricing';
import { getActiveTaxPolicy, getActiveGatewayFeePolicy } from '../services/taxVatSystem';
import { getPublicPixelsConfig, getPublicSeoVerificationConfig } from '../services/growthOpsConfigService';
import { generateEntityId } from '../utils/hexId';
import { ADMIN_PORTAL_URL, sendAdminAlertEmail, sendMail, emailWrapper } from '../services/emailService';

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

    const [taxPolicy, gatewayFeePolicy, pixels, seoVerification] = await Promise.all([
      getActiveTaxPolicy().catch(() => null),
      getActiveGatewayFeePolicy().catch(() => null),
      getPublicPixelsConfig().catch(() => ({ metaPixelId: '', ga4MeasurementId: 'G-K5R5FBQYKP' })),
      getPublicSeoVerificationConfig().catch(() => ({ google: '', bing: '', indexNowKey: '', indexNowEnabled: false })),
    ]);

    const pageContentObj =
      db.pageContent && typeof db.pageContent === 'object' && !Array.isArray(db.pageContent)
        ? (db.pageContent as Record<string, unknown>)
        : {};

    const rawAppDownload =
      db.appDownload && typeof db.appDownload === 'object' && !Array.isArray(db.appDownload)
        ? (db.appDownload as Record<string, unknown>)
        : {};
    const appDownload = {
      storefrontAndroidUrl:
        rawAppDownload.storefrontAndroidUrl !== undefined && rawAppDownload.storefrontAndroidUrl !== null
          ? String(rawAppDownload.storefrontAndroidUrl).trim()
          : 'https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk',
      storefrontIosUrl:
        rawAppDownload.storefrontIosUrl !== undefined && rawAppDownload.storefrontIosUrl !== null
          ? String(rawAppDownload.storefrontIosUrl).trim()
          : '',
      adminAndroidUrl:
        rawAppDownload.adminAndroidUrl !== undefined && rawAppDownload.adminAndroidUrl !== null
          ? String(rawAppDownload.adminAndroidUrl).trim()
          : 'https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk',
      adminIosUrl:
        rawAppDownload.adminIosUrl !== undefined && rawAppDownload.adminIosUrl !== null
          ? String(rawAppDownload.adminIosUrl).trim()
          : '',
    };

    const publicSettings = {
      appDownload,
      heroSlides: m('heroSlides', []),
      heroSlidesMid1: Array.isArray(pageContentObj.heroSlidesMid1) ? pageContentObj.heroSlidesMid1 : [],
      heroSlidesMid2: Array.isArray(pageContentObj.heroSlidesMid2) ? pageContentObj.heroSlidesMid2 : [],
      heroSlidesMid3: Array.isArray(pageContentObj.heroSlidesMid3) ? pageContentObj.heroSlidesMid3 : [],
      categoryProductBanners: Array.isArray(pageContentObj.categoryProductBanners)
        ? pageContentObj.categoryProductBanners
        : [],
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
      showProductReviews: Boolean(m('showProductReviews', false)),
      useDisplayOrderBoost: Boolean(m('useDisplayOrderBoost', true)),
      supportEmail: m('supportEmail'),
      supportPhone: m('supportPhone'),
      businessInquiryEmail: m('businessInquiryEmail', 'admin@bloomingbuy.shop'),
      facebookUrl: m('facebookUrl'),
      instagramUrl: m('instagramUrl'),
      twitterUrl: m('twitterUrl'),
      youtubeUrl: m('youtubeUrl'),
      threadsUrl: m('threadsUrl'),
      logoDarkUrl: m('logoDarkUrl'),
      logoLightUrl: m('logoLightUrl'),
      faviconUrl: m('faviconUrl'),
      contactAddress: m('contactAddress'),
      legalName: m('legalName'),
      tradeLicenseNo: m('tradeLicenseNo'),
      tinNumber: m('tinNumber'),
      registeredAddress: m('registeredAddress'),
      onlinePaymentsEnabled: false,
      paymentNotice: 'Cash on Delivery only — online payment methods are currently disabled',
      pixels,
      seoVerification,
      taxPolicy: taxPolicy
        ? {
            vatRatePercent: taxPolicy.vatRatePercent,
            vatRate: taxPolicy.vatRate,
            priceInclusive: taxPolicy.priceInclusive,
            showVatOnCheckout: taxPolicy.showVatOnCheckout,
            taxType: taxPolicy.taxType,
          }
        : {
            vatRatePercent: 7.5,
            vatRate: 0.075,
            priceInclusive: true,
            showVatOnCheckout: false,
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
        maxUsesPerUser: true,
        loggedInOnly: true,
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
        maxUsesPerUser: c.maxUsesPerUser ?? null,
        loggedInOnly: Boolean(c.loggedInOnly),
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
    const { code, subtotal: rawSubtotal, email, phone } = req.body as {
      code?: string;
      subtotal?: number;
      email?: string;
      phone?: string;
    };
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

    let resolvedUserId: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const payload = jwt.verify(authHeader.slice(7), env.JWT_ACCESS_SECRET) as { userId?: string };
        if (payload?.userId) resolvedUserId = String(payload.userId);
      } catch {
        /* ignore invalid/expired token on public validate */
      }
    }

    if (coupon.loggedInOnly && !resolvedUserId) {
      res.status(403).json({
        valid: false,
        requiresLogin: true,
        error: 'This coupon is exclusive to signed-in Blooming Buy members. Sign in to unlock it!',
      });
      return;
    }

    let userPreviousUses = 0;
    if (coupon.maxUsesPerUser && coupon.maxUsesPerUser > 0) {
      if (!resolvedUserId && (email || phone)) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPhone = String(phone || '').replace(/\D/g, '');
        const orClauses: Array<Record<string, unknown>> = [];
        if (cleanEmail) orClauses.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
        if (cleanPhone.length >= 10) orClauses.push({ phone: { endsWith: cleanPhone.slice(-10) } });
        if (orClauses.length > 0) {
          const matchedUsers = await prisma.user.findMany({
            where: { OR: orClauses },
            select: { id: true },
            take: 5,
          });
          if (matchedUsers.length > 0) {
            userPreviousUses = await prisma.order.count({
              where: {
                userId: { in: matchedUsers.map((u) => u.id) },
                couponId: coupon.id,
                status: { notIn: ['cancelled'] },
              },
            });
          }
        }
      } else if (resolvedUserId) {
        userPreviousUses = await prisma.order.count({
          where: {
            userId: resolvedUserId,
            couponId: coupon.id,
            status: { notIn: ['cancelled'] },
          },
        });
      }
    }

    const subtotal = Math.max(0, Number(rawSubtotal ?? 0) || 0);
    const couponData = {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type as CouponType,
      value: Number(coupon.value),
      minOrder: Number(coupon.minOrder),
      maxUses: coupon.maxUses,
      maxUsesPerUser: coupon.maxUsesPerUser,
      usedCount: coupon.usedCount,
      startsAt: coupon.startsAt,
      expiresAt: coupon.expiresAt,
      active: coupon.active,
    };

    const check = validateCoupon({ coupon: couponData, subtotal, userPreviousUses });
    if (!check.valid) {
      res.status(400).json({ valid: false, error: check.error || 'Coupon not applicable.' });
      return;
    }

    const applied = applyCoupon(couponData, subtotal);
    const taxPolicy = await getActiveTaxPolicy().catch(() => null);
    const totals = calculateOrderTotals(subtotal, applied.discountAmount, 0, {
      couponFreeShipping: applied.freeShipping,
      couponFreeService: applied.freeService,
      couponFreeVat: applied.freeVat,
      vatRate: taxPolicy?.vatRate,
      priceInclusive: taxPolicy?.priceInclusive ?? true,
    });

    res.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        value: Number(coupon.value),
        minOrder: Number(coupon.minOrder),
        maxUsesPerUser: coupon.maxUsesPerUser ?? null,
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
          { audience: 'customer' },
        ],
      },
      orderBy: { created_at: 'desc' },
      take: 30,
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
      where: { id, OR: [{ user_id: userId }, { audience: 'all' }, { audience: 'customers' }, { audience: 'customer' }] },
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

/**
 * POST /api/storefront/business-inquiries
 * Public partner / brand / bulk inquiry submission — persists to business_inquiries + notifies admin@bloomingbuy.shop.
 */
router.post('/business-inquiries', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const fullName = String(body.fullName || body.name || '').trim();
    const businessName = String(body.businessName || body.company || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const businessType = String(body.businessType || body.inquiryType || 'partnership').trim();
    const country = String(body.country || 'Bangladesh').trim();
    const message = String(body.message || '').trim();

    if (!fullName || (!email && !phone) || !message) {
      res.status(400).json({ error: 'Full name, email or phone, and message are required.' });
      return;
    }

    const prismaAny = prisma as any;
    const inquiry = await prismaAny.business_inquiries.create({
      data: {
        id: generateEntityId(),
        full_name: fullName.slice(0, 255),
        business_name: businessName ? businessName.slice(0, 255) : null,
        email: email ? email.slice(0, 255) : null,
        phone: phone ? phone.slice(0, 50) : null,
        business_type: businessType.slice(0, 100),
        country: country.slice(0, 100),
        message,
        status: 'pending',
      },
    });

    void sendAdminAlertEmail(
      `New Business Inquiry — ${businessName || fullName}`,
      `<h2 style="margin:0 0 12px;color:#4B004B;font-size:21px;font-weight:800;">New Business Inquiry</h2>
       <div style="background:#FBF7F0;border:1px solid #E8DCC8;border-radius:12px;padding:16px;font-size:14px;line-height:1.7;">
         <div><strong>Name:</strong> ${fullName}</div>
         ${businessName ? `<div><strong>Company / Brand:</strong> ${businessName}</div>` : ''}
         <div><strong>Type:</strong> ${businessType} · ${country}</div>
         <div><strong>Contact:</strong> ${email || '—'} · ${phone || '—'}</div>
         <div style="margin-top:8px;"><strong>Message:</strong><br/>${message.replace(/\n/g, '<br/>')}</div>
       </div>
       <p style="margin:16px 0 0;"><a href="${ADMIN_PORTAL_URL}" style="display:inline-block;padding:12px 24px;background:#830283;color:#FFFFFF;border-radius:999px;text-decoration:none;font-weight:700;font-size:13.5px;">Review in Admin CRM &rarr;</a></p>`,
      'business_inquiry_admin_alert',
    ).catch(() => {});

    res.status(201).json({ ok: true, inquiry, message: 'Business inquiry received.' });
  } catch (err: any) {
    console.error('[storefront/business-inquiries POST]', err);
    res.status(500).json({ error: 'Failed to submit business inquiry.' });
  }
});

/**
 * POST /api/storefront/contact
 * Public customer Contact Us message — emails contact@bloomingbuy.shop and logs cleanly.
 */
router.post('/contact', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = String(body.name || body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const subject = String(body.subject || 'Customer Contact Inquiry').trim();
    const message = String(body.message || '').trim();

    if (!name || (!email && !phone) || !message) {
      res.status(400).json({ error: 'Name, email or phone, and message are required.' });
      return;
    }

    const contactTo = (process.env.CONTACT_EMAIL || 'contact@bloomingbuy.shop').trim();
    void sendMail(
      contactTo,
      `[Contact Us] ${subject} — ${name}`,
      emailWrapper(
        `<h2 style="margin:0 0 12px;color:#4B004B;">New Contact Message</h2>
         <p><strong>From:</strong> ${name} (${email || 'no email'}${phone ? ` · ${phone}` : ''})</p>
         <p><strong>Subject:</strong> ${subject}</p>
         <div style="background:#FBF7F0;border:1px solid #E8DCC8;border-radius:10px;padding:14px;margin-top:10px;">${message.replace(/\n/g, '<br/>')}</div>`,
      ),
      'contact_us_message',
    ).catch(() => {});

    res.status(201).json({ ok: true, message: 'Message received. Our team will reply shortly.' });
  } catch (err: any) {
    console.error('[storefront/contact POST]', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

export default router;
