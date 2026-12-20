/**
 * Bloom Points System — pure logic, no DB.
 *
 * Default earning:  1 Bloom Point per 1 BDT of order value (floor)
 *
 * Tiers (by users.lifetime_spend):
 *   Bronze  <  10,000 BDT
 *   Silver  >= 10,000 BDT
 *   Gold    >= 50,000 BDT
 *
 * Cumulative slab redemption formula (the model stays; numeric inputs are admin-editable):
 *   Every `slabSize` Bloom Points forms one slab.
 *   Slab 1 = slabBaseValue BDT
 *   Slab N = slabBaseValue + (N-1)*slabIncrement BDT
 *   Partial slab (remainder < slabSize) earns proportional value.
 *
 * Points expire `pointsExpiryDays` after earning if unused.
 */

export type OBTier = 'Bronze' | 'Silver' | 'Gold';

export interface ObPointsRules {
  pointsPerBdt: number;
  slabSize: number;
  slabBaseValue: number;
  slabIncrement: number;
  minRedeemablePoints: number;
  pointsExpiryDays: number;
  returnWindowDays: number;
  silverSpend: number;
  goldSpend: number;
}

export interface RedemptionOption {
  points: number;
  bdtValue: number;
  canRedeem: boolean;
}

export interface RedemptionResult {
  valid: boolean;
  bdtValue: number;
  error?: string;
}

export interface TierInfo {
  tier: OBTier;
  lifetimeSpend: number;
  nextTier: OBTier | null;
  spendToNextTier: number;
  perks: string[];
}

export const DEFAULT_OB_POINTS_RULES: ObPointsRules = {
  pointsPerBdt: 1,
  slabSize: 10_000,
  slabBaseValue: 500,
  slabIncrement: 250,
  minRedeemablePoints: 1000,
  pointsExpiryDays: 365,
  returnWindowDays: 7,
  silverSpend: 10_000,
  goldSpend: 50_000,
};

/** @deprecated Use DEFAULT_OB_POINTS_RULES / getActiveObPointsRules() */
export const TIER_THRESHOLDS: Record<OBTier, number> = {
  Bronze: 0,
  Silver: DEFAULT_OB_POINTS_RULES.silverSpend,
  Gold: DEFAULT_OB_POINTS_RULES.goldSpend,
} as const;

export const SLAB_SIZE = DEFAULT_OB_POINTS_RULES.slabSize;
export const SLAB_BASE_VALUE = DEFAULT_OB_POINTS_RULES.slabBaseValue;
export const SLAB_INCREMENT = DEFAULT_OB_POINTS_RULES.slabIncrement;
export const POINTS_PER_BDT = DEFAULT_OB_POINTS_RULES.pointsPerBdt;
export const POINTS_EXPIRY_DAYS = DEFAULT_OB_POINTS_RULES.pointsExpiryDays;
export const RETURN_WINDOW_DAYS = DEFAULT_OB_POINTS_RULES.returnWindowDays;
export const MIN_REDEEMABLE_POINTS = DEFAULT_OB_POINTS_RULES.minRedeemablePoints;

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function mergeObPointsRules(partial?: Partial<ObPointsRules> | null): ObPointsRules {
  const d = DEFAULT_OB_POINTS_RULES;
  const src = partial && typeof partial === 'object' ? partial : {};
  const silverSpend = num(src.silverSpend, d.silverSpend, 1, 10_000_000);
  let goldSpend = num(src.goldSpend, d.goldSpend, 1, 50_000_000);
  if (goldSpend <= silverSpend) goldSpend = silverSpend + 1;
  return {
    pointsPerBdt: num(src.pointsPerBdt, d.pointsPerBdt, 0.01, 10),
    slabSize: Math.round(num(src.slabSize, d.slabSize, 100, 1_000_000)),
    slabBaseValue: Math.round(num(src.slabBaseValue, d.slabBaseValue, 0, 1_000_000)),
    slabIncrement: Math.round(num(src.slabIncrement, d.slabIncrement, 0, 1_000_000)),
    minRedeemablePoints: Math.round(num(src.minRedeemablePoints, d.minRedeemablePoints, 1, 1_000_000)),
    pointsExpiryDays: Math.round(num(src.pointsExpiryDays, d.pointsExpiryDays, 1, 3650)),
    returnWindowDays: Math.round(num(src.returnWindowDays, d.returnWindowDays, 0, 90)),
    silverSpend: Math.round(silverSpend),
    goldSpend: Math.round(goldSpend),
  };
}

