import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { routeParam } from '../../utils/params';
import { validateCoupon, applyCoupon, type CouponType } from '../../utils/couponRules';

const router = Router();
const ALLOWED_TYPES = new Set<CouponType>([
  'percent',
  'fixed',
  'free_shipping',
  'free_service',
  'free_vat',
  'free_fees',
]);
const WAIVER_TYPES = new Set<CouponType>(['free_shipping', 'free_service', 'free_vat', 'free_fees']);

function presentCoupon(c: {
  id: number;
  code: string;
  type: string;
  value: unknown;
  minOrder: unknown;
  maxUses: number | null;
  maxUsesPerUser?: number | null;
  loggedInOnly?: boolean;
  usedCount: number;
  startsAt: Date;
  expiresAt: Date | null;
  active: boolean;
}) {
  return {
    id: c.id,
    code: c.code,
    type: c.type,
    value: Number(c.value ?? 0),
    minOrder: Number(c.minOrder ?? 0),
    maxUses: c.maxUses,
    maxUsesPerUser: c.maxUsesPerUser ?? null,
    loggedInOnly: Boolean(c.loggedInOnly),
    usedCount: c.usedCount,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    active: c.active,
  };
}

// GET /api/admin/coupons
router.get('/', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
    const { active } = req.query as Record<string, string>;
    const where: Record<string, unknown> = {};
    if (active === 'true') where.active = true;
    if (active === 'false') where.active = false;

    const [coupons, total] = await Promise.all([
      prisma.coupon.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * limit, take: limit }),
      prisma.coupon.count({ where }),
    ]);
    res.json({ coupons: coupons.map(presentCoupon), total, page, limit });
  } catch (err: any) {
    console.error('[admin/coupons GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to fetch coupons' });
  }
});

// GET /api/admin/coupons/active
router.get('/active', async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        active: true,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
      },
      orderBy: { startsAt: 'desc' },
    });
    const available = coupons.filter((c) => !c.maxUses || c.usedCount < c.maxUses).map(presentCoupon);
    res.json({ coupons: available });
  } catch (err: any) {
    console.error('[admin/coupons/active GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to load active coupons' });
  }
});

// POST /api/admin/coupons/validate
router.post('/validate', async (req: Request, res: Response) => {
  try {
    const { code, total } = req.body as { code?: string; total?: number };
    const normalizedCode = String(code || '').trim().toUpperCase();
    if (!normalizedCode) {
      res.status(400).json({ valid: false, error: 'Coupon code is required' });
      return;
    }

    const coupon = await prisma.coupon.findUnique({ where: { code: normalizedCode } });
    if (!coupon) {
      res.status(404).json({ valid: false, error: 'Coupon not found' });
      return;
    }

    const subtotal = Number(total ?? 0) || 0;
    const data = {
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
    const check = validateCoupon({ coupon: data, subtotal });
    if (!check.valid) {
      res.json({ valid: false, error: check.error });
      return;
    }
    const applied = applyCoupon(data, subtotal);
    res.json({
      valid: true,
      coupon: presentCoupon(coupon),
      discountAmount: applied.discountAmount,
      freeShipping: applied.freeShipping,
    });
  } catch (err: any) {
    console.error('[admin/coupons/validate POST]', err);
    res.status(500).json({ valid: false, error: err?.message || 'Failed to validate coupon' });
  }
});

// GET /api/admin/coupons/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid coupon ID' });
      return;
    }
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }
    res.json({ coupon: presentCoupon(coupon) });
  } catch (err: any) {
    console.error('[admin/coupons/:id GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to fetch coupon' });
  }
});

// POST /api/admin/coupons
router.post('/', async (req: Request, res: Response) => {
  try {
    const { code, type, value, minOrder, maxUses, maxUsesPerUser, loggedInOnly, startsAt, expiresAt, active } = req.body as {
      code?: string;
      type?: string;
      value?: number | string;
      minOrder?: number | string | null;
      maxUses?: number | string | null;
      maxUsesPerUser?: number | string | null;
      loggedInOnly?: boolean;
      startsAt?: string;
      expiresAt?: string | null;
      active?: boolean;
    };
    const normalizedCode = String(code || '').trim().toUpperCase();
    const normalizedType = (type === 'percentage' ? 'percent' : String(type || '').trim()) as CouponType;

    if (!normalizedCode) {
      res.status(400).json({ error: 'Coupon code is required' });
      return;
    }
    if (!ALLOWED_TYPES.has(normalizedType)) {
      res.status(400).json({ error: 'Invalid coupon type' });
      return;
    }
    const numericValue = WAIVER_TYPES.has(normalizedType) ? 0 : Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      res.status(400).json({ error: 'Enter a valid discount value' });
      return;
    }
    if (normalizedType === 'percent' && numericValue > 100) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 100%' });
      return;
    }

    const existing = await prisma.coupon.findUnique({ where: { code: normalizedCode } });
    if (existing) {
      res.status(409).json({ error: `Coupon code "${normalizedCode}" already exists` });
      return;
    }

    const parsedStart = startsAt ? new Date(startsAt) : new Date();
    if (Number.isNaN(parsedStart.getTime())) {
      res.status(400).json({ error: 'Invalid start date' });
      return;
    }
    const parsedEnd = expiresAt ? new Date(expiresAt) : null;
    if (parsedEnd && Number.isNaN(parsedEnd.getTime())) {
      res.status(400).json({ error: 'Invalid expiry date' });
      return;
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: normalizedCode,
        type: normalizedType,
        value: numericValue,
        minOrder: minOrder !== undefined && minOrder !== null && minOrder !== '' ? Number(minOrder) : 0,
        maxUses: maxUses !== undefined && maxUses !== null && maxUses !== '' ? Math.max(1, Number(maxUses)) : null,
        maxUsesPerUser: maxUsesPerUser !== undefined && maxUsesPerUser !== null && maxUsesPerUser !== '' ? Math.max(1, Number(maxUsesPerUser)) : null,
        loggedInOnly: Boolean(loggedInOnly),
        startsAt: parsedStart,
        expiresAt: parsedEnd,
        active: active !== false,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          adminId: req.admin!.adminId,
          action: 'CREATE_COUPON',
          targetType: 'coupon',
          targetId: String(coupon.id),
          details: { code: coupon.code, type: normalizedType, value: numericValue },
        },
      })
      .catch(() => {});

    res.status(201).json({ coupon: presentCoupon(coupon) });
  } catch (err: any) {
    console.error('[admin/coupons POST]', err);
    res.status(500).json({ error: err?.message || 'Failed to create coupon' });
  }
});

