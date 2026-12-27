import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { getRedisClient } from '../cache/redisClient';
import { normalizeSteadfastPhone } from '../services/steadfastService';
import { checkOrderSpamGuard, checkPhoneFraud } from '../services/fraudCheckService';
import { getGrowthOpsConfig, getPublicPixelsConfig } from '../services/growthOpsConfigService';
import { notifyTelegramOrderEvent } from '../services/telegramService';
import { notifyCustomerOrderSms } from '../services/bdSmsService';
import { findOrCreateGuestCustomer } from '../services/guestCustomerService';
import { signGuestOrderToken, guestOrderPageUrl } from '../services/guestOrderAccess';
import { validateCoupon, applyCoupon, type CouponType } from '../utils/couponRules';
import { getActiveTaxPolicy, buildOrderTaxSnapshot, persistOrderTaxSnapshot } from '../services/taxVatSystem';
import { ensureFlashSaleSchema, validateFlashQuantity } from '../lib/flashSalesService';
import { generateEntityId, formatOrderNumber } from '../utils/hexId';
import { emitAdminEvent } from '../lib/adminEvents';
import { applyDisplayOrderBoost } from '../lib/displayOrderBoost';

const router = Router();

const REDIRECT_MAP_CACHE_KEY = 'url_redirects:map:v1';

interface ResolvedFlashDeal {
  id: string;
  name: string;
  bannerText: string | null;
  bannerColor: string | null;
  bannerUrl: string | null;
  startsAt: string;
  endsAt: string;
  isLive: boolean;
  flashPrice: number | null;
  originalPrice: number | null;
  maxUnits: number;
  sold: number;
  available: number;
  discountPct: number;
}

