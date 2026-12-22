import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { getRedisClient } from '../cache/redisClient';
import { normalizeSteadfastPhone } from '../services/steadfastService';
import { checkOrderSpamGuard, checkPhoneFraud } from '../services/fraudCheckService';
import { getGrowthOpsConfig, getPublicPixelsConfig } from '../services/growthOpsConfigService';
import { notifyTelegramOrderEvent } from '../services/telegramService';
import { notifyCustomerOrderSms } from '../services/bdSmsService';
import { findOrCreateGuestCustomer } from '../services/guestCustomerService';
import { generateEntityId, formatOrderNumber } from '../utils/hexId';
import { emitAdminEvent } from '../lib/adminEvents';

const router = Router();

const REDIRECT_MAP_CACHE_KEY = 'url_redirects:map:v1';

// ─── 1. Incomplete Order Capture (Web, Storefront App & Landing Pages) ───────
// POST /api/checkout/incomplete
router.post('/checkout/incomplete', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const phone = normalizeSteadfastPhone(body.phone);
    if (!/^01\d{9}$/.test(phone)) {
      res.status(200).json({ captured: false, reason: 'waiting_for_valid_bd_phone' });
      return;
    }

    const sessionId = String(body.sessionId || body.session_id || '').trim().slice(0, 128) || null;
    const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
    const subtotal = Math.max(0, Number(body.subtotal) || 0);
    const source = String(body.source || 'storefront').slice(0, 32);
    const landingPageSlug = body.landingPageSlug ? String(body.landingPageSlug).slice(0, 160) : null;
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim().slice(0, 64);

    // Upsert active incomplete checkout for this phone within the last 24h
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await prisma.incompleteOrder.findFirst({
      where: {
        phone,
        status: { in: ['new', 'contacted'] },
        createdAt: { gte: since },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (existing) {
      const updated = await prisma.incompleteOrder.update({
        where: { id: existing.id },
        data: {
          sessionId: sessionId || existing.sessionId,
          customerName: body.customerName ? String(body.customerName).trim().slice(0, 255) : existing.customerName,
          email: body.email ? String(body.email).trim().slice(0, 255) : existing.email,
          address: body.address ? String(body.address).trim() : existing.address,
          district: body.district ? String(body.district).trim().slice(0, 100) : existing.district,
          thana: body.thana ? String(body.thana).trim().slice(0, 120) : existing.thana,
          items: items.length > 0 ? items : (existing.items as any),
          subtotal: subtotal > 0 ? subtotal : existing.subtotal,
          landingPageSlug: landingPageSlug || existing.landingPageSlug,
          ipAddress: ip || existing.ipAddress,
        },
      });
      res.json({ captured: true, id: updated.id });
      return;
    }

    const created = await prisma.incompleteOrder.create({
      data: {
        id: uuidv4(),
        sessionId,
        phone,
        customerName: body.customerName ? String(body.customerName).trim().slice(0, 255) : null,
        email: body.email ? String(body.email).trim().slice(0, 255) : null,
        address: body.address ? String(body.address).trim() : null,
        district: body.district ? String(body.district).trim().slice(0, 100) : null,
        thana: body.thana ? String(body.thana).trim().slice(0, 120) : null,
        items,
        subtotal,
        source,
        landingPageSlug,
        status: 'new',
        ipAddress: ip || null,
      },
    });
    res.status(201).json({ captured: true, id: created.id });
  } catch (err) {
    console.warn('[incomplete-order] capture error:', (err as Error)?.message);
    res.status(200).json({ captured: false });
  }
});

// ─── 2. Public Pixels Config (Meta Pixel ID + GA4 Measurement ID) ────────────
// GET /api/pixels/public
router.get('/pixels/public', async (_req: Request, res: Response) => {
  try {
    const pixels = await getPublicPixelsConfig();
    res.json(pixels);
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'pixels_failed' });
  }
});