// PUT /api/admin/coupons/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid coupon ID' });
      return;
    }
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }

    const { code, type, value, minOrder, maxUses, maxUsesPerUser, loggedInOnly, startsAt, expiresAt, active } = req.body as {
      code?: string;
      type?: string;
      value?: number | string;
      minOrder?: number | string | null;
      maxUses?: number | string | null;
      maxUsesPerUser?: number | string | null;
      loggedInOnly?: boolean;
      startsAt?: string;
      expiresAt?: string | null;
      active?: boolean;
    };

    const nextCode = code !== undefined ? String(code).trim().toUpperCase() : undefined;
    if (nextCode && nextCode !== existing.code) {
      const clash = await prisma.coupon.findUnique({ where: { code: nextCode } });
      if (clash) {
        res.status(409).json({ error: `Coupon code "${nextCode}" already exists` });
        return;
      }
    }

    const nextType = type !== undefined
      ? ((type === 'percentage' ? 'percent' : String(type).trim()) as CouponType)
      : undefined;
    if (nextType && !ALLOWED_TYPES.has(nextType)) {
      res.status(400).json({ error: 'Invalid coupon type' });
      return;
    }

    const effectiveType = nextType ?? (existing.type as CouponType);
    const nextValue =
      WAIVER_TYPES.has(effectiveType)
        ? 0
        : value !== undefined
          ? Number(value)
          : undefined;
    if (nextValue !== undefined && (!Number.isFinite(nextValue) || nextValue < 0)) {
      res.status(400).json({ error: 'Enter a valid discount value' });
      return;
    }
    if (effectiveType === 'percent' && nextValue !== undefined && nextValue > 100) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 100%' });
      return;
    }

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...(nextCode && { code: nextCode }),
        ...(nextType && { type: nextType }),
        ...(nextValue !== undefined && { value: nextValue }),
        ...(minOrder !== undefined && { minOrder: minOrder === null || minOrder === '' ? 0 : Number(minOrder) }),
        ...(maxUses !== undefined && { maxUses: maxUses === null || maxUses === '' ? null : Math.max(1, Number(maxUses)) }),
        ...(maxUsesPerUser !== undefined && {
          maxUsesPerUser: maxUsesPerUser === null || maxUsesPerUser === '' ? null : Math.max(1, Number(maxUsesPerUser)),
        }),
        ...(loggedInOnly !== undefined && { loggedInOnly: Boolean(loggedInOnly) }),
        ...(startsAt && { startsAt: new Date(startsAt) }),
        ...(expiresAt !== undefined && { expiresAt: expiresAt ? new Date(expiresAt) : null }),
        ...(active !== undefined && { active: Boolean(active) }),
      },
    });
    res.json({ coupon: presentCoupon(coupon) });
  } catch (err: any) {
    console.error('[admin/coupons PUT]', err);
    res.status(500).json({ error: err?.message || 'Failed to update coupon' });
  }
});

// DELETE /api/admin/coupons/:id — hard delete if unused, else deactivate
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid coupon ID' });
      return;
    }
    const linkedOrders = await prisma.order.count({ where: { couponId: id } });
    if (linkedOrders === 0) {
      await prisma.coupon.delete({ where: { id } });
      res.json({ deleted: true, message: 'Coupon deleted' });
      return;
    }
    await prisma.coupon.update({ where: { id }, data: { active: false } });
    res.json({ deleted: false, deactivated: true, message: 'Coupon is linked to past orders and has been deactivated' });
  } catch (err: any) {
    console.error('[admin/coupons DELETE]', err);
    res.status(500).json({ error: err?.message || 'Failed to delete coupon' });
  }
});

export default router;
