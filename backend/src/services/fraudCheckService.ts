import { prisma } from '../lib/prisma';
import { getRedisClient } from '../cache/redisClient';
import { getFraudScore, isSteadfastConfigured, normalizeSteadfastPhone } from './steadfastService';
import { getGrowthOpsConfig } from './growthOpsConfigService';

export type FraudVerdict = 'safe' | 'caution' | 'risky';

export interface PhoneFraudReport {
  phone: string;
  normalized: string;
  blocked: boolean;
  blockReason: string | null;
  steadfast: {
    available: boolean;
    totalParcels: number;
    delivered: number;
    cancelled: number;
    successRate: number | null;
    raw?: unknown;
  };
  internal: {
    totalOrders: number;
    delivered: number;
    cancelled: number;
    returned: number;
    lifetimeSpend: number;
  };
  combined: {
    totalParcels: number;
    delivered: number;
    cancelled: number;
    successRate: number | null;
    cancelRate: number | null;
    verdict: FraudVerdict;
    label: string;
  };
  cached: boolean;
  checkedAt: string;
}

const FRAUD_CACHE_TTL_SEC = 24 * 60 * 60; // 24 hours

export function normalizeBdPhone11(raw: unknown): string {
  return normalizeSteadfastPhone(raw);
}

function parseSteadfastFraudPayload(raw: any): {
  totalParcels: number;
  delivered: number;
  cancelled: number;
  successRate: number | null;
} {
  if (!raw || typeof raw !== 'object') {
    return { totalParcels: 0, delivered: 0, cancelled: 0, successRate: null };
  }
  const src = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  const delivered = Number(
    src.total_delivered ?? src.delivered ?? src.success_count ?? src.successful ?? 0,
  ) || 0;
  const cancelled = Number(
    src.total_cancelled ?? src.cancelled ?? src.cancel_count ?? src.returned ?? 0,
  ) || 0;
  const totalParcels =
    Number(src.total_parcels ?? src.total ?? src.total_orders ?? 0) || delivered + cancelled;
  const explicitRate =
    src.success_rate != null
      ? Number(src.success_rate)
      : src.score != null && Number(src.score) <= 100
        ? Number(src.score)
        : null;
  const successRate =
    totalParcels > 0
      ? Math.round((delivered / totalParcels) * 100)
      : explicitRate != null && Number.isFinite(explicitRate)
        ? Math.round(explicitRate)
        : null;
  return { totalParcels, delivered, cancelled, successRate };
}

export async function checkPhoneFraud(
  rawPhone: string,
  opts?: { forceRefresh?: boolean },
): Promise<PhoneFraudReport> {
  const normalized = normalizeBdPhone11(rawPhone);
  const cacheKey = `fraud:phone:v1:${normalized}`;

  // Always check blocked status live (never stale-cached)
  const blockedRow = normalized
    ? await prisma.blockedPhone.findFirst({ where: { phone: normalized, active: true } }).catch(() => null)
    : null;

  if (!opts?.forceRefresh && normalized.length === 11) {
    try {
      const redis = await getRedisClient();
      const cached = await redis.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as PhoneFraudReport;
        parsed.blocked = Boolean(blockedRow);
        parsed.blockReason = blockedRow?.reason || null;
        if (parsed.blocked) {
          parsed.combined.verdict = 'risky';
          parsed.combined.label = 'Blocked Number';
        }
        parsed.cached = true;
        return parsed;
      }
    } catch { /* non-fatal */ }
  }

  // 1. Internal Blooming Buy order history by phone
  const phoneVariants = [...new Set([rawPhone.trim(), normalized, `+88${normalized}`, `88${normalized}`].filter(Boolean))];
  const internalOrders = phoneVariants.length
    ? await prisma.order.findMany({
        where: {
          deletedAt: null,
          user: { phone: { in: phoneVariants } },
        },
        select: { status: true, total: true },
      }).catch(() => [])
    : [];

  let intDelivered = 0;
  let intCancelled = 0;
  let intReturned = 0;
  let lifetimeSpend = 0;
  for (const o of internalOrders) {
    const s = String(o.status || '').toLowerCase();
    if (s === 'delivered') {
      intDelivered += 1;
      lifetimeSpend += Number(o.total || 0);
    } else if (s === 'cancelled') {
      intCancelled += 1;
    } else if (s === 'returned') {
      intReturned += 1;
    }
  }

  // 2. Live Steadfast Packzy fraud score
  let sf = { available: false, totalParcels: 0, delivered: 0, cancelled: 0, successRate: null as number | null, raw: undefined as unknown };
  if (normalized.length === 11 && isSteadfastConfigured()) {
    try {
      const rawSf = await getFraudScore(normalized);
      const parsed = parseSteadfastFraudPayload(rawSf);
      sf = { available: true, ...parsed, raw: rawSf };
    } catch (err) {
      console.warn('[fraudCheck] Steadfast score error:', (err as Error)?.message);
    }
  }

  // 3. Combine Steadfast + Internal history
  const totalDelivered = sf.delivered + intDelivered;
  const totalCancelled = sf.cancelled + intCancelled + intReturned;
  const totalParcels = Math.max(sf.totalParcels + intDelivered + intCancelled + intReturned, totalDelivered + totalCancelled);
  const successRate = totalParcels > 0 ? Math.round((totalDelivered / totalParcels) * 100) : sf.successRate;
  const cancelRate = successRate != null ? Math.max(0, 100 - successRate) : null;

  let verdict: FraudVerdict = 'caution';
  let label = 'New / Unverified';
  if (blockedRow) {
    verdict = 'risky';
    label = 'Blocked Number';
  } else if (totalParcels === 0 && successRate == null) {
    verdict = 'caution';
    label = 'New Customer';
  } else if ((successRate ?? 0) >= 80) {
    verdict = 'safe';
    label = `${successRate}% Success`;
  } else if ((successRate ?? 0) >= 50) {
    verdict = 'caution';
    label = `${successRate}% Success · Caution`;
  } else {
    verdict = 'risky';
    label = `${cancelRate ?? 100}% Cancel · High Risk`;
  }

  const report: PhoneFraudReport = {
    phone: rawPhone,
    normalized,
    blocked: Boolean(blockedRow),
    blockReason: blockedRow?.reason || null,
    steadfast: sf,
    internal: {
      totalOrders: internalOrders.length,
      delivered: intDelivered,
      cancelled: intCancelled,
      returned: intReturned,
      lifetimeSpend,
    },
    combined: {
      totalParcels,
      delivered: totalDelivered,
      cancelled: totalCancelled,
      successRate,
      cancelRate,
      verdict,
      label,
    },
    cached: false,
    checkedAt: new Date().toISOString(),
  };

  if (normalized.length === 11) {
    try {
      const redis = await getRedisClient();
      await redis.setEx(cacheKey, FRAUD_CACHE_TTL_SEC, JSON.stringify(report));
    } catch { /* non-fatal */ }
  }

  return report;
}

