import { prisma } from '../lib/prisma';

import {
  getTier,
  getTierInfo,
  calculatePointsEarned,
  validateRedemption,
  getRedemptionOptions,
  wouldUpgradeTier,
  RETURN_WINDOW_DAYS,
  type OBTier,
} from '../utils/obPoints';
import { getActiveObPointsRules } from './obPointsRulesStore';


export { getTier, getTierInfo, wouldUpgradeTier, RETURN_WINDOW_DAYS };

const CLAWBACK_NOTE_PREFIX = 'Refund clawback:';
const RESTORE_NOTE_PREFIX = 'Refund restore:';

/** Open return statuses that should keep order earns non-redeemable. */
const OPEN_RETURN_STATUSES = [
  'pending',
  'approved',
  'courier_booked',
  'received',
  'under_review',
  'refund_eligible',
];

async function getLedgerSum(userId: string): Promise<number> {
  const result = await prisma.obPointsLedger.aggregate({
    where: { userId },
    _sum: { points: true },
  });
  return result._sum.points ?? 0;
}

/**
 * Earned points from orders stay pending until the order is delivered
 * (or while an open return/refund request is in progress).
 * Orders that are cancelled, returned, refunded, or already clawed back
 * are NEVER counted as pending/held (prevents double-subtraction).
 */
export async function getHeldEarnPoints(userId: string, now: Date = new Date()): Promise<number> {
  const [earns, clawbacks] = await Promise.all([
    prisma.obPointsLedger.findMany({
      where: { userId, type: 'earn', orderId: { not: null } },
      select: { points: true, orderId: true },
    }),
    prisma.obPointsLedger.findMany({
      where: { userId, note: { startsWith: CLAWBACK_NOTE_PREFIX }, orderId: { not: null } },
      select: { orderId: true },
    }),
  ]);
  if (!earns.length) return 0;

  const clawedBackIds = new Set(clawbacks.map((c) => c.orderId!).filter(Boolean));
  const activeEarns = earns.filter((e) => e.orderId && !clawedBackIds.has(e.orderId));
  if (!activeEarns.length) return 0;

  const orderIds = [...new Set(activeEarns.map((e) => e.orderId!))];
  const [orders, matureIds] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, status: true, paymentStatus: true },
    }),
    getMatureOrderIds(orderIds, now),
  ]);
  const orderMap = new Map(orders.map((o) => [o.id, o]));

  let held = 0;
  for (const earn of activeEarns) {
    const o = orderMap.get(earn.orderId!);
    if (!o) continue;
    // Cancelled/returned/refunded orders are already reversed or void — do not hold them
    if (o.status === 'cancelled' || o.status === 'returned' || o.paymentStatus === 'refunded') {
      continue;
    }
    if (!matureIds.has(earn.orderId!)) held += earn.points;
  }
  return held;
}

async function getMatureOrderIds(
  orderIds: string[],
  _now: Date = new Date(),
  _returnWindowDays = RETURN_WINDOW_DAYS,
): Promise<Set<string>> {
  if (!orderIds.length) return new Set();

  const [orders, openReturns] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, status: true, paymentStatus: true },
    }),
    prisma.return_requests.findMany({
      where: { order_id: { in: orderIds }, status: { in: OPEN_RETURN_STATUSES } },
      select: { order_id: true },
    }),
  ]);

  const openReturnOrders = new Set(openReturns.map((r) => r.order_id));
  const mature = new Set<string>();

  for (const order of orders) {
    if (
      order.paymentStatus === 'refunded' ||
      order.status === 'returned' ||
      order.status === 'cancelled'
    ) {
      continue;
    }
    if (openReturnOrders.has(order.id)) continue;
    // As soon as delivery completes (COD or paid), Bloom Points reflect immediately!
    if (order.status === 'delivered') {
      mature.add(order.id);
    }
  }
  return mature;
}

/**
 * Redeemable balance:
 * - All non-earn ledger rows count immediately (redeem / adjust / expire)
 * - Earn rows linked to an order count immediately once the order is delivered
 *   (and not returned/cancelled/refunded or under an open return request).
 * - Clawed-back / reversed order earns are netted cleanly with their negative adjust row.
 */
export async function getBalance(userId: string): Promise<number> {
  const [ledgerSum, held] = await Promise.all([
    getLedgerSum(userId),
    getHeldEarnPoints(userId),
  ]);
  return Math.max(0, ledgerSum - held);
}

export async function getUserTierInfo(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [ledgerSum, held] = await Promise.all([
    getLedgerSum(userId),
    getHeldEarnPoints(userId),
  ]);
  const balance = Math.max(0, ledgerSum - held);
  const lifetimeSpend = Number(user.lifetimeSpend);
  const rules = await getActiveObPointsRules();
  const info = getTierInfo(lifetimeSpend, rules);
  const options = getRedemptionOptions(info.tier, balance, rules);

  return {
    balance,
    pendingPoints: held,
    ledgerBalance: ledgerSum,
    returnWindowDays: rules.returnWindowDays,
    rules,
    ...info,
    options,
  };
}

