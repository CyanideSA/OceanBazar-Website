import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { requireAuth } from '../middleware/auth';
import { toNumber } from '../clients/commerce-client';
import { generateEntityId, formatOrderNumber } from '../utils/hexId';
import { earnPoints, redeemPoints, getBalance } from '../services/obPointsService';
import { getTier } from '../utils/obPoints';
import { getActiveObPointsRules } from '../services/obPointsRulesStore';
import type { CouponData, CouponType } from '../utils/couponRules';
import { routeParam } from '../utils/params';
import { emitAdminEvent } from '../lib/adminEvents';
import { publishDomainEvent } from '../events/publisher';
import { COD_FEE } from '../utils/codRules';
import { COD_LIMIT, FREE_SHIPPING_THRESHOLD, type OrderTotals } from '../utils/pricing';
import { attachVariantLabels } from '../utils/variantLabel';
import { appLog } from '../lib/appLog';
import { v4 as uuidv4 } from 'uuid';
import { notifyCustomer } from '../services/customerNotify';
import { estimateCartWeightKg, quotePathaoDelivery, resolvePathaoGeoByText } from '../services/deliveryQuoteService';
import { validateCheckout } from '../utils/checkoutValidation';
import { toPricingRow, applyVariantOverride } from '../utils/lineItemPricing';
import {
  findOrCreateGuestCustomer,
  isDeliverableEmail,
  normalizeEmail,
  normalizePhone,
  sendGuestBenefitsEmail,
} from '../services/guestCustomerService';
import {
  signGuestOrderToken,
  verifyGuestOrderToken,
  guestOrderPageUrl,
} from '../services/guestOrderAccess';
import * as ssl from '../services/sslcommerzService';
import { checkOrderSpamGuard, checkPhoneFraud, normalizeBdPhone11 } from '../services/fraudCheckService';
import { notifyTelegramOrderEvent } from '../services/telegramService';
import { notifyCustomerOrderSms } from '../services/bdSmsService';
import { getGrowthOpsConfig } from '../services/growthOpsConfigService';

/** Orders may be cancelled for free within this window; after that (if paid) a return request is required. */
const FREE_CANCEL_WINDOW_HOURS = 12;
const PAID_STATUSES = ['paid', 'under_verification', 'pending_verification'];

function isPoliciesAgreed(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === 'on' || normalized === '1' || normalized === 'yes';
  }
  return false;
}

const router = Router();

function readGuestToken(req: Request): string {
  const q = typeof req.query.token === 'string' ? req.query.token : '';
  const header = String(req.headers['x-guest-order-token'] || '');
  const bodyToken =
    req.body && typeof req.body === 'object' && typeof (req.body as { token?: unknown }).token === 'string'
      ? String((req.body as { token: string }).token)
      : '';
  return (q || header || bodyToken).trim();
}

async function resolveGuestOrderAccess(req: Request, res: Response) {
  const id = routeParam(req.params.id);
  const parsed = verifyGuestOrderToken(readGuestToken(req));
  if (!parsed || parsed.orderId !== id) {
    res.status(401).json({ error: 'Invalid or expired guest order link', code: 'GUEST_TOKEN_INVALID' });
    return null;
  }
  return parsed;
}

function mapCourierStatusToShipmentStatus(raw: string | null | undefined): string {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'out_for_delivery' || s === 'out-for-delivery') return 'out_for_delivery';
  if (s === 'in_transit' || s === 'shipped' || s === 'transit') return 'in_transit';
  if (s === 'picked_up' || s === 'picked') return 'picked_up';
  if (s === 'returned' || s === 'cancelled' || s === 'canceled') return 'returned';
  return 'pending';
}

async function mergeOrderShipments(orderId: string, baseShipments: any[]) {
  const courierRows = await prisma.courier_shipments
    .findMany({
      where: { order_id: orderId },
      orderBy: { created_at: 'desc' },
    })
    .catch(() => []);

  const seen = new Set<string>();
  const merged: any[] = [];

  for (const cs of courierRows) {
    const code = String(cs.tracking_code || cs.consignment_id || '').trim();
    if (code) seen.add(code.toLowerCase());
    merged.push({
      id: `cs-${cs.id}`,
      orderId,
      carrier: cs.courier_provider || 'Courier',
      trackingNumber: code,
      consignmentId: cs.consignment_id || null,
      status: mapCourierStatusToShipmentStatus(cs.internal_status || cs.courier_status),
      courierStatus: cs.courier_status || null,
      estimatedDelivery: cs.pickup_slot_end ? cs.pickup_slot_end.toISOString() : null,
      events: cs.webhook_events ?? null,
      createdAt: cs.created_at instanceof Date ? cs.created_at.toISOString() : cs.created_at,
      updatedAt: cs.updated_at instanceof Date ? cs.updated_at.toISOString() : cs.updated_at,
    });
  }

  for (const s of baseShipments || []) {
    const code = String(s.trackingNumber || '').trim();
    if (code && seen.has(code.toLowerCase())) continue;
    merged.push({
      ...s,
      trackingNumber: code,
    });
  }

  return { mergedShipments: merged, courierShipments: courierRows };
}

async function enrichCustomerOrder(orderId: string, userId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: {
      items: true,
      timeline: { orderBy: { createdAt: 'asc' } },
      shipments: true,
      shippingAddress: true,
      coupon: { select: { code: true, type: true, value: true } },
      user: { select: { id: true, name: true, email: true, phone: true, userType: true } },
    },
  });
  if (!order) return null;

  const missingImageProductIds = [...new Set(order.items.filter((i) => !i.productImage).map((i) => i.productId))];
  const imageByProductId = new Map<string, string>();
  if (missingImageProductIds.length) {
    const assets = await prisma.productAsset.findMany({
      where: { productId: { in: missingImageProductIds }, assetType: 'image' },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    });
    for (const asset of assets) {
      if (!imageByProductId.has(asset.productId)) imageByProductId.set(asset.productId, asset.url);
    }
  }

  const itemsWithImages = order.items.map((it) => ({
    ...it,
    productImage: it.productImage || imageByProductId.get(it.productId) || null,
    unitPrice: Number(it.unitPrice),
    lineTotal: Number(it.lineTotal),
    discountPct: Number(it.discountPct),
  }));
  const itemsWithVariants = await attachVariantLabels(prisma, itemsWithImages);

  const { mergedShipments, courierShipments } = await mergeOrderShipments(order.id, order.shipments);

  let paymentProcessingFee = 0;
  try {
    const feeRows = await prisma.$queryRaw<Array<{ fee: number | null }>>`
      SELECT COALESCE(payment_processing_fee_amount, 0)::float AS fee
      FROM orders WHERE id = ${order.id}
    `;
    paymentProcessingFee = Number(feeRows?.[0]?.fee || 0);
  } catch { /* column may be missing before migrate */ }

  const safeEmail = isDeliverableEmail(order.user?.email) ? order.user?.email ?? null : null;
  const trimmedTracking = order.trackingNumber ? order.trackingNumber.trim() : null;
  const bestTracking =
    (courierShipments[0]?.tracking_code || '').trim() ||
    trimmedTracking ||
    (mergedShipments[0]?.trackingNumber || '').trim() ||
    null;

  return {
    ...order,
    status: String(order.status || '').toLowerCase(),
    paymentStatus: String(order.paymentStatus || '').toLowerCase(),
    fulfillmentStatus: String(order.fulfillmentStatus || 'unreleased').toLowerCase(),
    onHold: Boolean(order.onHold),
    isBackorder: Boolean(order.isBackorder),
    subtotal: Number(order.subtotal),
    discount: Number(order.discount),
    gst: Number(order.gst),
    shippingFee: Number(order.shippingFee),
    serviceFee: Number(order.serviceFee),
    obDiscount: Number(order.obDiscount),
    codFee: Number(order.codFee),
    total: Number(order.total),
    taxIncluded: true,
    couponCode: order.coupon?.code ?? null,
    trackingNumber: bestTracking,
    paymentProcessingFee,
    payment_processing_fee_amount: paymentProcessingFee,
    guestCheckout: order.user?.userType === 'guest',
    items: itemsWithVariants,
    shipments: mergedShipments,
    courierShipments,
    customer: order.user
      ? {
          name: order.user.name,
          email: safeEmail,
          phone: order.user.phone || null,
        }
      : null,
  };
}

