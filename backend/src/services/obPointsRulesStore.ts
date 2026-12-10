import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  DEFAULT_OB_POINTS_RULES,
  mergeObPointsRules,
  type ObPointsRules,
} from '../utils/obPoints';

let cache: { at: number; rules: ObPointsRules } | null = null;
const TTL_MS = 5_000;

export function invalidateObPointsRulesCache() {
  cache = null;
}

export async function getActiveObPointsRules(): Promise<ObPointsRules> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.rules;
  try {
    const row = await prisma.site_settings.findFirst({
      where: { id: 'default' },
      select: { ob_points_rules: true },
    });
    const rules = mergeObPointsRules((row?.ob_points_rules ?? null) as Partial<ObPointsRules> | null);
    cache = { at: now, rules };
    return rules;
  } catch {
    return DEFAULT_OB_POINTS_RULES;
  }
}

export async function saveObPointsRules(input: Partial<ObPointsRules>): Promise<ObPointsRules> {
  const rules = mergeObPointsRules(input);
  const json = rules as unknown as Prisma.InputJsonValue;
  await prisma.site_settings.upsert({
    where: { id: 'default' },
    create: { id: 'default', ob_points_rules: json },
    update: { ob_points_rules: json },
  });
  invalidateObPointsRulesCache();
  return rules;
}