export async function earnPoints(
  userId: string,
  orderId: string,
  orderTotal: number,
): Promise<{ pointsEarned: number; tierUpgrade: { upgrades: boolean; from: OBTier; to: OBTier } }> {
  const existingEarn = await prisma.obPointsLedger.findFirst({
    where: { orderId, type: 'earn' },
    select: { points: true },
  });
  if (existingEarn) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const rules = await getActiveObPointsRules();
    const upgrade = wouldUpgradeTier(Number(user.lifetimeSpend), 0, rules);
    return { pointsEarned: existingEarn.points, tierUpgrade: upgrade };
  }

  const rules = await getActiveObPointsRules();
  const points = calculatePointsEarned(orderTotal, rules);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const upgrade = wouldUpgradeTier(Number(user.lifetimeSpend), orderTotal, rules);

  if (points > 0) {
    await prisma.obPointsLedger.create({
      data: {
        userId,
        type: 'earn',
        points,
        orderId,
        note: `Earned from order ${orderId}`,
      },
    });
  }

  await prisma.user.update({
    where: { id: userId },
    data: { lifetimeSpend: { increment: orderTotal } },
  });

  return { pointsEarned: points, tierUpgrade: upgrade };
}

export async function reversePointsForOrder(
  orderId: string,
  opts?: { refundAmount?: number; reason?: string },
): Promise<{
  alreadyReversed: boolean;
  clawedBack: number;
  restored: number;
  lifetimeSpendReversed: number;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      userId: true,
      total: true,
      obPointsUsed: true,
    },
  });
  if (!order) {
    throw Object.assign(new Error('Order not found for OB reverse'), { status: 404 });
  }

  const existingClawback = await prisma.obPointsLedger.findFirst({
    where: { orderId, note: { startsWith: CLAWBACK_NOTE_PREFIX } },
    select: { id: true },
  });
  if (existingClawback) {
    return { alreadyReversed: true, clawedBack: 0, restored: 0, lifetimeSpendReversed: 0 };
  }

  const earnAgg = await prisma.obPointsLedger.aggregate({
    where: { orderId, type: 'earn' },
    _sum: { points: true },
  });
  const earnSum = earnAgg._sum.points ?? 0;
  const orderTotal = Number(order.total);
  const refundAmount = opts?.refundAmount != null ? Number(opts.refundAmount) : orderTotal;
  const ratio =
    orderTotal > 0 ? Math.min(1, Math.max(0, refundAmount / orderTotal)) : 1;
  const clawbackPoints = Math.round(earnSum * ratio);
  const restorePoints = Math.round((order.obPointsUsed || 0) * ratio);
  const lifetimeSpendReversed = Math.round(orderTotal * ratio * 100) / 100;

  if (clawbackPoints > 0) {
    await prisma.obPointsLedger.create({
      data: {
        userId: order.userId,
        type: 'adjust',
        points: -clawbackPoints,
        orderId,
        note: `${CLAWBACK_NOTE_PREFIX} reverse ${clawbackPoints} earned Bloom Points for order ${orderId}${opts?.reason ? ` (${opts.reason})` : ''}`,
      },
    });
  }

  if (restorePoints > 0) {
    await prisma.obPointsLedger.create({
      data: {
        userId: order.userId,
        type: 'adjust',
        points: restorePoints,
        orderId,
        note: `${RESTORE_NOTE_PREFIX} return ${restorePoints} redeemed Bloom Points for order ${orderId}`,
      },
    });
  }

  if (lifetimeSpendReversed > 0) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: order.userId },
      select: { lifetimeSpend: true },
    });
    const next = Math.max(0, Number(user.lifetimeSpend) - lifetimeSpendReversed);
    await prisma.user.update({
      where: { id: order.userId },
      data: { lifetimeSpend: next },
    });
  }


  return {
    alreadyReversed: false,
    clawedBack: clawbackPoints,
    restored: restorePoints,
    lifetimeSpendReversed,
  };
}

export async function redeemPoints(
  userId: string,
  pointsToRedeem: number,
): Promise<{ bdtValue: number; newBalance: number }> {
  const [balance, user, rules] = await Promise.all([
    getBalance(userId),
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    getActiveObPointsRules(),
  ]);
  const tier = getTier(Number(user.lifetimeSpend), rules);

  const result = validateRedemption(tier, balance, pointsToRedeem, rules);
  if (!result.valid) {
    throw Object.assign(new Error(result.error), { status: 400 });
  }

  await prisma.obPointsLedger.create({
    data: {
      userId,
      type: 'redeem',
      points: -pointsToRedeem,
      note: `Redeemed ${pointsToRedeem} Bloom Points for ${result.bdtValue} BDT`,
    },
  });

  return { bdtValue: result.bdtValue, newBalance: balance - pointsToRedeem };
}

export async function adminAdjustPoints(
  userId: string,
  points: number,
  note: string,
): Promise<number> {
  await prisma.obPointsLedger.create({
    data: { userId, type: 'adjust', points, note },
  });
  return await getBalance(userId);
}

export async function getLedger(userId: string, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const [entries, total] = await Promise.all([
    prisma.obPointsLedger.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.obPointsLedger.count({ where: { userId } }),
  ]);
  return { entries, total, page, limit };
}