async function serializeGuestOrder(orderId: string, userId: string) {
  return enrichCustomerOrder(orderId, userId);
}

// POST /api/orders/place-guest — public guest checkout (no JWT)
router.post('/place-guest', async (req: Request, res: Response) => {
  try {
  const {
    name,
    email,
    phone,
    paymentMethod,
    couponCode,
    couponId,
    policiesAgreed,
    notes,
    shippingAddress,
    items: rawItems,
  } = req.body as {
    name?: string;
    email?: string;
    phone?: string;
    paymentMethod?: string;
    couponCode?: string;
    couponId?: number;
    policiesAgreed?: unknown;
    notes?: string;
    shippingAddress?: {
      line1?: string;
      line2?: string;
      city?: string;
      district?: string;
      postalCode?: string;
      pathaoCityId?: number;
      pathaoZoneId?: number;
      pathaoAreaId?: number;
      pathaoCityName?: string;
      pathaoZoneName?: string;
      pathaoAreaName?: string;
    };
    items?: Array<{ productId: string; quantity: number; variantId?: string }>;
  };

  const method = String(paymentMethod || '').toLowerCase();
  const onlineMethods = ['bkash', 'nagad', 'rocket', 'upay', 'sslcommerz'];
  const submittedEmail = String(email || '').trim().toLowerCase();
  void policiesAgreed;

  if (!name?.trim() || !phone?.trim()) {
    res.status(400).json({ error: 'Name and phone number are required' });
    return;
  }
  if (submittedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address or leave it blank' });
    return;
  }
  if (!method || !['cod', 'sslcommerz', ...onlineMethods].includes(method)) {
    res.status(400).json({ error: 'Invalid payment method' });
    return;
  }
  if (!shippingAddress?.line1?.trim() || !shippingAddress?.city?.trim() || !shippingAddress?.district?.trim()) {
    res.status(400).json({ error: 'Shipping address (Full Address, District, City) is required' });
    return;
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    res.status(400).json({ error: 'Cart is empty' });
    return;
  }

  // Fake Order Protection: check blocked phones + hourly phone/IP rate caps
  const reqIp = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  const spamGuard = await checkOrderSpamGuard({ phone: phone.trim(), ip: reqIp, incrementOnPass: true });
  if (!spamGuard.allowed) {
    res.status(429).json({ error: spamGuard.reason, code: spamGuard.code });
    return;
  }

  let guestUser;
  try {
    guestUser = await findOrCreateGuestCustomer({
      name: name.trim(),
      email: submittedEmail || null,
      phone: phone.trim(),
    });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || 'Could not create guest customer' });
    return;
  }

  // Guests always price as retail (even if contact matched an existing wholesale account,
  // guest checkout path still uses retail pricing per product rules).
  const pricingType: 'retail' = 'retail';

  const productIds = [...new Set(rawItems.map((i) => String(i.productId)))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: { pricing: true },
  });
  const productById = new Map(products.map((p) => [p.id, p]));

  const variantIds = rawItems.map((i) => i.variantId).filter(Boolean) as string[];
  const variants = variantIds.length
    ? await prisma.productVariant.findMany({ where: { id: { in: variantIds } } })
    : [];
  const variantById = new Map(variants.map((v) => [v.id, v]));

  const checkoutItems = [];
  for (const line of rawItems) {
    const product = productById.get(String(line.productId));
    if (!product) {
      res.status(400).json({ error: `Product not found: ${line.productId}` });
      return;
    }
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 0));
    const variant = line.variantId ? variantById.get(line.variantId) : null;
    const retailRow = product.pricing.find((p) => p.customerType === 'retail');
    const wholesaleRow = product.pricing.find((p) => p.customerType === 'wholesale');
    const ov = variant?.priceOverride;
    const retail = applyVariantOverride(toPricingRow(retailRow ?? undefined), ov);
    const wholesale = applyVariantOverride(toPricingRow(wholesaleRow ?? undefined), ov);
    if (!retail) {
      res.status(400).json({ error: `No retail pricing for ${product.titleEn}` });
      return;
    }
    checkoutItems.push({
      productId: product.id,
      variantId: line.variantId || undefined,
      productTitle: product.titleEn,
      quantity: qty,
      stock: product.stock,
      moq: product.moq,
      pricing: { retail, wholesale },
    });
  }

  const taxPolicy = await (async () => {
    try {
      const { getActiveTaxPolicy } = await import('../services/taxVatSystem');
      return await getActiveTaxPolicy();
    } catch {
      return null;
    }
  })();

  let guestCoupon: CouponData | null = null;
  let guestCouponId: number | null = null;
  if (couponCode || couponId) {
    const found = couponCode
      ? await prisma.coupon.findUnique({ where: { code: String(couponCode).trim().toUpperCase() } })
      : couponId
        ? await prisma.coupon.findUnique({ where: { id: Number(couponId) } })
        : null;
    if (!found) {
      res.status(400).json({ error: 'Invalid coupon code.' });
      return;
    }
    if (found.loggedInOnly) {
      res.status(403).json({
        error: 'This coupon is exclusive to signed-in Blooming Buy members. Please sign in to unlock it!',
      });
      return;
    }
    guestCouponId = found.id;
    if (found.maxUsesPerUser && found.maxUsesPerUser > 0) {
      const guestUses = await prisma.order.count({
        where: {
          userId: guestUser.id,
          couponId: found.id,
          status: { notIn: ['cancelled'] },
        },
      });
      if (guestUses >= found.maxUsesPerUser) {
        res.status(400).json({ error: 'You have already reached the usage limit for this coupon.' });
        return;
      }
    }
    guestCoupon = {
      id: found.id,
      code: found.code,
      type: found.type as CouponType,
      value: Number(found.value),
      minOrder: Number(found.minOrder),
      maxUses: found.maxUses,
      maxUsesPerUser: found.maxUsesPerUser,
      usedCount: found.usedCount,
      startsAt: found.startsAt,
      expiresAt: found.expiresAt,
      active: found.active,
    };
  }

  const validation = validateCheckout({
    userType: pricingType,
    items: checkoutItems,
    paymentMethod: method,
    coupon: guestCoupon,
    obPointsToRedeem: 0,
    obBalance: 0,
    obTier: 'Bronze',
    lifetimeSpend: 0,
    codContext: {
      orderTotal: 0,
      pendingCodCount: 0,
      codAbuse: false,
      district: shippingAddress.district,
    },
    taxPolicy: taxPolicy
      ? { vatRate: taxPolicy.vatRate, priceInclusive: taxPolicy.priceInclusive }
      : null,
  });

  if (!validation.valid) {
    res.status(400).json({ error: validation.errors[0] || 'Checkout validation failed', errors: validation.errors });
    return;
  }

  let pathaoCityId = Number(shippingAddress.pathaoCityId) || 0;
  let pathaoZoneId = Number(shippingAddress.pathaoZoneId) || 0;
  if ((!pathaoCityId || !pathaoZoneId) && (shippingAddress.city || shippingAddress.district)) {
    const resolved = await resolvePathaoGeoByText(
      shippingAddress.city,
      shippingAddress.district,
      shippingAddress.pathaoAreaName,
    ).catch(() => null);
    if (resolved) {
      pathaoCityId = resolved.pathaoCityId;
      pathaoZoneId = resolved.pathaoZoneId;
    }
  }
  const waiveShipping =
    Boolean(validation.freeShipping) ||
    validation.totals.shippingFee === 0 ||
    validation.totals.subtotal >= FREE_SHIPPING_THRESHOLD;
  let shippingFee = waiveShipping ? 0 : validation.totals.shippingFee;
  if (!waiveShipping && pathaoCityId && pathaoZoneId) {
    try {
      const quote = await quotePathaoDelivery({
        pathaoCityId,
        pathaoZoneId,
        itemWeightKg: estimateCartWeightKg(validation.lines.reduce((n, l) => n + (l.quantity || 1), 0)),
      });
      shippingFee = quote.price;
    } catch (quoteErr) {
      appLog('warn', 'pathao_quote_on_place_guest_failed', {
        detail: quoteErr instanceof Error ? quoteErr.message : String(quoteErr),
      });
    }
  }

  const codFeeAmount = method === 'cod' ? COD_FEE : 0;
  const baseWithoutShipping = validation.totals.total - validation.totals.shippingFee;
  const finalTotal = Math.max(0, baseWithoutShipping + shippingFee + codFeeAmount);


  if (method === 'cod' && finalTotal > COD_LIMIT) {
    res.status(400).json({
      error: `COD is available for orders up to ৳${COD_LIMIT}. Your total is ৳${finalTotal}.`,
    });
    return;
  }

  const savedAddress = await prisma.savedAddress.create({
    data: {
      userId: guestUser.id,
      label: 'Guest',
      line1: shippingAddress.line1.trim(),
      line2: shippingAddress.line2?.trim() || null,
      city: shippingAddress.city.trim(),
      district: shippingAddress.district.trim(),
      postalCode: shippingAddress.postalCode?.trim() || null,
      isDefault: false,
      pathaoCityId: pathaoCityId || null,
      pathaoZoneId: pathaoZoneId || null,
      pathaoAreaId: Number(shippingAddress.pathaoAreaId) || null,
      pathaoCityName: shippingAddress.pathaoCityName || shippingAddress.city,
      pathaoZoneName: shippingAddress.pathaoZoneName || shippingAddress.district,
      pathaoAreaName: shippingAddress.pathaoAreaName || null,
    },
  });

  const lineProductIds = [...new Set(validation.lines.map((l) => l.productId))];
  const productAssets = lineProductIds.length
    ? await prisma.productAsset.findMany({
        where: { productId: { in: lineProductIds }, assetType: 'image' },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
      })
    : [];
  const imageByProductId = new Map<string, string>();
  for (const asset of productAssets) {
    if (!imageByProductId.has(asset.productId)) imageByProductId.set(asset.productId, asset.url);
  }

  const orderItems = validation.lines.map((line) => {
    const prod = productById.get(line.productId);
    const vr = line.variantId ? variantById.get(line.variantId) : null;
    const uCost = vr?.costPrice != null ? Number(vr.costPrice) : prod?.costPrice != null ? Number(prod.costPrice) : null;
    return {
      productId: line.productId,
      variantId: line.variantId ?? undefined,
      productTitle: line.productTitle,
      unitPrice: line.unitPrice,
      unitCost: uCost,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
      discountPct: line.discountPct,
    };
  });

  const growthCfg = await getGrowthOpsConfig().catch(() => null);
  const orderSource = String(req.headers['x-client-platform'] || '').toLowerCase() === 'mobile' ? 'mobile_app' : 'storefront';

  const orderId = generateEntityId();
  const needsOnlinePayment = onlineMethods.includes(method);

  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      if (guestCouponId) {
        await tx.coupon.update({
          where: { id: guestCouponId },
          data: { usedCount: { increment: 1 } },
        });
      }
      const createdOrder = await tx.order.create({
        data: {
          id: orderId,
          orderNumber: formatOrderNumber(orderId),
          userId: guestUser.id,
          customerType: 'retail',
          subtotal: validation.totals.subtotal,
          discount: validation.totals.discount,
          gst: validation.totals.gst,
          shippingFee,
          serviceFee: validation.totals.serviceFee,
          obPointsUsed: 0,
          obDiscount: 0,
          couponId: guestCouponId,
          total: finalTotal,
          paymentMethod: method as
            | 'cod' | 'bkash' | 'nagad' | 'rocket' | 'upay' | 'sslcommerz' | 'installment',
          shippingAddressId: savedAddress.id,
          notes,
          codFee: codFeeAmount,
          packagingCost: growthCfg?.defaultCosts.packagingCost ?? 0,
          courierCost: shippingFee,
          source: orderSource,
          deliveryPaymentStatus: 'none',
          deliveryFeePaid: 0,
          items: { create: orderItems },
          timeline: {
            create: {
              status: 'pending',
              note: method === 'cod'
                ? 'Guest order placed — pay when the order arrives'
                : 'Guest order placed',
              actorType: 'customer',
              actorId: guestUser.id,
            },
          },
        },
        include: { items: true, timeline: true },
      });

      for (const item of createdOrder.items) {
        const url = imageByProductId.get(item.productId);
        if (!url) continue;
        await tx.$executeRaw`
          UPDATE order_items SET product_image = ${url} WHERE id = ${item.id}
        `;
      }
      return createdOrder;
    });
  } catch (persistErr) {
    appLog('error', 'guest_order_persist_failed', {
      paymentMethod: method,
      detail: persistErr instanceof Error ? persistErr.message : String(persistErr),
    });
    throw persistErr;
  }

  try {
    const { extractMetaAttributionFromRequest, storeMetaAttributionForOrder } = await import('../lib/metaAttribution');
    await storeMetaAttributionForOrder(order.id, extractMetaAttributionFromRequest(req));
  } catch { /* non-fatal */ }

  try {
    const {
      getActiveTaxPolicy,
      calculateGatewayFee,
      getActiveGatewayFeePolicy,
      buildOrderTaxSnapshot,
      persistOrderTaxSnapshot,
    } = await import('../services/taxVatSystem');
    const policy = taxPolicy || (await getActiveTaxPolicy());
    const feePolicy = await getActiveGatewayFeePolicy();
    const gatewayPreview = calculateGatewayFee(finalTotal, feePolicy);
    const snapshot = buildOrderTaxSnapshot({
      totals: {
        ...validation.totals,
        shippingFee,
        total: finalTotal,
      },
      policy,
      gateway: gatewayPreview,
    });
    await persistOrderTaxSnapshot(order.id, snapshot);
  } catch { /* non-fatal tax snapshot */ }

  try {
    const { deductInventoryForPlacedOrder } = await import('../services/inventoryStockSync');
    await deductInventoryForPlacedOrder(
      order.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId ?? undefined,
        quantity: i.quantity,
      })),
      order.id,
    );
  } catch (invErr) {
    appLog('error', 'guest_inventory_fulfill_failed', {
      orderId: order.id,
      detail: invErr instanceof Error ? invErr.message : String(invErr),
    });
  }

  const guestAccessToken = signGuestOrderToken(order.id, guestUser.id);
  const guestOrderUrl = guestOrderPageUrl(order.id, guestAccessToken);

  // Server-side Meta Conversions API (Purchase) for Guest Checkout COD
  try {
    const { sendMetaCapiPurchase } = await import('../services/meta/metaCapiService');
    const { mergeCapiUserData } = await import('../lib/metaAttribution');
    const userData = await mergeCapiUserData(
      order.id,
      { email: guestUser.email, phone: guestUser.phone || phone, firstName: guestUser.name },
      req,
    );
    void sendMetaCapiPurchase({
      orderId: order.id,
      value: Number(order.total),
      contents: order.items.map((i) => ({
        id: i.productId,
        quantity: i.quantity,
        item_price: Number(i.unitPrice),
      })),
      userData,
    });
  } catch { /* non-fatal */ }

  // Auto-clear matching incomplete orders + fire Free Telegram Admin Alert & BD SMS
  const guestNormPhone = normalizeBdPhone11(guestUser.phone || phone);
  if (guestNormPhone) {
    prisma.incompleteOrder
      .updateMany({
        where: { phone: guestNormPhone, status: { in: ['new', 'contacted'] } },
        data: { status: 'cleared', convertedOrderId: order.id },
      })
      .catch(() => {});
  }
  checkPhoneFraud(guestNormPhone || phone)
    .then((fraud) =>
      notifyTelegramOrderEvent('new_order', {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: guestUser.name,
        customerPhone: guestUser.phone || phone,
        customerAddress: [savedAddress.line1, savedAddress.city, savedAddress.district].filter(Boolean).join(', '),
        total: Number(order.total),
        paymentMethod: method.toUpperCase(),
        source: orderSource === 'mobile_app' ? 'Mobile App (Guest)' : 'Storefront Web (Guest)',
        items: order.items.map((i) => ({ title: i.productTitle, quantity: i.quantity, unitPrice: Number(i.unitPrice) })),
        fraudVerdict: fraud.combined.verdict,
        fraudSuccessRate: fraud.combined.successRate,
      }),
    )
    .catch(() => {});
  notifyCustomerOrderSms('received', {
    phone: guestUser.phone || phone,
    customerName: guestUser.name,
    orderNumber: order.orderNumber,
    total: Number(order.total),
  }).catch(() => {});

  // No Bloom Points earn/redeem for guests. Send full order summary email immediately for COD.
  if (method === 'cod') {
    try {
      const { sendOrderConfirmation } = await import('../services/emailService');
      const { sendOrderConfirmationSms } = await import('../services/smsService');
      const addrSummary = [
        savedAddress.line1,
        savedAddress.line2,
        savedAddress.city,
        savedAddress.district,
        savedAddress.postalCode,
      ]
        .filter(Boolean)
        .join(', ');
      if (submittedEmail && isDeliverableEmail(submittedEmail)) {
        sendOrderConfirmation(submittedEmail, {
          orderNumber: order.orderNumber,
          customerName: guestUser.name,
          subtotal: Number(order.subtotal),
          discount: Number(order.discount),
          gst: Number(order.gst),
          shippingFee: Number(order.shippingFee),
          total: Number(order.total),
          vatInclusive: taxPolicy?.priceInclusive ?? true,
          vatRatePercent: taxPolicy?.vatRatePercent,
          paymentMethod: method,
          shippingAddress: addrSummary,
          trackUrl: guestOrderUrl,
          isGuest: true,
          items: order.items.map((i) => ({
            productTitle: i.productTitle,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice),
            lineTotal: Number(i.lineTotal),
          })),
        }).catch(() => {});
      }
      if (guestUser.phone) {
        sendOrderConfirmationSms(guestUser.phone, order.orderNumber).catch(() => {});
      }
    } catch { /* non-fatal */ }
  }

  if (guestUser.userType === 'guest' && submittedEmail && isDeliverableEmail(submittedEmail)) {
    void sendGuestBenefitsEmail({ email: submittedEmail, name: guestUser.name }).catch(() => {});
  }

  try {
    emitAdminEvent('admin:order:new', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: Number(order.total),
      userId: guestUser.id,
      guest: true,
    });
  } catch { /* non-fatal */ }
  try {
    const { alertNewOrder } = await import('../services/teamsService');
    alertNewOrder(order.orderNumber, Number(order.total), guestUser.name).catch(() => {});
  } catch { /* non-fatal */ }

  void publishDomainEvent('OrderPlaced', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    total: Number(order.total),
    paymentMethod: method,
    guest: true,
  }, { aggregateId: order.id, userId: guestUser.id });

  let redirectUrl: string | undefined;
  let sessionkey: string | undefined;
  let transactionId: string | undefined;

  if (method === 'sslcommerz' && needsOnlinePayment) {
    try {
      const tx = await prisma.paymentTransaction.create({
        data: {
          id: generateEntityId(),
          orderId: order.id,
          userId: guestUser.id,
          method: 'sslcommerz',
          amount: finalTotal,
          metadata: { purpose: 'order_total', tran_id: '', guest: true },
        },
      });
      transactionId = tx.id;
      if (ssl.isSslConfigured()) {
        await prisma.paymentTransaction.update({
          where: { id: tx.id },
          data: { metadata: { purpose: 'order_total', tran_id: tx.id, guest: true } },
        });
        const sslResult = await ssl.initiatePayment({
          transactionId: tx.id,
          orderNumber: order.orderNumber,
          amount: finalTotal,
          customerName: guestUser.name,
          customerEmail: guestUser.email || normalizeEmail(email) || '',
          customerPhone: guestUser.phone || normalizePhone(phone) || '',
        });
        redirectUrl = sslResult.gatewayPageURL;
        sessionkey = sslResult.sessionkey;
      }
    } catch (sslErr) {
      appLog('warn', 'guest_ssl_initiate_failed', {
        orderId: order.id,
        detail: sslErr instanceof Error ? sslErr.message : String(sslErr),
      });
    }
  }

  res.status(201).json({
    order,
    requiresPayment: needsOnlinePayment,
    paymentPurpose: 'order_total',
    deliveryFee: shippingFee,
    pointsEarned: 0,
    tierUpgrade: null,
    codAllowed: validation.codAllowed && finalTotal <= COD_LIMIT,
    redirectUrl,
    sessionkey,
    transactionId,
    guestEmail: guestUser.email,
    guestAccessToken,
    guestOrderUrl,
  });
  } catch (err: any) {
    console.error('[orders/place-guest]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Could not place guest order. Please try again.' });
    }
  }
});