function earnPerk(rules: ObPointsRules): string {
  const rate = rules.pointsPerBdt === 1
    ? '1 Bloom Point per 1 BDT'
    : `${rules.pointsPerBdt} Bloom Points per 1 BDT`;
  return `Earn ${rate}`;
}

function tierPerks(rules: ObPointsRules): Record<OBTier, string[]> {
  const earn = earnPerk(rules);
  return {
    Bronze: [earn, 'Cumulative slab redemption'],
    Silver: [earn, 'Cumulative slab redemption', 'Priority support'],
    Gold: [earn, 'Cumulative slab redemption', 'Priority support', 'Early access to deals', 'Free shipping + no service charge on 5000+ BDT'],
  };
}

export function getTier(lifetimeSpend: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): OBTier {
  if (lifetimeSpend >= rules.goldSpend) return 'Gold';
  if (lifetimeSpend >= rules.silverSpend) return 'Silver';
  return 'Bronze';
}

export function getTierInfo(lifetimeSpend: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): TierInfo {
  const tier = getTier(lifetimeSpend, rules);
  let nextTier: OBTier | null = null;
  let spendToNextTier = 0;

  if (tier === 'Bronze') {
    nextTier = 'Silver';
    spendToNextTier = Math.max(0, rules.silverSpend - lifetimeSpend);
  } else if (tier === 'Silver') {
    nextTier = 'Gold';
    spendToNextTier = Math.max(0, rules.goldSpend - lifetimeSpend);
  }

  return {
    tier,
    lifetimeSpend,
    nextTier,
    spendToNextTier,
    perks: tierPerks(rules)[tier],
  };
}

export function wouldUpgradeTier(
  currentLifetimeSpend: number,
  additionalSpend: number,
  rules: ObPointsRules = DEFAULT_OB_POINTS_RULES,
): { upgrades: boolean; from: OBTier; to: OBTier } {
  const from = getTier(currentLifetimeSpend, rules);
  const to = getTier(currentLifetimeSpend + additionalSpend, rules);
  return { upgrades: from !== to, from, to };
}

export function calculatePointsEarned(orderTotal: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): number {
  if (orderTotal <= 0) return 0;
  return Math.floor(orderTotal * rules.pointsPerBdt);
}

export function slabValue(slabIndex: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): number {
  return rules.slabBaseValue + (slabIndex - 1) * rules.slabIncrement;
}

export function calculateSlabRedemptionValue(points: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): number {
  if (points <= 0) return 0;
  const fullSlabs = Math.floor(points / rules.slabSize);
  const remainder = points % rules.slabSize;

  let total = 0;
  for (let i = 1; i <= fullSlabs; i++) {
    total += slabValue(i, rules);
  }

  if (remainder > 0) {
    const nextSlabFull = slabValue(fullSlabs + 1, rules);
    total += Math.round((remainder / rules.slabSize) * nextSlabFull);
  }

  return total;
}

export function redemptionPreviewExamples(rules: ObPointsRules = DEFAULT_OB_POINTS_RULES) {
  const amounts = [rules.slabSize, rules.slabSize * 2, rules.slabSize * 3];
  return amounts.map((points) => ({
    points,
    bdt: calculateSlabRedemptionValue(points, rules),
  }));
}