async function resolveFlashSaleForProduct(
  productId: string,
  linkedFlashSaleId?: string | null,
): Promise<ResolvedFlashDeal | null> {
  try {
    await ensureFlashSaleSchema();
    const now = new Date();
    // 1. Check explicitly linked flash sale first (even if scheduled or running)
    if (linkedFlashSaleId) {
      const sales = await prisma.$queryRaw<Array<Record<string, any>>>`
        SELECT fs.id, fs.name, fs.banner_text, fs.banner_color, fs.banner_url,
               fs.starts_at, fs.ends_at, fs.is_active, fs.campaign_status,
               fsi.flash_price, fsi.original_price, fsi.max_units, fsi.sold, fsi.reserved
        FROM flash_sales fs
        LEFT JOIN flash_sale_items fsi ON fsi.flash_sale_id = fs.id AND fsi.product_id = ${productId}
        WHERE fs.id = ${linkedFlashSaleId}
        LIMIT 1
      `;
      if (sales[0]) {
        const s = sales[0];
        const start = new Date(s.starts_at);
        const end = new Date(s.ends_at);
        const isLive = Boolean(s.is_active) && s.campaign_status !== 'draft' && start <= now && end >= now;
        const flashPrice = s.flash_price != null ? Number(s.flash_price) : null;
        const origPrice = s.original_price != null ? Number(s.original_price) : null;
        const maxUnits = Number(s.max_units || 15);
        const sold = Number(s.sold || 0) + Number(s.reserved || 0);
        const discountPct =
          flashPrice != null && origPrice && origPrice > flashPrice
            ? Math.round(((origPrice - flashPrice) / origPrice) * 100)
            : 0;
        return {
          id: String(s.id),
          name: String(s.name || 'Flash Sale'),
          bannerText: s.banner_text ? String(s.banner_text) : null,
          bannerColor: s.banner_color ? String(s.banner_color) : null,
          bannerUrl: s.banner_url ? String(s.banner_url) : null,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          isLive,
          flashPrice,
          originalPrice: origPrice,
          maxUnits,
          sold,
          available: Math.max(0, maxUnits - sold),
          discountPct,
        };
      }
    }

    // 2. Otherwise check if product is in any currently live flash sale
    const liveRows = await prisma.$queryRaw<Array<Record<string, any>>>`
      SELECT fs.id, fs.name, fs.banner_text, fs.banner_color, fs.banner_url,
             fs.starts_at, fs.ends_at,
             fsi.flash_price, fsi.original_price, fsi.max_units, fsi.sold, fsi.reserved
      FROM flash_sale_items fsi
      JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
      WHERE fsi.product_id = ${productId}
        AND fs.is_active = TRUE
        AND fs.campaign_status = 'running'
        AND fs.starts_at <= ${now}
        AND fs.ends_at >= ${now}
      ORDER BY fs.priority DESC, fs.ends_at ASC
      LIMIT 1
    `;
    if (!liveRows[0]) return null;
    const s = liveRows[0];
    const flashPrice = s.flash_price != null ? Number(s.flash_price) : null;
    const origPrice = s.original_price != null ? Number(s.original_price) : null;
    const maxUnits = Number(s.max_units || 15);
    const sold = Number(s.sold || 0) + Number(s.reserved || 0);
    const discountPct =
      flashPrice != null && origPrice && origPrice > flashPrice
        ? Math.round(((origPrice - flashPrice) / origPrice) * 100)
        : 0;
    return {
      id: String(s.id),
      name: String(s.name || 'Flash Sale'),
      bannerText: s.banner_text ? String(s.banner_text) : null,
      bannerColor: s.banner_color ? String(s.banner_color) : null,
      bannerUrl: s.banner_url ? String(s.banner_url) : null,
      startsAt: new Date(s.starts_at).toISOString(),
      endsAt: new Date(s.ends_at).toISOString(),
      isLive: true,
      flashPrice,
      originalPrice: origPrice,
      maxUnits,
      sold,
      available: Math.max(0, maxUnits - sold),
      discountPct,
    };
  } catch {
    return null;
  }
}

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
    const basePrice = retail ? Number(retail.price) : 0;
    const baseCompareAt = retail?.compareAt ? Number(retail.compareAt) : null;

    const [pixels, flashSale, qaItems, productBanners, siteSettingsRow, realProductOrderAgg] = await Promise.all([
      getPublicPixelsConfig(),
      resolveFlashSaleForProduct(lp.product.id, lp.flashSaleId),
      prisma
        .$queryRaw<Array<{ id: string; question: string; answer: string | null; asker_name: string | null }>>`
          SELECT id, question, answer, asker_name
          FROM product_qa
          WHERE product_id = ${lp.product.id}
            AND answer IS NOT NULL
            AND (status = 'answered' OR is_approved = TRUE)
          ORDER BY asked_at DESC
          LIMIT 6
        `
        .catch(() => []),
      prisma.productBanner
        .findMany({
          where: { productId: lp.product.id, enabled: true },
          orderBy: { sortOrder: 'asc' },
        })
        .catch(() => []),
      prisma.site_settings
        .findFirst({ where: { id: 'default' }, select: { show_product_reviews: true, use_display_order_boost: true } })
        .catch(() => null),
      prisma.orderItem
        .aggregate({ where: { productId: lp.product.id }, _sum: { quantity: true } })
        .catch(() => null),
    ]);

    const showProductReviews = Boolean((siteSettingsRow as any)?.show_product_reviews);
    const useDisplayOrderBoost = (siteSettingsRow as any)?.use_display_order_boost !== false;
    const realOrdersTotal = Math.max(
      Number(realProductOrderAgg?._sum?.quantity ?? 0),
      Number(lp.ordersCount ?? 0),
    );
    const displayOrdersCount = applyDisplayOrderBoost(lp.product.id, realOrdersTotal, useDisplayOrderBoost);
    const bannerAssets = lp.product.productAssets
      .filter((a) => String(a.assetType || '').toLowerCase() === 'banner')
      .map((a) => ({ id: `asset-${a.id}`, imageUrl: a.url, title: null as string | null, linkUrl: null as string | null }));
    const seenBannerUrls = new Set<string>();
    const combinedBanners = [
      ...productBanners.map((b) => ({
        id: String(b.id),
        imageUrl: b.imageUrl,
        title: b.title ?? null,
        linkUrl: b.linkUrl ?? null,
      })),
      ...bannerAssets,
    ].filter((b) => {
      const u = String(b.imageUrl || '').trim();
      if (!u || seenBannerUrls.has(u)) return false;
      seenBannerUrls.add(u);
      return true;
    });

    const effectivePrice =
      flashSale && flashSale.isLive && flashSale.flashPrice != null && flashSale.flashPrice > 0
        ? flashSale.flashPrice
        : basePrice;
    const effectiveCompareAt =
      flashSale && flashSale.isLive && flashSale.flashPrice != null
        ? Math.max(baseCompareAt || 0, flashSale.originalPrice || basePrice) || null
        : baseCompareAt;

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
        flashSaleId: lp.flashSaleId || flashSale?.id || null,
        ga4MeasurementId: pixels.ga4MeasurementId,
        views: lp.views + 1,
        ordersCount: displayOrdersCount,
      },
      showProductReviews,
      useDisplayOrderBoost,
      flashSale,
      product: {
        id: lp.product.id,
        orderCount: displayOrdersCount,
        titleEn: lp.product.titleEn,
        titleBn: lp.product.titleBn,
        descriptionEn: lp.product.descriptionEn,
        descriptionBn: lp.product.descriptionBn,
        brand: lp.product.brand,
        stock: lp.product.stock,
        weight: lp.product.weight ? Number(lp.product.weight) : 0.5,
        ratingAvg: lp.product.ratingAvg ? Number(lp.product.ratingAvg) : 0,
        reviewCount: lp.product.reviewCount,
        price: effectivePrice,
        compareAt: effectiveCompareAt,
        banners: combinedBanners,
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
        qa: qaItems.map((q) => ({
          id: q.id,
          question: q.question,
          answer: q.answer,
          askerName: q.asker_name || 'Shopper',
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_page_error' });
  }
});

// POST /api/landing-pages/:slug/order — Dual Checkout (Logged-In Member OR Express Guest COD)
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

    const {
      name,
      phone,
      email,
      address,
      district,
      thana,
      quantity,
      variantId,
      note,
      shippingFee,
      couponCode,
      shippingAddressId,
    } = req.body || {};

    // Check optional customer JWT — supports seamless logged-in member checkout!
    let authUser: { id: string; name: string; email: string | null; phone: string | null; userType: string } | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.slice(7), env.JWT_ACCESS_SECRET) as { userId?: string };
        if (decoded?.userId) {
          authUser = await prisma.user.findUnique({
            where: { id: String(decoded.userId) },
            select: { id: true, name: true, email: true, phone: true, userType: true },
          });
        }
      } catch {
        /* fallback cleanly to guest checkout */
      }
    }

    let resolvedSavedAddr: { id: number; line1: string; city: string; district: string } | null = null;
    if (authUser && shippingAddressId) {
      resolvedSavedAddr = await prisma.savedAddress.findFirst({
        where: { id: Number(shippingAddressId), userId: authUser.id },
        select: { id: true, line1: true, city: true, district: true },
      });
    }

    const finalName = String(name || authUser?.name || '').trim();
    const cleanPhone = normalizeSteadfastPhone(phone || authUser?.phone || '');
    const finalAddress = String(address || resolvedSavedAddr?.line1 || '').trim();
    const finalDistrict = String(district || resolvedSavedAddr?.district || 'Dhaka').trim();
    const finalThana = String(thana || resolvedSavedAddr?.city || finalDistrict).trim();

    if (!finalName || !/^01\d{9}$/.test(cleanPhone) || !finalAddress) {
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
    const flashCheck = await validateFlashQuantity(lp.product.id, qty);
    if (!flashCheck.valid) {
      res.status(400).json({ error: flashCheck.reason || 'Flash sale quantity limit reached.' });
      return;
    }

    const variant = variantId
      ? await prisma.productVariant.findUnique({ where: { id: String(variantId) } })
      : null;
    const retail = lp.product.pricing.find((p) => p.customerType === 'retail') || lp.product.pricing[0];
    const flashDeal = await resolveFlashSaleForProduct(lp.product.id, lp.flashSaleId);
    const basePrice = Number(variant?.priceOverride ?? retail?.price ?? 0);
    const unitPrice =
      flashDeal && flashDeal.isLive && flashDeal.flashPrice != null && flashDeal.flashPrice > 0 && !variant?.priceOverride
        ? flashDeal.flashPrice
        : basePrice;

    const unitCost = variant?.costPrice != null
      ? Number(variant.costPrice)
      : lp.product.costPrice != null
        ? Number(lp.product.costPrice)
        : null;

    const customer = authUser
      ? authUser
      : await findOrCreateGuestCustomer({
          name: finalName,
          email: email?.trim() || `${cleanPhone}@guest.bloomingbuy.shop`,
          phone: cleanPhone,
        });

    const subtotal = Math.round(unitPrice * qty * 100) / 100;

    // Optional coupon support on Landing Page
    let appliedCouponId: number | null = null;
    let couponDiscount = 0;
    let freeShippingFromCoupon = false;
    if (couponCode && String(couponCode).trim()) {
      const codeNorm = String(couponCode).trim().toUpperCase();
      const coupon = await prisma.coupon.findUnique({ where: { code: codeNorm } });
      if (!coupon) {
        res.status(400).json({ error: 'Invalid coupon code.' });
        return;
      }
      if (coupon.loggedInOnly && !authUser) {
        res.status(403).json({
          error: 'This coupon is exclusive to signed-in Blooming Buy members. Please sign in to unlock it!',
        });
        return;
      }
      const prevUses = coupon.maxUsesPerUser
        ? await prisma.order.count({
            where: { userId: customer.id, couponId: coupon.id, status: { notIn: ['cancelled'] } },
          })
        : 0;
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
      const check = validateCoupon({ coupon: couponData, subtotal, userPreviousUses: prevUses });
      if (!check.valid) {
        res.status(400).json({ error: check.error || 'Coupon not applicable.' });
        return;
      }
      const applied = applyCoupon(couponData, subtotal);
      appliedCouponId = coupon.id;
      couponDiscount = applied.discountAmount;
      freeShippingFromCoupon = applied.freeShipping;
    }

    const districtLower = finalDistrict.toLowerCase();
    const rawShipping =
      shippingFee != null && Number.isFinite(Number(shippingFee))
        ? Math.max(0, Number(shippingFee))
        : districtLower.includes('dhaka')
          ? 70
          : districtLower.includes('gazipur') || districtLower.includes('narayanganj')
            ? 100
            : 130;
    const calcShipping = freeShippingFromCoupon ? 0 : rawShipping;

    const taxPolicy = await getActiveTaxPolicy().catch(() => null);
    const afterDisc = Math.max(0, subtotal - couponDiscount);
    const vatRate = taxPolicy?.vatRate ?? 0.075;
    const priceInclusive = taxPolicy?.priceInclusive ?? true;
    const gst =
      vatRate > 0
        ? priceInclusive
          ? Math.round((afterDisc - afterDisc / (1 + vatRate)) * 100) / 100
          : Math.round(afterDisc * vatRate * 100) / 100
        : 0;
    const total = Math.round(((priceInclusive ? afterDisc : afterDisc + gst) + calcShipping) * 100) / 100;

    const savedAddrId = resolvedSavedAddr
      ? resolvedSavedAddr.id
      : (
          await prisma.savedAddress.create({
            data: {
              userId: customer.id,
              label: authUser ? 'Landing Page Delivery' : 'Guest',
              line1: finalAddress,
              city: finalThana.slice(0, 100),
              district: finalDistrict.slice(0, 100),
              isDefault: false,
            },
          })
        ).id;

    const cfg = await getGrowthOpsConfig();
    const orderId = generateEntityId();
    const orderNumber = formatOrderNumber(orderId);
    const imgUrl = lp.product.productAssets[0]?.url || null;

    const order = await prisma.$transaction(async (tx) => {
      if (appliedCouponId) {
        await tx.coupon.update({
          where: { id: appliedCouponId },
          data: { usedCount: { increment: 1 } },
        });
      }
      return tx.order.create({
        data: {
          id: orderId,
          orderNumber,
          userId: customer.id,
          status: 'pending',
          customerType: authUser?.userType === 'wholesale' ? 'wholesale' : 'retail',
          subtotal,
          discount: couponDiscount,
          gst,
          shippingFee: calcShipping,
          serviceFee: 0,
          couponId: appliedCouponId,
          total,
          paymentMethod: 'cod',
          paymentStatus: 'unpaid',
          codFee: 0,
          packagingCost: cfg.defaultCosts.packagingCost,
          courierCost: calcShipping,
          source: `landing_page:${slug}`,
          shippingAddressId: savedAddrId,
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
              note: `Order placed via Landing Page (/lp/${slug})${authUser ? ' (Member)' : ' (Guest)'}`,
              actorType: 'customer',
              actorId: customer.id,
            },
          },
        },
      });
    });

    if (taxPolicy) {
      const snap = buildOrderTaxSnapshot({
        totals: { subtotal, discount: couponDiscount, gst, shippingFee: calcShipping, serviceFee: 0, obDiscount: 0, total },
        policy: taxPolicy,
      });
      persistOrderTaxSnapshot(order.id, snap).catch(() => {});
    }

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
          customerName: finalName,
          customerPhone: cleanPhone,
          customerAddress: `${finalAddress}, ${finalThana}, ${finalDistrict}`,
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
      customerName: finalName,
      orderNumber: order.orderNumber,
      total,
    }).catch(() => {});

    const guestAccessToken = signGuestOrderToken(order.id, customer.id);
    const guestOrderUrl = guestOrderPageUrl(order.id, guestAccessToken);

    // Server-side Meta Conversions API (Purchase) for Landing Page COD
    try {
      const { sendMetaCapiPurchase } = await import('../services/meta/metaCapiService');
      const { mergeCapiUserData } = await import('../lib/metaAttribution');
      const userData = await mergeCapiUserData(
        order.id,
        { email: customer.email, phone: cleanPhone, firstName: finalName },
        req,
      );
      void sendMetaCapiPurchase({
        orderId: order.id,
        value: Number(total),
        contents: [{ id: lp.productId, quantity: qty, item_price: Number(unitPrice) }],
        eventSourceUrl: `https://bloomingbuy.shop/en/lp/${slug}`,
        userData,
      });
    } catch { /* non-fatal */ }

    res.status(201).json({
      ok: true,
      isAuthenticatedOrder: Boolean(authUser),
      guestAccessToken,
      guestOrderUrl,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        subtotal,
        discount: couponDiscount,
        shippingFee: calcShipping,
        total,
        status: order.status,
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'landing_order_failed' });
  }
});