// GET /api/orders/guest/:id — token-gated guest order detail
router.get('/guest/:id', async (req: Request, res: Response) => {
  const access = await resolveGuestOrderAccess(req, res);
  if (!access) return;
  const order = await serializeGuestOrder(access.orderId, access.userId);
  if (!order) {
    res.status(404).json({ error: 'Order not found', code: 'ORDER_NOT_FOUND' });
    return;
  }
  res.json({ order });
});

// GET /api/orders/guest/:id/tracking — token-gated guest order tracking
router.get('/guest/:id/tracking', async (req: Request, res: Response) => {
  const access = await resolveGuestOrderAccess(req, res);
  if (!access) return;
  const order = await prisma.order.findFirst({
    where: { id: access.orderId, userId: access.userId },
    include: { timeline: { orderBy: { createdAt: 'asc' } }, shipments: true },
  });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  try {
    const { refreshLiveTrackingForOrder } = await import('../services/courierService');
    await refreshLiveTrackingForOrder(order.id);
  } catch { /* non-fatal */ }
  const refreshed = await prisma.order.findFirst({
    where: { id: order.id, userId: access.userId },
    include: { timeline: { orderBy: { createdAt: 'asc' } }, shipments: true },
  });
  const { mergedShipments } = await mergeOrderShipments(order.id, refreshed!.shipments);
  res.json({
    orderId: refreshed!.id,
    orderNumber: refreshed!.orderNumber,
    status: String(refreshed!.status || '').toLowerCase(),
    fulfillmentStatus: String(refreshed!.fulfillmentStatus || 'unreleased').toLowerCase(),
    onHold: Boolean(refreshed!.onHold),
    trackingNumber: (mergedShipments[0]?.trackingNumber || refreshed!.trackingNumber || '').trim() || null,
    timeline: refreshed!.timeline,
    shipments: mergedShipments,
  });
});

