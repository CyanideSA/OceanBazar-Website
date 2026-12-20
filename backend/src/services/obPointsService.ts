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
 * Earned points stay non-redeemable until the return window ends
 * (7 days after delivery) and there is no open return / refund.
 * Returns the sum of immature earn points (for pendingPoints display).
 */
export async function getHeldEarnPoints(userId: string, now: Date = new Date()): Promise<number> {
  const earns = await prisma.obPointsLedger.findMany({
    where: { userId, type: 'earn', orderId: { not: null } },
    select: { points: true, orderId: true },
  });
  if (!earns.length) return 0;

  const rules = await getActiveObPointsRules();
  const matureIds = await getMatureOrderIds(
    [...new Set(earns.map((e) => e.orderId!).filter(Boolean))],
    now,
    rules.returnWindowDays,
  );
  let held = 0;
  for (const earn of earns) {
    if (!matureIds.has(earn.orderId!)) held += earn.points;
  }
  return held;
}

async function getMatureOrderIds(
  orderIds: string[],
  now: Date = new Date(),
  returnWindowDays = RETURN_WINDOW_DAYS,
): Promise<Set<string>> {
  if (!orderIds.length) return new Set();

  const [orders, deliveredEvents, openReturns] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, status: true, paymentStatus: true, updatedAt: true },
    }),
    prisma.orderTimeline.findMany({
      where: { orderId: { in: orderIds }, status: 'delivered' },
      orderBy: { createdAt: 'asc' },
      select: { orderId: true, createdAt: true },
    }),
    prisma.return_requests.findMany({
      where: { order_id: { in: orderIds }, status: { in: OPEN_RETURN_STATUSES } },
      select: { order_id: true },
    }),
  ]);

  const deliveredAt = new Map<string, Date>();
  for (const ev of deliveredEvents) {
    if (!deliveredAt.has(ev.orderId)) deliveredAt.set(ev.orderId, ev.createdAt);
  }
  const openReturnOrders = new Set(openReturns.map((r) => r.order_id));
  const windowMs = returnWindowDays * 24 * 60 * 60 * 1000;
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
    if (order.status !== 'delivered') continue;
    const delivered = deliveredAt.get(order.id) ?? order.updatedAt;
    if (now.getTime() - delivered.getTime() >= windowMs) {
      mature.add(order.id);
    }
  }
  return mature;
}

/**
 * Redeemable balance:
 * - All non-earn ledger rows count immediately (redeem / adjust / expire)
 * - Earn rows count only after the return window matures
 * This avoids double-counting clawback adjusts against immature earns.
 */
export async function getBalance(userId: string): Promise<number> {
  const entries = await prisma.obPointsLedger.findMany({
    where: { userId },
    select: { type: true, points: true, orderId: true },
  });
  const earnOrderIds = [
    ...new Set(
      entries
        .filter((e) => e.type === 'earn' && e.orderId)
        .map((e) => e.orderId!),
    ),
  ];
  const rules = await getActiveObPointsRules();
  const matureIds = await getMatureOrderIds(earnOrderIds, new Date(), rules.returnWindowDays);
  let balance = 0;
  let held = 0;
  let ledgerSum = 0;
  for (const e of entries) {
    ledgerSum += e.points;
    if (e.type !== 'earn') {
      balance += e.points;
      continue;
    }
    if (!e.orderId || matureIds.has(e.orderId)) {
      balance += e.points;
    } else {
      held += e.points;
    }
  }
  balance = Math.max(0, balance);
  return balance;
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