export function getRedemptionOptions(
  _tier: OBTier,
  balance: number,
  rules: ObPointsRules = DEFAULT_OB_POINTS_RULES,
): RedemptionOption[] {
  const amounts = [
    rules.slabSize,
    rules.slabSize * 2,
    rules.slabSize * 3,
    rules.slabSize * 5,
    rules.slabSize * 10,
  ];
  const options: RedemptionOption[] = [];

  for (const pts of amounts) {
    if (pts > balance * 2) break;
    options.push({
      points: pts,
      bdtValue: calculateSlabRedemptionValue(pts, rules),
      canRedeem: balance >= pts,
    });
  }

  if (balance >= rules.minRedeemablePoints && !options.some((o) => o.points === balance)) {
    options.push({
      points: balance,
      bdtValue: calculateSlabRedemptionValue(balance, rules),
      canRedeem: true,
    });
    options.sort((a, b) => a.points - b.points);
  }

  return options;
}

export function validateRedemption(
  _tier: OBTier,
  balance: number,
  pointsToRedeem: number,
  rules: ObPointsRules = DEFAULT_OB_POINTS_RULES,
): RedemptionResult {
  if (pointsToRedeem < rules.minRedeemablePoints) {
    return {
      valid: false,
      bdtValue: 0,
      error: `Minimum ${rules.minRedeemablePoints} Bloom Points required for redemption.`,
    };
  }
  if (balance < pointsToRedeem) {
    return {
      valid: false,
      bdtValue: 0,
      error: `Insufficient Bloom Points. Have ${balance}, need ${pointsToRedeem}.`,
    };
  }
  const bdtValue = calculateSlabRedemptionValue(pointsToRedeem, rules);
  return { valid: true, bdtValue };
}

export function bestRedemptionForOrder(
  tier: OBTier,
  balance: number,
  maxBdtDiscount: number,
  rules: ObPointsRules = DEFAULT_OB_POINTS_RULES,
): { points: number; bdtValue: number } | null {
  if (balance < rules.minRedeemablePoints) return null;

  let best: { points: number; bdtValue: number } | null = null;
  const step = rules.slabSize;
  for (let pts = step; pts <= balance; pts += step) {
    const val = calculateSlabRedemptionValue(pts, rules);
    if (val <= maxBdtDiscount) {
      best = { points: pts, bdtValue: val };
    } else {
      break;
    }
  }
  if (balance >= rules.minRedeemablePoints) {
    const fullVal = calculateSlabRedemptionValue(balance, rules);
    if (fullVal <= maxBdtDiscount) {
      if (!best || fullVal > best.bdtValue) {
        best = { points: balance, bdtValue: fullVal };
      }
    }
  }
  return best;
}

/** @deprecated Use calculateSlabRedemptionValue instead */
export function getRedemptionValue(_tier: OBTier, points: number, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): number | null {
  if (points < rules.minRedeemablePoints) return null;
  return calculateSlabRedemptionValue(points, rules);
}

export function pointsExpiryDate(earnedAt: Date, rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): Date {
  const d = new Date(earnedAt);
  d.setDate(d.getDate() + rules.pointsExpiryDays);
  return d;
}

export function isPointsExpired(earnedAt: Date, now: Date = new Date(), rules: ObPointsRules = DEFAULT_OB_POINTS_RULES): boolean {
  return now > pointsExpiryDate(earnedAt, rules);
}

export function publicObPointsConfig(rules: ObPointsRules = DEFAULT_OB_POINTS_RULES) {
  return {
    rules,
    tiers: [
      { name: 'Bronze' as const, minSpend: 0, maxSpend: rules.silverSpend - 1 },
      { name: 'Silver' as const, minSpend: rules.silverSpend, maxSpend: rules.goldSpend - 1 },
      { name: 'Gold' as const, minSpend: rules.goldSpend, maxSpend: null as number | null },
    ],
    redemptionFormula: {
      slabSize: rules.slabSize,
      baseValue: rules.slabBaseValue,
      increment: rules.slabIncrement,
      minRedeemable: rules.minRedeemablePoints,
      pointsPerBdt: rules.pointsPerBdt,
      examples: redemptionPreviewExamples(rules),
    },
    expiryDays: rules.pointsExpiryDays,
    returnWindowDays: rules.returnWindowDays,
  };
}