// GET /api/orders/guest/:id/survey — token-gated guest survey state
router.get('/guest/:id/survey', async (req: Request, res: Response) => {
  const access = await resolveGuestOrderAccess(req, res);
  if (!access) return;
  try {
    const { getOrderSurveyState } = await import('../services/orderSurveyService');
    const state = await getOrderSurveyState(access.orderId, access.userId);
    if (!state) { res.status(404).json({ error: 'Order not found' }); return; }
    res.json(state);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to load survey' });
  }
});

// POST /api/orders/guest/:id/survey — token-gated guest survey submission
router.post('/guest/:id/survey', async (req: Request, res: Response) => {
  const access = await resolveGuestOrderAccess(req, res);
  if (!access) return;
  try {
    const { submitOrderSurvey } = await import('../services/orderSurveyService');
    const state = await submitOrderSurvey(access.orderId, access.userId, req.body);
    res.status(201).json(state);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to submit survey' });
  }
});

function lookupDigits(value: string) {
  return value.replace(/\D/g, '');
}

// POST /api/orders/track-public — no auth required. Phone or email.
router.post('/track-public', async (req: Request, res: Response) => {
  const body = req.body as { orderNumber?: string; phone?: string; email?: string };
  const orderNumber = String(body.orderNumber || '').trim();
  const phone = String(body.phone || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  if (!orderNumber || (!phone && !email)) {
    res.status(400).json({ error: 'Order number and phone or email are required' });
    return;
  }
  const phoneDigits = lookupDigits(phone);
  const candidates = await prisma.order.findMany({
    where: { orderNumber: { equals: orderNumber, mode: 'insensitive' } },
    include: { user: { select: { phone: true, email: true } } },
    take: 8,
  });
  const matched = candidates.find((row) => {
    const userPhone = lookupDigits(row.user?.phone || '');
    const userEmail = String(row.user?.email || '').trim().toLowerCase();
    const phoneOk = phoneDigits.length >= 6 && userPhone.endsWith(phoneDigits.slice(-10));
    const emailOk = email.length > 3 && userEmail === email;
    const contactOk = phone.includes('@') && userEmail === phone.toLowerCase();
    return phoneOk || emailOk || contactOk;
  });
  if (!matched) {
    res.status(404).json({ error: 'Order not found. Check the order number and the phone or email used at checkout.' });
    return;
  }
  const order = await prisma.order.findFirst({
    where: { id: matched.id },
    include: {
      timeline: { orderBy: { createdAt: 'asc' } },
      shipments: { select: { carrier: true, trackingNumber: true, estimatedDelivery: true, status: true } },
      items: { select: { productTitle: true, quantity: true, unitPrice: true } },
    },
  });
  if (!order) {
    res.status(404).json({ error: 'Order not found. Check the order number and the phone or email used at checkout.' });
    return;
  }

  try {
    const { refreshLiveTrackingForOrder } = await import('../services/courierService');
    await Promise.race([
      refreshLiveTrackingForOrder(order.id),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch (err: any) {
    console.warn('[orders/track-public] live refresh skipped:', err?.message);
  }

  const refreshed = await prisma.order.findFirst({
    where: { id: order.id },
    include: {
      timeline: { orderBy: { createdAt: 'asc' } },
      shipments: { select: { carrier: true, trackingNumber: true, estimatedDelivery: true, status: true } },
      items: { select: { productTitle: true, quantity: true, unitPrice: true } },
    },
  });

  const guestAccessToken = signGuestOrderToken(refreshed!.id, refreshed!.userId);
  const guestOrderUrl = guestOrderPageUrl(refreshed!.id, guestAccessToken);

  res.json({
    orderId: refreshed!.id,
    guestAccessToken,
    guestOrderUrl,
    orderNumber: refreshed!.orderNumber,
    status: refreshed!.status,
    createdAt: refreshed!.createdAt,
    total: Number(refreshed!.total),
    items: refreshed!.items,
    timeline: refreshed!.timeline,
    shipments: refreshed!.shipments,
  });
});

// POST /api/orders/place
router.post('/place', requireAuth, async (req: Request, res: Response) => {
  try {
  const {
    shippingAddressId,
    paymentMethod,
    couponCode,
    couponId,
    obPointsToRedeem = 0,
    notes,
    email: checkoutEmailInput,
    policiesAgreed,
    abandonedCheckout = false,
  } = req.body as {
    shippingAddressId: number;
    paymentMethod: string;
    couponCode?: string;
    couponId?: number;
    obPointsToRedeem?: number;
    notes?: string;
    email?: string;
    policiesAgreed?: unknown;
    abandonedCheckout?: unknown;
  };

  const onlineMethods = ['bkash', 'nagad', 'rocket', 'upay', 'sslcommerz'];
  const isAbandonedCheckout = abandonedCheckout === true || abandonedCheckout === 'true' || abandonedCheckout === 1;
  void policiesAgreed;

  if (shippingAddressId == null || !Number.isFinite(Number(shippingAddressId))) {
    res.status(400).json({ error: 'Shipping address is required' });
    return;
  }

  // ── Load cart ────────────────────────────────────────────────────────────
  const cart = await prisma.cart.findUnique({
    where: { userId: req.user!.userId },
    include: {
      items: {
        include: {
          product: { include: { pricing: true } },
          variant: true,
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    res.status(400).json({ error: 'Cart is empty' });
    return;
  }

  // ── Load address (needed for COD district check) ─────────────────────────
  const address = await prisma.savedAddress.findFirst({
    where: { id: Number(shippingAddressId), userId: req.user!.userId },
  });
  if (!address) {
    res.status(400).json({ error: 'Shipping address not found' });
    return;
  }

  const pathaoCityId = Number((address as any).pathaoCityId) || 0;
  const pathaoZoneId = Number((address as any).pathaoZoneId) || 0;

  let resolvedCouponId: number | null = null;
  let resolvedCoupon: CouponData | null = null;
  if (couponCode || couponId) {
    const coupon = couponCode
      ? await prisma.coupon.findUnique({ where: { code: couponCode.trim().toUpperCase() } })
      : couponId
        ? await prisma.coupon.findUnique({ where: { id: Number(couponId) } })
        : null;
    if (!coupon) {
      res.status(400).json({ error: 'Invalid coupon code.' });
      return;
    }
    resolvedCouponId = coupon.id;
    resolvedCoupon = {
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
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.userId } });

  // Fake Order Protection: check blocked phones + hourly phone/IP caps
  const reqIpLogged = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  const spamGuardLogged = await checkOrderSpamGuard({ phone: user.phone, ip: reqIpLogged, incrementOnPass: true });
  if (!spamGuardLogged.allowed) {
    res.status(429).json({ error: spamGuardLogged.reason, code: spamGuardLogged.code });
    return;
  }

  // Enforce per-user coupon limit if configured
  if (resolvedCouponId) {
    const couponRow = await prisma.coupon.findUnique({ where: { id: resolvedCouponId }, select: { maxUsesPerUser: true } });
    if (couponRow?.maxUsesPerUser && couponRow.maxUsesPerUser > 0) {
      const userUses = await prisma.order.count({
        where: { userId: req.user!.userId, couponId: resolvedCouponId, status: { notIn: ['cancelled'] } },
      });
      if (userUses >= couponRow.maxUsesPerUser) {
        res.status(400).json({ error: 'You have already reached the usage limit for this coupon.' });
        return;
      }
    }
  }
  const [obBalance, obRules, pendingCodCount] = await Promise.all([
    getBalance(req.user!.userId),
    getActiveObPointsRules(),
    prisma.order.count({
      where: {
        userId: req.user!.userId,
        paymentMethod: 'cod',
        status: { in: ['pending', 'confirmed', 'processing', 'shipped'] },
      },
    }),
  ]);

  const pricingType: 'retail' | 'wholesale' = user.userType === 'wholesale' ? 'wholesale' : 'retail';
  const checkoutItems = [];
  for (const item of cart.items) {
    const product = item.product;
    const retailRow = product.pricing.find((p) => p.customerType === 'retail');
    const wholesaleRow = product.pricing.find((p) => p.customerType === 'wholesale');
    const ov = item.variant?.priceOverride;
    const retail = applyVariantOverride(toPricingRow(retailRow ?? undefined), ov);
    const wholesale = applyVariantOverride(toPricingRow(wholesaleRow ?? undefined), ov);
    if (!retail) {
      res.status(400).json({ error: `No retail pricing for ${product.titleEn}` });
      return;
    }
    checkoutItems.push({
      productId: product.id,
      variantId: item.variantId || undefined,
      productTitle: product.titleEn,
      quantity: item.quantity,
      stock: item.variant?.stock ?? product.stock,
      moq: product.moq,
      pricing: { retail, wholesale },
    });
  }

  const taxPolicy = await (async () => {
    try {
      const { getActiveTaxPolicy } = await import('../services/taxVatSystem');
      return await getActiveTaxPolicy();
    } catch {
      return null;
    }
  })();

  const obTier = getTier(Number(user.lifetimeSpend ?? 0), obRules);
  const coreValidation = validateCheckout({
    userType: pricingType,
    items: checkoutItems,
    paymentMethod,
    coupon: resolvedCoupon,
    obPointsToRedeem,
    obBalance,
    obTier,
    lifetimeSpend: Number(user.lifetimeSpend ?? 0),
    obRules,
    codContext: {
      orderTotal: 0,
      pendingCodCount,
      codAbuse: Boolean((user as any).codAbuseFlag),
      district: address.district,
    },
    taxPolicy: taxPolicy
      ? { vatRate: taxPolicy.vatRate, priceInclusive: taxPolicy.priceInclusive }
      : null,
  });

  if (!coreValidation.valid) {
    res.status(400).json({ error: coreValidation.errors[0] || 'Checkout validation failed', errors: coreValidation.errors });
    return;
  }

  const result: {
    totals: OrderTotals;
    obPointsEarned: number;
    codAllowed: boolean;
  } = {
    totals: coreValidation.totals,
    obPointsEarned: coreValidation.obPointsEarned ?? 0,
    codAllowed: coreValidation.codAllowed ?? true,
  };

  const codFeeAmount = paymentMethod === 'cod' ? COD_FEE : 0;

  // Prefer live Pathao quote (auto-resolving city/district if IDs not yet stored on saved address).
  // Waiver coupons (free delivery / all extra charges) keep shipping at 0.
  const waiveShipping =
    Boolean(coreValidation.freeShipping) ||
    result.totals.shippingFee === 0 ||
    result.totals.subtotal >= FREE_SHIPPING_THRESHOLD;
  let resolvedPathaoCityId = pathaoCityId;
  let resolvedPathaoZoneId = pathaoZoneId;
  if (!waiveShipping && (!resolvedPathaoCityId || !resolvedPathaoZoneId) && (address.city || address.district)) {
    const resolved = await resolvePathaoGeoByText(address.city, address.district).catch(() => null);
    if (resolved) {
      resolvedPathaoCityId = resolved.pathaoCityId;
      resolvedPathaoZoneId = resolved.pathaoZoneId;
    }
  }
  let shippingFee = waiveShipping ? 0 : result.totals.shippingFee;
  if (!waiveShipping && resolvedPathaoCityId && resolvedPathaoZoneId) {
    try {
      const quote = await quotePathaoDelivery({
        pathaoCityId: resolvedPathaoCityId,
        pathaoZoneId: resolvedPathaoZoneId,
        itemWeightKg: estimateCartWeightKg(coreValidation.lines.reduce((n, l) => n + (l.quantity || 1), 0)),
      });
      shippingFee = quote.price;
    } catch (quoteErr) {
      appLog('warn', 'pathao_quote_on_place_failed', {
        detail: quoteErr instanceof Error ? quoteErr.message : String(quoteErr),
      });
      // Keep core shipping as fallback when Pathao is temporarily unavailable
    }
  }

  const baseWithoutShipping = result.totals.total - result.totals.shippingFee;
  const finalTotal = Math.max(0, baseWithoutShipping + shippingFee + codFeeAmount);
  const requiresDeliveryFeePayment = false;
  const needsOnlinePayment = onlineMethods.includes(paymentMethod) && !isAbandonedCheckout;


  // ── Persist OB redemption ───────────────────────────────────────────────
  let obDiscount = 0;
  if (obPointsToRedeem > 0) {
    const rd = await redeemPoints(req.user!.userId, obPointsToRedeem);
    obDiscount = rd.bdtValue;
  }

  // ── Snapshot product images onto order items (primary asset, else first) ──
  const lineProductIds = [...new Set(coreValidation.lines.map((l) => l.productId))];
  const productAssets = lineProductIds.length
    ? await prisma.productAsset.findMany({
        where: { productId: { in: lineProductIds }, assetType: 'image' },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
      })
    : [];
  const imageByProductId = new Map<string, string>();
  for (const asset of productAssets) {
    if (!imageByProductId.has(asset.productId)) imageByProductId.set(asset.productId, asset.url);
  }

  // Omit productImage from Prisma create — Docker @prisma/client may lag schema.
  // Snapshot images via raw SQL after create (column exists on order_items).
  const cartCostByProduct = new Map<string, number | null>();
  const cartCostByVariant = new Map<string, number | null>();
  for (const ci of cart.items) {
    cartCostByProduct.set(ci.productId, ci.product.costPrice != null ? Number(ci.product.costPrice) : null);
    if (ci.variantId && ci.variant) {
      cartCostByVariant.set(ci.variantId, ci.variant.costPrice != null ? Number(ci.variant.costPrice) : null);
    }
  }
  const orderItems = coreValidation.lines.map((line) => ({
    productId: line.productId,
    variantId: line.variantId ?? undefined,
    productTitle: line.productTitle,
    unitPrice: toNumber(line.unitPrice),
    unitCost: (line.variantId ? cartCostByVariant.get(line.variantId) : undefined) ?? cartCostByProduct.get(line.productId) ?? null,
    quantity: line.quantity,
    lineTotal: toNumber(line.lineTotal),
    discountPct: toNumber(line.discountPct ?? 0),
  }));
  const growthCfgLogged = await getGrowthOpsConfig().catch(() => null);
  const orderSourceLogged = String(req.headers['x-client-platform'] || '').toLowerCase() === 'mobile' ? 'mobile_app' : 'storefront';

  const orderId = generateEntityId();
  // ── Persist order/coupon/stock/cart atomically ──────────────────────────
  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      if (resolvedCouponId) {
        await tx.coupon.update({
          where: { id: resolvedCouponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      const createdOrder = await tx.order.create({
        data: {
          id: orderId,
          orderNumber: formatOrderNumber(orderId),
          userId: req.user!.userId,
          customerType: req.user!.userType,
          subtotal: result.totals.subtotal,
          discount: result.totals.discount,
          gst: result.totals.gst,
          shippingFee,
          serviceFee: result.totals.serviceFee,
          obPointsUsed: obPointsToRedeem,
          obDiscount: result.totals.obDiscount,
          couponId: resolvedCouponId,
          total: finalTotal,
          paymentMethod: paymentMethod as
            | 'cod' | 'bkash' | 'nagad' | 'rocket' | 'upay' | 'sslcommerz' | 'installment',
          shippingAddressId,
          notes,
          codFee: codFeeAmount,
          packagingCost: growthCfgLogged?.defaultCosts.packagingCost ?? 0,
          courierCost: shippingFee,
          source: orderSourceLogged,
          deliveryPaymentStatus: requiresDeliveryFeePayment ? 'pending' : 'none',
          deliveryFeePaid: 0,
          items: { create: orderItems },
          timeline: {
            create: {
              status: 'pending',
              note: isAbandonedCheckout
                ? (paymentMethod === 'cod'
                  ? 'Saved unpaid — cash on delivery'
                  : 'Saved unpaid — awaiting payment')
                : paymentMethod === 'cod'
                  ? 'Order placed — pay when the order arrives'
                  : 'Order placed',
              actorType: 'customer',
              actorId: req.user!.userId,
            },
          },
        },
        include: { items: true, timeline: true },
      });

      for (const item of createdOrder.items) {
        const url = imageByProductId.get(item.productId);
        if (!url) continue;
        await tx.$executeRaw`
          UPDATE order_items SET product_image = ${url} WHERE id = ${item.id}
        `;
      }

      // Keep cart when online / delivery-fee payment is still required so a failed
      // gateway redirect can return the customer to checkout with items intact.
      const deferCartClear = needsOnlinePayment || requiresDeliveryFeePayment;
      if (!deferCartClear) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }
      return createdOrder;
    });
  } catch (persistErr) {
    appLog('error', 'order_persist_failed', {
      paymentMethod,
      codFeeAmount,
      detail: persistErr instanceof Error ? persistErr.message : String(persistErr),
    });
    throw persistErr;
  }

  try {
    const { extractMetaAttributionFromRequest, storeMetaAttributionForOrder } = await import('../lib/metaAttribution');
    await storeMetaAttributionForOrder(order.id, extractMetaAttributionFromRequest(req));
  } catch { /* non-fatal */ }

  try {
    const {
      getActiveTaxPolicy,
      calculateGatewayFee,
      getActiveGatewayFeePolicy,
      buildOrderTaxSnapshot,
      persistOrderTaxSnapshot,
    } = await import('../services/taxVatSystem');
    const policy = await getActiveTaxPolicy();
    const feePolicy = await getActiveGatewayFeePolicy();
    const gatewayPreview = calculateGatewayFee(finalTotal, feePolicy);
    const snapshot = buildOrderTaxSnapshot({
      totals: {
        subtotal: result.totals.subtotal,
        discount: result.totals.discount,
        gst: result.totals.gst,
        shippingFee,
        serviceFee: result.totals.serviceFee,
        obDiscount: result.totals.obDiscount,
        total: finalTotal,
      },
      policy,
      gateway: gatewayPreview,
    });
    await persistOrderTaxSnapshot(order.id, snapshot);
  } catch { /* non-fatal tax snapshot */ }

  try {
    const { deductInventoryForPlacedOrder } = await import('../services/inventoryStockSync');
    await deductInventoryForPlacedOrder(
      order.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId ?? undefined,
        quantity: i.quantity,
      })),
      order.id,
    );
  } catch (invErr) {
    appLog('error', 'inventory_fulfill_failed', {
      orderId: order.id,
      detail: invErr instanceof Error ? invErr.message : String(invErr),
    });
  }

  // ── Bloom Points: earn + tier upgrade ──────────────────────────────────────

  if (paymentMethod === 'cod' && !requiresDeliveryFeePayment) {
    try {
      const { sendMetaCapiPurchase } = await import('../services/meta/metaCapiService');
      const { mergeCapiUserData } = await import('../lib/metaAttribution');
      const userData = await mergeCapiUserData(
        order.id,
        { email: user.email, phone: user.phone },
        req,
      );
      void sendMetaCapiPurchase({
        orderId: order.id,
        value: Number(order.total),
        contents: order.items.map((i) => ({
          id: i.productId,
          quantity: i.quantity,
          item_price: Number(i.unitPrice),
        })),
        userData,
      });
    } catch { /* non-fatal */ }
  }

  // Confirmation email/SMS: COD with free delivery only. Pay-later with delivery fee
  // and all online methods wait until online payment succeeds.
  if (paymentMethod === 'cod' && !requiresDeliveryFeePayment) {
    try {
      const { sendOrderConfirmation, CLIENT_URL } = await import('../services/emailService');
      const { sendOrderConfirmationSms } = await import('../services/smsService');
      const addrSummary = [
        address.line1,
        address.line2,
        address.city,
        address.district,
        address.postalCode,
      ]
        .filter(Boolean)
        .join(', ');
      const targetLoggedEmail = String(checkoutEmailInput ?? user.email ?? '').trim().toLowerCase();
      if (isDeliverableEmail(targetLoggedEmail)) {
        sendOrderConfirmation(targetLoggedEmail, {
          orderNumber: order.orderNumber,
          customerName: user.name,
          subtotal: Number(order.subtotal),
          discount: Number(order.discount),
          gst: Number(order.gst),
          shippingFee: Number(order.shippingFee),
          obDiscount: Number(order.obDiscount),
          total: Number(order.total),
          vatInclusive: taxPolicy?.priceInclusive ?? true,
          vatRatePercent: taxPolicy?.vatRatePercent,
          paymentMethod,
          shippingAddress: addrSummary,
          trackUrl: `${CLIENT_URL}/en/account/orders/${order.id}`,
          isGuest: false,
          items: order.items.map((i) => ({
            productTitle: i.productTitle,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice),
            lineTotal: Number(i.lineTotal),
          })),
        }).catch(() => {});
      }
      if (user.phone) {
        sendOrderConfirmationSms(user.phone, order.orderNumber).catch(() => {});
        notifyCustomerOrderSms('received', {
          phone: user.phone,
          customerName: user.name,
          orderNumber: order.orderNumber,
          total: Number(order.total),
        }).catch(() => {});
      }
    } catch { /* non-fatal */ }
  }

  // Auto-clear matching incomplete orders + fire Free Telegram Admin Alert
  const userNormPhone = normalizeBdPhone11(user.phone || '');
  if (userNormPhone) {
    prisma.incompleteOrder
      .updateMany({
        where: { phone: userNormPhone, status: { in: ['new', 'contacted'] } },
        data: { status: 'cleared', convertedOrderId: order.id },
      })
      .catch(() => {});
  }
  checkPhoneFraud(userNormPhone || user.phone || '')
    .then((fraud) =>
      notifyTelegramOrderEvent('new_order', {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: user.name,
        customerPhone: user.phone,
        customerAddress: [address.line1, address.city, address.district].filter(Boolean).join(', '),
        total: Number(order.total),
        paymentMethod: paymentMethod.toUpperCase(),
        source: orderSourceLogged === 'mobile_app' ? 'Mobile App' : 'Storefront Web',
        items: order.items.map((i) => ({ title: i.productTitle, quantity: i.quantity, unitPrice: Number(i.unitPrice) })),
        fraudVerdict: fraud.combined.verdict,
        fraudSuccessRate: fraud.combined.successRate,
      }),
    )
    .catch(() => {});

  // Bloom Points & revenue are credited when order delivery completes (see syncOrderLifecycleEffects).
  // Return the estimated points that will be credited upon delivery for order confirmation UX.
  const pointsEarned = result.obPointsEarned;
  const tierUpgrade: string | null = null;

  // Notify admin CRM of new order
  try { emitAdminEvent('admin:order:new', { orderId: order.id, orderNumber: order.orderNumber, total: Number(order.total), userId: req.user!.userId }); } catch { /* non-fatal */ }
  try {
    const { alertNewOrder } = await import('../services/teamsService');
    alertNewOrder(order.orderNumber, Number(order.total), user.name).catch(() => {});
  } catch { /* non-fatal */ }

  void publishDomainEvent('OrderPlaced', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    total: Number(order.total),
    paymentMethod,
  }, { aggregateId: order.id, userId: req.user!.userId });

  const requiresPayment = needsOnlinePayment || requiresDeliveryFeePayment;
  const paymentPurpose = requiresDeliveryFeePayment ? 'delivery_fee' : 'order_total';

  res.status(201).json({
    order,
    requiresPayment,
    paymentPurpose,
    deliveryFee: shippingFee,
    pointsEarned,
    tierUpgrade,
    codAllowed: result.codAllowed,
  });
  } catch (err: any) {
    console.error('[orders/place]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Could not place order. Please try again.' });
    }
  }
});