// ─── 3. Public Single-Product Landing Page ───────────────────────────────────
// GET /api/landing-pages/:slug
router.get('/landing-pages/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const lp = await prisma.landingPage.findUnique({
      where: { slug },
      include: {
        product: {
          include: {
            pricing: true,
            productAssets: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
            variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
            trustBadges: { include: { badge: true }, orderBy: { sortOrder: 'asc' } },
            productReviews: {
              where: { status: 'approved' },
              orderBy: { createdAt: 'desc' },
              take: 12,
              include: { user: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!lp || lp.status !== 'published') {
      res.status(404).json({ error: 'Landing page not found' });
      return;
    }

    // Async increment view count
    prisma.landingPage.update({ where: { id: lp.id }, data: { views: { increment: 1 } } }).catch(() => {});

    const retail = lp.product.pricing.find((p) => p.customerType === 'retail') || lp.product.pricing[0];
    const pixels = await getPublicPixelsConfig();

    res.json({
      landingPage: {
        id: lp.id,
        slug: lp.slug,
        titleEn: lp.titleEn,
        titleBn: lp.titleBn,
        subtitleEn: lp.subtitleEn,
        subtitleBn: lp.subtitleBn,
        themeConfig: lp.themeConfig,
        modulesConfig: lp.modulesConfig,
        metaPixelId: lp.metaPixelId || pixels.metaPixelId,
        ga4MeasurementId: pixels.ga4MeasurementId,
        views: lp.views + 1,
        ordersCount: lp.ordersCount,
      },
      product: {
        id: lp.product.id,
        titleEn: lp.product.titleEn,
        titleBn: lp.product.titleBn,
        descriptionEn: lp.product.descriptionEn,
        descriptionBn: lp.product.descriptionBn,
        brand: lp.product.brand,
        stock: lp.product.stock,
        weight: lp.product.weight ? Number(lp.product.weight) : 0.5,
        ratingAvg: lp.product.ratingAvg ? Number(lp.product.ratingAvg) : 4.9,
        reviewCount: lp.product.reviewCount,
        price: retail ? Number(retail.price) : 0,
        compareAt: retail?.compareAt ? Number(retail.compareAt) : null,
        assets: lp.product.productAssets.map((a) => ({
          id: a.id,
          url: a.url,
          assetType: a.assetType,
          isPrimary: a.isPrimary,
        })),
        variants: lp.product.variants.map((v) => ({
          id: v.id,
          nameEn: v.nameEn,
          nameBn: v.nameBn,
          priceOverride: v.priceOverride ? Number(v.priceOverride) : null,
          stock: v.stock,
          attributes: v.attributes,
        })),
        trustBadges: lp.product.trustBadges.map((tb) => ({
          id: tb.badge.id,
          nameEn: tb.badge.nameEn,
          nameBn: tb.badge.nameBn,
          iconKey: tb.badge.iconKey,
          iconUrl: tb.badge.iconUrl,
          color: tb.badge.color,
        })),
        reviews: lp.product.productReviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          title: r.title,
          body: r.body,
          authorName: r.user?.name || 'Verified Buyer',
          adminReply: r.adminReply,
          createdAt: r.createdAt,
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_page_error' });
  }
});

// POST /api/landing-pages/:slug/order — Direct 1-Page COD Order from Landing Page
router.post('/landing-pages/:slug/order', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const lp = await prisma.landingPage.findUnique({
      where: { slug },
      include: { product: { include: { pricing: true, productAssets: { orderBy: { isPrimary: 'desc' }, take: 1 } } } },
    });
    if (!lp || lp.status !== 'published') {
      res.status(404).json({ error: 'Landing page not found' });
      return;
    }

    const { name, phone, email, address, district, thana, quantity, variantId, note, shippingFee } = req.body || {};
    const cleanPhone = normalizeSteadfastPhone(phone);
    if (!name?.trim() || !/^01\d{9}$/.test(cleanPhone) || !address?.trim()) {
      res.status(400).json({ error: 'Valid name, 11-digit Bangladesh phone number, and delivery address are required.' });
      return;
    }

    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const guard = await checkOrderSpamGuard({ phone: cleanPhone, ip, incrementOnPass: true });
    if (!guard.allowed) {
      res.status(429).json({ error: guard.reason, code: guard.code });
      return;
    }

    const qty = Math.max(1, Math.min(50, Math.floor(Number(quantity) || 1)));
    const variant = variantId
      ? await prisma.productVariant.findUnique({ where: { id: String(variantId) } })
      : null;
    const retail = lp.product.pricing.find((p) => p.customerType === 'retail') || lp.product.pricing[0];
    const unitPrice = Number(variant?.priceOverride ?? retail?.price ?? 0);
    const unitCost = variant?.costPrice != null
      ? Number(variant.costPrice)
      : lp.product.costPrice != null
        ? Number(lp.product.costPrice)
        : null;

    const districtLower = String(district || '').toLowerCase();
    const calcShipping =
      shippingFee != null && Number.isFinite(Number(shippingFee))
        ? Math.max(0, Number(shippingFee))
        : districtLower.includes('dhaka')
          ? 70
          : districtLower.includes('gazipur') || districtLower.includes('narayanganj')
            ? 100
            : 130;

    const subtotal = unitPrice * qty;
    const total = subtotal + calcShipping;

    const customer = await findOrCreateGuestCustomer({
      name: String(name).trim(),
      email: email?.trim() || `${cleanPhone}@guest.bloomingbuy.shop`,
      phone: cleanPhone,
    });

    const savedAddr = await prisma.savedAddress.create({
      data: {
        userId: customer.id,
        label: 'Landing Page Delivery',
        line1: String(address).trim(),
        city: String(thana || district || 'Dhaka').trim().slice(0, 100),
        district: String(district || 'Dhaka').trim().slice(0, 100),
        isDefault: false,
      },
    });

    const cfg = await getGrowthOpsConfig();
    const orderId = generateEntityId();
    const orderNumber = formatOrderNumber(orderId);
    const imgUrl = lp.product.productAssets[0]?.url || null;

    const order = await prisma.order.create({
      data: {
        id: orderId,
        orderNumber,
        userId: customer.id,
        status: 'pending',
        customerType: 'retail',
        subtotal,
        discount: 0,
        gst: 0,
        shippingFee: calcShipping,
        serviceFee: 0,
        total,
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        codFee: 0,
        packagingCost: cfg.defaultCosts.packagingCost,
        courierCost: calcShipping,
        source: `landing_page:${slug}`,
        shippingAddressId: savedAddr.id,
        notes: note ? String(note).trim() : null,
        items: {
          create: {
            productId: lp.product.id,
            variantId: variant?.id || null,
            productTitle: variant ? `${lp.product.titleEn} — ${variant.nameEn}` : lp.product.titleEn,
            productImage: imgUrl,
            unitPrice,
            unitCost,
            quantity: qty,
            lineTotal: subtotal,
          },
        },
        timeline: {
          create: {
            status: 'pending',
            note: `Order placed via Landing Page (/lp/${slug})`,
            actorType: 'customer',
          },
        },
      },
    });

    // Increment LP order counter & auto-clear matching incomplete orders
    await Promise.all([
      prisma.landingPage.update({ where: { id: lp.id }, data: { ordersCount: { increment: 1 } } }).catch(() => {}),
      prisma.incompleteOrder.updateMany({
        where: { phone: cleanPhone, status: { in: ['new', 'contacted'] } },
        data: { status: 'cleared', convertedOrderId: order.id },
      }).catch(() => {}),
    ]);

    emitAdminEvent('order:created', { id: order.id, orderNumber: order.orderNumber, total, source: order.source });

    // Async Fraud Check + Free Telegram Alert + Customer SMS
    checkPhoneFraud(cleanPhone)
      .then((fraud) =>
        notifyTelegramOrderEvent('new_order', {
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: String(name).trim(),
          customerPhone: cleanPhone,
          customerAddress: `${address}, ${thana || ''}, ${district || ''}`,
          total,
          paymentMethod: 'COD',
          source: `Landing Page (/${slug})`,
          items: [{ title: lp.product.titleEn, quantity: qty, unitPrice }],
          fraudVerdict: fraud.combined.verdict,
          fraudSuccessRate: fraud.combined.successRate,
        }),
      )
      .catch(() => {});

    notifyCustomerOrderSms('received', {
      phone: cleanPhone,
      customerName: String(name).trim(),
      orderNumber: order.orderNumber,
      total,
    }).catch(() => {});

    res.status(201).json({
      ok: true,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        subtotal,
        shippingFee: calcShipping,
        total,
        status: order.status,
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_order_failed' });
  }
});

// ─── 4. Public Curated Ads Page ──────────────────────────────────────────────
// GET /api/ads-pages/:slug
router.get('/ads-pages/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const page = await prisma.adsPage.findUnique({ where: { slug } });
    if (!page || !page.active) {
      res.status(404).json({ error: 'Ads campaign page not found' });
      return;
    }

    prisma.adsPage.update({ where: { id: page.id }, data: { views: { increment: 1 } } }).catch(() => {});

    const explicitIds = Array.isArray(page.productIds) ? (page.productIds as string[]).filter(Boolean) : [];
    const where: any = { status: 'active' };
    if (explicitIds.length > 0) {
      where.id = { in: explicitIds };
    } else if (page.categoryId) {
      where.productCategories = { some: { categoryId: page.categoryId } };
    }

    const products = await prisma.product.findMany({
      where,
      take: 48,
      orderBy: [{ isBestSeller: 'desc' }, { updatedAt: 'desc' }],
      include: {
        pricing: true,
        productAssets: { where: { assetType: 'image' }, orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 2 },
      },
    });

    const pixels = await getPublicPixelsConfig();

    res.json({
      adsPage: {
        id: page.id,
        slug: page.slug,
        titleEn: page.titleEn,
        titleBn: page.titleBn,
        subtitleEn: page.subtitleEn,
        subtitleBn: page.subtitleBn,
        bannerUrl: page.bannerUrl,
        metaPixelId: page.metaPixelId || pixels.metaPixelId,
        ga4MeasurementId: pixels.ga4MeasurementId,
        utmDefaults: page.utmDefaults,
        views: page.views + 1,
      },
      products: products.map((p) => {
        const retail = p.pricing.find((pr) => pr.customerType === 'retail') || p.pricing[0];
        return {
          id: p.id,
          titleEn: p.titleEn,
          titleBn: p.titleBn,
          brand: p.brand,
          stock: p.stock,
          ratingAvg: p.ratingAvg ? Number(p.ratingAvg) : 0,
          reviewCount: p.reviewCount,
          price: retail ? Number(retail.price) : 0,
          compareAt: retail?.compareAt ? Number(retail.compareAt) : null,
          image: p.productAssets[0]?.url || null,
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'ads_page_failed' });
  }
});

// ─── 5. Public URL Redirect Lookup (Cached in Redis for Next.js Middleware) ──
// GET /api/redirects/lookup?path=/old-path
router.get('/redirects/lookup', async (req: Request, res: Response) => {
  try {
    const rawPath = String(req.query.path || '').trim();
    if (!rawPath) {
      res.json({ match: null });
      return;
    }
    const normalizedPath = rawPath.startsWith('/') ? rawPath.replace(/\/+$/, '') || '/' : `/${rawPath}`;

    let map: Record<string, { id: string; toPath: string; statusCode: number }> | null = null;
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(REDIRECT_MAP_CACHE_KEY);
      if (cached) map = JSON.parse(cached);
    } catch { /* non-fatal */ }

    if (!map) {
      const rows = await prisma.urlRedirect.findMany({ where: { active: true } });
      map = {};
      for (const r of rows) {
        const key = r.fromPath.replace(/\/+$/, '') || '/';
        map[key.toLowerCase()] = { id: r.id, toPath: r.toPath, statusCode: r.statusCode };
      }
      try {
        const redis = await getRedisClient();
        await redis.setEx(REDIRECT_MAP_CACHE_KEY, 180, JSON.stringify(map));
      } catch { /* non-fatal */ }
    }

    const hit = map[normalizedPath.toLowerCase()] || null;
    if (hit) {
      prisma.urlRedirect.update({ where: { id: hit.id }, data: { hits: { increment: 1 } } }).catch(() => {});
    }
    res.json({ match: hit ? { toPath: hit.toPath, statusCode: hit.statusCode } : null });
  } catch {
    res.json({ match: null });
  }
});

export default router;