/**
 * Fake Order Protection Guard — enforced on customer & landing-page order creation.
 * Checks blocked_phones table + Redis hourly order cap per Phone & per IP.
 */
export async function checkOrderSpamGuard(opts: {
  phone?: string | null;
  ip?: string | null;
  incrementOnPass?: boolean;
}): Promise<{ allowed: boolean; reason?: string; code?: string }> {
  const cfg = await getGrowthOpsConfig();
  const normalized = opts.phone ? normalizeBdPhone11(opts.phone) : '';

  if (normalized) {
    const blocked = await prisma.blockedPhone
      .findFirst({ where: { phone: normalized, active: true } })
      .catch(() => null);
    if (blocked) {
      return {
        allowed: false,
        code: 'PHONE_BLOCKED',
        reason: 'Unable to place order with this phone number. Please contact Blooming Buy support.',
      };
    }
  }

  if (!cfg.fraud.enabled) return { allowed: true };

  try {
    const redis = await getRedisClient();
    const hourWindowSec = 3600;

    if (normalized) {
      const pKey = `ordercap:phone:${normalized}`;
      const cur = Number((await redis.get(pKey)) || 0);
      if (cur >= cfg.fraud.hourlyPhoneCap) {
        return {
          allowed: false,
          code: 'PHONE_RATE_LIMIT',
          reason: `Too many orders from this phone number within an hour (limit: ${cfg.fraud.hourlyPhoneCap}/hr). Please try again later or contact support.`,
        };
      }
      if (opts.incrementOnPass) {
        const nextVal = await redis.incr(pKey);
        if (nextVal === 1) await redis.expire(pKey, hourWindowSec);
      }
    }

    const cleanIp = String(opts.ip || '').split(',')[0].trim();
    if (cleanIp && cleanIp !== '127.0.0.1' && cleanIp !== '::1') {
      const ipKey = `ordercap:ip:${cleanIp}`;
      const curIp = Number((await redis.get(ipKey)) || 0);
      if (curIp >= cfg.fraud.hourlyIpCap) {
        return {
          allowed: false,
          code: 'IP_RATE_LIMIT',
          reason: 'Order limit reached from this network. Please wait a bit before ordering again.',
        };
      }
      if (opts.incrementOnPass) {
        const nextIp = await redis.incr(ipKey);
        if (nextIp === 1) await redis.expire(ipKey, hourWindowSec);
      }
    }
  } catch { /* Redis unavailable — fail open so real customers aren't blocked */ }

  return { allowed: true };
}