// GET /api/orders
router.get('/', requireAuth, async (req: Request, res: Response) => {
  const page = parseInt(String(req.query.page || '1'));
  const limit = 10;
  const skip = (page - 1) * limit;

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
      skip,
      take: limit,
    }),
    prisma.order.count({ where: { userId: req.user!.userId } }),
  ]);

  res.json({ orders, total, page, limit });
});

// GET /api/orders/:id/tracking
router.get('/:id/tracking', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const order = await prisma.order.findFirst({
    where: { id, userId: req.user!.userId },
    include: { timeline: { orderBy: { createdAt: 'asc' } }, shipments: true },
  });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

  try {
    const { refreshLiveTrackingForOrder } = await import('../services/courierService');
    await refreshLiveTrackingForOrder(order.id);
  } catch (err: any) {
    console.warn('[orders/tracking] live refresh skipped:', err?.message);
  }

  const refreshed = await prisma.order.findFirst({
    where: { id: order.id, userId: req.user!.userId },
    include: { timeline: { orderBy: { createdAt: 'asc' } }, shipments: true },
  });
  const { mergedShipments } = await mergeOrderShipments(order.id, refreshed!.shipments);

  res.json({
    orderId: refreshed!.id,
    orderNumber: refreshed!.orderNumber,
    status: String(refreshed!.status || '').toLowerCase(),
    fulfillmentStatus: String(refreshed!.fulfillmentStatus || 'unreleased').toLowerCase(),
    onHold: Boolean(refreshed!.onHold),
    trackingNumber: (mergedShipments[0]?.trackingNumber || refreshed!.trackingNumber || '').trim() || null,
    timeline: refreshed!.timeline,
    shipments: mergedShipments,
  });
});

