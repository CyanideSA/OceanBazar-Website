import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { requireAuth } from '../middleware/auth';
import { getBalance } from '../services/obPointsService';
import { getTier, validateRedemption } from '../utils/obPoints';
import { getActiveObPointsRules } from '../services/obPointsRulesStore';
import { validateCoupon, applyCoupon, type CouponType } from '../utils/couponRules';
import { calculateOrderTotals } from '../utils/pricing';
import { routeParam } from '../utils/params';
import { appLog } from '../lib/appLog';
import { validateFlashQuantity } from '../lib/flashSalesService';
import { trackEvent } from '../middleware/analytics';
import {
  addStorefrontCartItem,
  CartError,
  getStorefrontCart,
  removeStorefrontCartItem,
  updateStorefrontCartItem,
} from '../services/storefrontCart';

const router = Router();

router.use(requireAuth);

function handleCoreProxyError(err: unknown, res: Response, req?: Request): void {
  const ax = err as { response?: { status?: number; data?: unknown }; message?: string };
  if (ax.response) {
    res.status(ax.response.status || 502).json(ax.response.data ?? { error: 'Core API error' });
    return;
  }
  appLog('error', 'cart_core_proxy_failed', { detail: ax.message });
  res.status(502).json({ error: 'Commerce core unavailable', detail: ax.message });
}

function sendCartError(err: unknown, res: Response): void {
  if (err instanceof CartError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Could not persist data. Please try again.';
  appLog('error', 'cart_persist_failed', { detail: message });
  res.status(500).json({ error: 'Could not persist data. Please try again.', detail: message });
}

// GET /api/cart — persisted in Postgres (same DB the Admin CRM uses).
router.get('/', async (req: Request, res: Response) => {
  try {
    res.json(await getStorefrontCart(req.user!.userId));
  } catch (e) {
    sendCartError(e, res);
  }
});

// POST /api/cart/add
router.post('/add', async (req: Request, res: Response) => {
  const body = req.body as { productId?: string; quantity?: number; variantId?: string | null };
  const productId = String(body?.productId || '');
  const quantity = Number(body?.quantity || 1) || 1;
  if (productId) {
    const flash = await validateFlashQuantity(productId, quantity);
    if (!flash.valid) {
      res.status(400).json({ error: flash.reason || 'Flash sale limit reached', flash });
      return;
    }
  }
  try {
    const data = await addStorefrontCartItem(req.user!.userId, {
      productId,
      quantity,
      variantId: body?.variantId,
    });
    void trackEvent('add_to_cart', { productId, quantity }, req.user?.userId);
    res.json(data);
  } catch (e) {
    sendCartError(e, res);
  }
});

// PUT /api/cart/update
router.put('/update', async (req: Request, res: Response) => {
  const body = req.body as {
    productId?: string;
    quantity?: number;
    variantId?: string | null;
  };
  if (!body.productId) {
    res.status(400).json({ error: 'productId required for cart update' });
    return;
  }
  try {
    const data = await updateStorefrontCartItem(req.user!.userId, {
      productId: body.productId,
      quantity: body.quantity ?? 0,
      variantId: body.variantId,
    });
    res.json(data);
  } catch (e) {
    sendCartError(e, res);
  }
});

// DELETE /api/cart/remove/:productId
router.delete('/remove/:productId', async (req: Request, res: Response) => {
  try {
    const productId = routeParam(req.params.productId);
    const variantId =
      typeof req.query.variantId === 'string' && req.query.variantId.trim()
        ? req.query.variantId.trim()
        : null;
    const data = await removeStorefrontCartItem(req.user!.userId, productId, variantId);
    res.json(data);
  } catch (e) {
    sendCartError(e, res);
  }
});

// POST /api/cart/apply-coupon — native Prisma/Node validation (no Java dependency)
router.post('/apply-coupon', async (req: Request, res: Response) => {
  const { code } = req.body as { code?: string };
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    res.status(400).json({ error: 'Coupon code required' });
    return;
  }

  try {
    const [cartSummary, coupon] = await Promise.all([
      getStorefrontCart(req.user!.userId),
      prisma.coupon.findUnique({ where: { code: normalizedCode } }),
    ]);

    if (!coupon) {
      res.status(400).json({ error: 'Invalid coupon code.' });
      return;
    }

    const subtotal = Number(cartSummary?.subtotal ?? 0);
    if (!cartSummary?.items?.length || subtotal <= 0) {
      res.status(400).json({ error: 'Add items to your cart before applying a coupon.' });
      return;
    }

    const userPreviousUses =
      coupon.maxUsesPerUser && coupon.maxUsesPerUser > 0
        ? await prisma.order.count({
            where: {
              userId: req.user!.userId,
              couponId: coupon.id,
              status: { notIn: ['cancelled'] },
            },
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

    const check = validateCoupon({ coupon: couponData, subtotal, userPreviousUses });
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'Coupon not applicable' });
      return;
    }

    const applied = applyCoupon(couponData, subtotal);
    let taxPolicy: { vatRate: number; priceInclusive: boolean } | null = null;
    try {
      const { getActiveTaxPolicy } = await import('../services/taxVatSystem');
      taxPolicy = await getActiveTaxPolicy();
    } catch {
      taxPolicy = null;
    }

    const totals = calculateOrderTotals(subtotal, applied.discountAmount, 0, {
      couponFreeShipping: applied.freeShipping,
      couponFreeService: applied.freeService,
      couponFreeVat: applied.freeVat,
      retailQuantityOrder: cartSummary.retailQuantityOrder !== false,
      vatRate: taxPolicy?.vatRate,
      priceInclusive: taxPolicy?.priceInclusive,
    });

    res.json({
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
  } catch (e) {
    sendCartError(e, res);
  }
});

// POST /api/cart/apply-ob-points
router.post('/apply-ob-points', async (req: Request, res: Response) => {
  const { points } = req.body as { points: number };
  if (!points || points < 0) {
    res.status(400).json({ error: 'Invalid points amount' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const [balance, rules] = await Promise.all([
    getBalance(req.user!.userId),
    getActiveObPointsRules(),
  ]);
  const tier = getTier(Number(user.lifetimeSpend), rules);
  const result = validateRedemption(tier, balance, points, rules);
  if (!result.valid) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.json({ points, bdtDiscount: result.bdtValue, tier, balance });
});

export default router;
