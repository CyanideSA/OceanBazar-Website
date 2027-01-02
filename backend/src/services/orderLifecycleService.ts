import { prisma } from '../lib/prisma';
import { earnPoints, reversePointsForOrder } from './obPointsService';

/**
 * Shared Prisma `where` clause for recognized revenue (COD-first):
 * Counts orders that are delivered OR explicitly paid, and NEVER counts
 * cancelled, returned, refunded, or soft-deleted orders.
 */
export const RECOGNIZED_REVENUE_WHERE = {
  deletedAt: null,
  status: { notIn: ['cancelled', 'returned'] },
  paymentStatus: { not: 'refunded' },
  OR: [
    { status: 'delivered' },
    { paymentStatus: { in: ['paid', 'under_verification', 'pending_verification'] } },
  ],
};

/**
 * Shared Prisma `where` clause for confirmed/settled revenue:
 * Delivered orders (COD collected on delivery) or explicitly paid orders,
 * excluding cancelled, returned, refunded, and deleted orders.
 */
export const SETTLED_REVENUE_WHERE = {
  deletedAt: null,
  status: { notIn: ['cancelled', 'returned'] },
  paymentStatus: { not: 'refunded' },
  OR: [
    { status: 'delivered' },
    { paymentStatus: 'paid' },
  ],
};

/**
 * Synchronizes COD payment status, Bloom Points, lifetimeSpend, and coupon counts
 * whenever an order transitions to `delivered`, `returned`, or `cancelled`.
 * Fully idempotent — safe to call from Admin CRM, Steadfast/Courier webhooks, and Returns.
 */
export async function syncOrderLifecycleEffects(params: {
  orderId: string;
  previousStatus?: string | null;
  newStatus: string;
  reason?: string;
}): Promise<{
  paymentMarkedPaid: boolean;
  pointsEarned: number;
  pointsReversed: boolean;
}> {
  const { orderId, previousStatus, newStatus, reason } = params;
  const result = {
    paymentMarkedPaid: false,
    pointsEarned: 0,
    pointsReversed: false,
  };

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { id: true, userType: true } },
        items: true,
      },
    });
    if (!order) return result;

    // ─── 1. ORDER DELIVERED: COD Cash Collected + Credit Bloom Points ────────
    if (newStatus === 'delivered') {
      if (
        order.paymentMethod === 'cod' &&
        order.paymentStatus !== 'paid' &&
        order.paymentStatus !== 'refunded'
      ) {
        await prisma.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'paid' },
        });
        result.paymentMarkedPaid = true;
      }

      // Credit Bloom Points for registered customers (non-guest) — idempotent inside earnPoints()
      const isGuestAccount = String(order.user?.userType || '').toLowerCase() === 'guest';
      if (!isGuestAccount && order.userId && Number(order.total) > 0) {
        try {
          const ep = await earnPoints(order.userId, order.id, Number(order.total));
          result.pointsEarned = ep.pointsEarned;
        } catch (err) {
          console.error('[orderLifecycle] earnPoints on delivered failed:', (err as Error)?.message);
        }
      }

      return result;
    }

    // ─── 2. ORDER RETURNED: Refund Payment Status + Reverse Bloom Points ─────
    if (newStatus === 'returned') {
      if (order.paymentStatus !== 'refunded') {
        await prisma.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'refunded' },
        });
      }

      try {
        const rev = await reversePointsForOrder(order.id, {
          reason: reason || 'order_returned',
        });
        result.pointsReversed = !rev.alreadyReversed && (rev.clawedBack > 0 || rev.restored > 0 || rev.lifetimeSpendReversed > 0);
      } catch (err) {
        console.error('[orderLifecycle] reversePoints on returned failed:', (err as Error)?.message);
      }

      if (previousStatus !== 'returned' && previousStatus !== 'cancelled') {
        try {
          const { restoreInventoryForCancelledOrder } = await import('./inventoryStockSync');
          await restoreInventoryForCancelledOrder(
            order.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? undefined,
              quantity: item.quantity,
            })),
            order.id,
          );
        } catch {
          /* non-fatal */
        }
      }

      return result;
    }

    // ─── 3. ORDER CANCELLED: Reverse Bloom Points + Restore Coupon & Stock ───
    if (newStatus === 'cancelled') {
      try {
        const rev = await reversePointsForOrder(order.id, {
          reason: reason || 'order_cancelled',
        });
        result.pointsReversed = !rev.alreadyReversed && (rev.clawedBack > 0 || rev.restored > 0 || rev.lifetimeSpendReversed > 0);
      } catch (err) {
        console.error('[orderLifecycle] reversePoints on cancelled failed:', (err as Error)?.message);
      }

      if (previousStatus && previousStatus !== 'cancelled' && order.couponId) {
        await prisma.$executeRaw`
          UPDATE coupons SET used_count = GREATEST(0, used_count - 1) WHERE id = ${order.couponId}
        `.catch(() => {});
      }

      if (previousStatus && previousStatus !== 'cancelled' && previousStatus !== 'returned') {
        try {
          const { restoreInventoryForCancelledOrder } = await import('./inventoryStockSync');
          await restoreInventoryForCancelledOrder(
            order.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? undefined,
              quantity: item.quantity,
            })),
            order.id,
          );
        } catch {
          /* non-fatal */
        }
      }

      return result;
    }

    return result;
  } catch (err) {
    console.error('[orderLifecycle] syncOrderLifecycleEffects error:', (err as Error)?.message);
    return result;
  }
}