// ─── 4. Public Curated Ads Page (with Flash Sale Integration + LP Links) ─────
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

    await ensureFlashSaleSchema().catch(() => {});

    // Resolve linked Flash Sale campaign (if connected in Admin CRM)
    let linkedFlashSale: {
      id: string;
      name: string;
      description: string | null;
      bannerText: string | null;
      bannerColor: string | null;
      bannerUrl: string | null;
      startsAt: string;
      endsAt: string;
      isLive: boolean;
      productIds: string[];
    } | null = null;
    const flashByProductId = new Map<
      string,
      { saleId: string; name: string; flashPrice: number; originalPrice: number | null; endsAt: string; sold: number; maxUnits: number; discountPct: number }
    >();

    const now = new Date();
    if (page.flashSaleId) {
      const saleRows = await prisma
        .$queryRaw<Array<Record<string, any>>>`
          SELECT id, name, description, banner_text, banner_color, banner_url,
                 starts_at, ends_at, is_active, campaign_status
          FROM flash_sales
          WHERE id = ${page.flashSaleId}
          LIMIT 1
        `
        .catch(() => []);
      if (saleRows[0]) {
        const s = saleRows[0];
        const items = await prisma
          .$queryRaw<Array<Record<string, any>>>`
            SELECT product_id, flash_price, original_price, max_units, sold, reserved
            FROM flash_sale_items
            WHERE flash_sale_id = ${page.flashSaleId}
            ORDER BY sort_order ASC, created_at ASC
          `
          .catch(() => []);
        const start = new Date(s.starts_at);
        const end = new Date(s.ends_at);
        const isLive = Boolean(s.is_active) && s.campaign_status !== 'draft' && start <= now && end >= now;
        const pids: string[] = [];
        for (const it of items) {
          const pid = String(it.product_id);
          pids.push(pid);
          const fp = Number(it.flash_price || 0);
          const op = it.original_price != null ? Number(it.original_price) : null;
          if (fp > 0) {
            flashByProductId.set(pid, {
              saleId: String(s.id),
              name: String(s.name || 'Flash Sale'),
              flashPrice: fp,
              originalPrice: op,
              endsAt: end.toISOString(),
              sold: Number(it.sold || 0) + Number(it.reserved || 0),
              maxUnits: Number(it.max_units || 15),
              discountPct: op && op > fp ? Math.round(((op - fp) / op) * 100) : 0,
            });
          }
        }
        linkedFlashSale = {
          id: String(s.id),
          name: String(s.name || 'Flash Sale'),
          description: s.description ? String(s.description) : null,
          bannerText: s.banner_text ? String(s.banner_text) : null,
          bannerColor: s.banner_color ? String(s.banner_color) : null,
          bannerUrl: s.banner_url ? String(s.banner_url) : null,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          isLive,
          productIds: pids,
        };
      }
    }

    const explicitIds = Array.isArray(page.productIds) ? (page.productIds as string[]).filter(Boolean) : [];
    const combinedIds = [...new Set([...(linkedFlashSale?.productIds || []), ...explicitIds])];

    const where: any = { status: 'active' };
    if (combinedIds.length > 0) {
      where.id = { in: combinedIds };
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
        variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, take: 8 },
      },
    });

    const productIds = products.map((p) => p.id);

    // Enrich with ANY other currently running Flash Sales + published Landing Pages for these products
    const [runningFlashRows, linkedLps, pixels, siteSettingsRow] = await Promise.all([
      productIds.length > 0
        ? prisma
            .$queryRaw<Array<Record<string, any>>>`
              SELECT fsi.product_id, fs.id AS sale_id, fs.name, fs.ends_at,
                     fsi.flash_price, fsi.original_price, fsi.max_units, fsi.sold, fsi.reserved
              FROM flash_sale_items fsi
              JOIN flash_sales fs ON fs.id = fsi.flash_sale_id
              WHERE fsi.product_id = ANY(${productIds}::char(8)[])
                AND fs.is_active = TRUE
                AND fs.campaign_status = 'running'
                AND fs.starts_at <= ${now}
                AND fs.ends_at >= ${now}
            `
            .catch(() => [])
        : Promise.resolve([]),
      productIds.length > 0
        ? prisma.landingPage
            .findMany({
              where: { productId: { in: productIds }, status: 'published' },
              select: { productId: true, slug: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
      getPublicPixelsConfig(),
      prisma.site_settings
        .findFirst({ where: { id: 'default' }, select: { show_product_reviews: true } })
        .catch(() => null),
    ]);
    const showProductReviews = Boolean((siteSettingsRow as any)?.show_product_reviews);

    for (const r of runningFlashRows) {
      const pid = String(r.product_id);
      if (flashByProductId.has(pid)) continue;
      const fp = Number(r.flash_price || 0);
      const op = r.original_price != null ? Number(r.original_price) : null;
      if (fp > 0) {
        flashByProductId.set(pid, {
          saleId: String(r.sale_id),
          name: String(r.name || 'Flash Deal'),
          flashPrice: fp,
          originalPrice: op,
          endsAt: new Date(r.ends_at).toISOString(),
          sold: Number(r.sold || 0) + Number(r.reserved || 0),
          maxUnits: Number(r.max_units || 15),
          discountPct: op && op > fp ? Math.round(((op - fp) / op) * 100) : 0,
        });
      }
    }

    const lpByProductId = new Map(linkedLps.map((l) => [l.productId, l.slug]));

    res.json({
      showProductReviews,
      adsPage: {
        id: page.id,
        slug: page.slug,
        titleEn: page.titleEn,
        titleBn: page.titleBn,
        subtitleEn: page.subtitleEn,
        subtitleBn: page.subtitleBn,
        bannerUrl: page.bannerUrl || linkedFlashSale?.bannerUrl || null,
        metaPixelId: page.metaPixelId || pixels.metaPixelId,
        flashSaleId: page.flashSaleId || null,
        ga4MeasurementId: pixels.ga4MeasurementId,
        utmDefaults: page.utmDefaults,
        views: page.views + 1,
      },
      flashSale: linkedFlashSale
        ? {
            id: linkedFlashSale.id,
            name: linkedFlashSale.name,
            description: linkedFlashSale.description,
            bannerText: linkedFlashSale.bannerText,
            bannerColor: linkedFlashSale.bannerColor,
            startsAt: linkedFlashSale.startsAt,
            endsAt: linkedFlashSale.endsAt,
            isLive: linkedFlashSale.isLive,
          }
        : null,
      products: products.map((p) => {
        const retail = p.pricing.find((pr) => pr.customerType === 'retail') || p.pricing[0];
        const basePrice = retail ? Number(retail.price) : 0;
        const baseCompare = retail?.compareAt ? Number(retail.compareAt) : null;
        const fs = flashByProductId.get(p.id) || null;
        const effectivePrice = fs && fs.flashPrice > 0 ? fs.flashPrice : basePrice;
        const effectiveCompare = fs ? Math.max(baseCompare || 0, fs.originalPrice || basePrice) || null : baseCompare;
        return {
          id: p.id,
          titleEn: p.titleEn,
          titleBn: p.titleBn,
          brand: p.brand,
          stock: p.stock,
          ratingAvg: p.ratingAvg ? Number(p.ratingAvg) : 4.8,
          reviewCount: p.reviewCount,
          price: effectivePrice,
          compareAt: effectiveCompare,
          image: p.productAssets[0]?.url || null,
          hoverImage: p.productAssets[1]?.url || null,
          landingPageSlug: lpByProductId.get(p.id) || null,
          flashSale: fs,
          defaultVariantId: p.variants[0]?.id || null,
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