// GET /api/orders/:id/survey — post-delivery survey + review prompt state
router.get('/:id/survey', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  try {
    const { getOrderSurveyState } = await import('../services/orderSurveyService');
    const state = await getOrderSurveyState(id, req.user!.userId);
    if (!state) { res.status(404).json({ error: 'Order not found' }); return; }
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load survey' });
  }
});

// POST /api/orders/:id/survey — submit order experience survey
router.post('/:id/survey', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  try {
    const { submitOrderSurvey } = await import('../services/orderSurveyService');
    const state = await submitOrderSurvey(id, req.user!.userId, req.body);
    res.status(201).json(state);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to submit survey' });
  }
});

// GET /api/orders/:id
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const requesterId = req.user!.userId;
  const enriched = await enrichCustomerOrder(id, requesterId);
  if (!enriched) {
    // Distinguish stale-session ownership mismatches from genuinely missing orders.
    const ownedByOther = await prisma.order.findFirst({ where: { id }, select: { userId: true } });
    res.status(404).json({
      error: 'Order not found',
      code: ownedByOther && ownedByOther.userId !== requesterId ? 'ORDER_OWNER_MISMATCH' : 'ORDER_NOT_FOUND',
    });
    return;
  }
  res.json({ order: enriched });
});

// POST /api/orders/:id/cancel
router.post('/:id/cancel', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const order = await prisma.order.findFirst({
    where: { id, userId: req.user!.userId },
    include: { items: true },
  });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
    res.status(400).json({ error: 'Order cannot be cancelled at this stage' }); return;
  }

  const hoursSinceOrder = (Date.now() - order.createdAt.getTime()) / (60 * 60 * 1000);
  const isPaid = PAID_STATUSES.includes(order.paymentStatus);

  // Paid orders older than the free-cancel window must go through the return/refund flow.
  if (isPaid && hoursSinceOrder > FREE_CANCEL_WINDOW_HOURS) {
    res.status(400).json({
      error: 'This order was paid more than 12 hours ago. Please submit a return request to cancel it.',
      code: 'CANCEL_WINDOW_EXPIRED',
    });
    return;
  }

  // Paid orders within the window still require admin review — create a return/cancellation request.
  if (isPaid) {
    const existing = await prisma.return_requests.findFirst({
      where: { order_id: order.id, user_id: req.user!.userId },
    });
    if (existing) {
      res.status(409).json({
        error: 'A cancellation request for this order already exists',
        returnRequest: existing,
      });
      return;
    }

    const returnReq = await prisma.return_requests.create({
      data: {
        id: uuidv4(),
        order_id: order.id,
        user_id: req.user!.userId,
        reason: 'cancel',
        reason_category: 'order_cancellation',
        description: 'Customer requested cancellation after payment was received.',
        items: JSON.stringify(order.items.map((i) => ({
          productId: i.productId,
          title: i.productTitle,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
        }))),
        status: 'pending',
        timeline: JSON.stringify([{ status: 'pending', timestamp: new Date().toISOString(), actor: 'customer', note: 'Cancellation requested' }]),
      },
    });

    res.status(202).json({
      message: 'Your order is already paid — a cancellation request has been created and is awaiting admin review.',
      code: 'CANCEL_CONVERTED_TO_RETURN',
      returnRequest: returnReq,
    });
    return;
  }

  // Unpaid orders within stage — free cancel.
  await prisma.order.update({ where: { id: order.id }, data: { status: 'cancelled' } });
  if (order.couponId) {
    await prisma.$executeRaw`
      UPDATE coupons SET used_count = GREATEST(0, used_count - 1) WHERE id = ${order.couponId}
    `.catch(() => {});
  }
  await prisma.orderTimeline.create({
    data: { orderId: order.id, status: 'cancelled', note: 'Cancelled by customer', actorType: 'customer', actorId: req.user!.userId },
  });
  try {
    const { reversePointsForOrder } = await import('../services/obPointsService');
    await reversePointsForOrder(order.id, { reason: 'customer_cancel_unpaid' });
  } catch { /* non-fatal */ }
  // Restore warehouse ledger + catalog stock
  try {
    const { restoreInventoryForCancelledOrder } = await import('../services/inventoryStockSync');
    await restoreInventoryForCancelledOrder(
      order.items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId ?? undefined,
        quantity: item.quantity,
      })),
      order.id,
    );
  } catch { /* non-fatal */ }
  try {
    await notifyCustomer({ userId: req.user!.userId, event: 'order_cancelled', vars: { orderNumber: order.orderNumber } });
  } catch { /* non-fatal */ }
  res.json({ message: 'Order cancelled' });
});

// POST /api/orders/:id/reorder — re-add all items from a past order to cart
router.post('/:id/reorder', requireAuth, async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const userId = req.user!.userId;

  const order = await prisma.order.findFirst({
    where: { id, userId },
    include: { items: true },
  });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) { cart = await prisma.cart.create({ data: { userId } }); }

  const userType = req.user!.userType as string;
  let addedCount = 0;

  for (const item of order.items) {
    const product = await prisma.product.findUnique({
      where: { id: item.productId },
      include: { pricing: true },
    });
    if (!product || product.stock <= 0) continue;
    const pricing = product.pricing.find((p) => p.customerType === userType)
      ?? product.pricing.find((p) => p.customerType === 'retail');
    if (!pricing) continue;
    const existing = await prisma.cartItem.findFirst({ where: { cartId: cart.id, productId: item.productId, variantId: item.variantId } });
    if (existing) {
      await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: { increment: item.quantity } } });
    } else {
      await prisma.cartItem.create({
        data: { cartId: cart.id, productId: item.productId, variantId: item.variantId, quantity: item.quantity, unitPrice: pricing.price, customerType: userType as any },
      });
    }
    addedCount++;
  }

  res.json({ message: `${addedCount} item(s) added to cart`, addedCount });
});

export default router;
