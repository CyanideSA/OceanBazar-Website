import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

import { getBalance, getLedger, adminAdjustPoints } from '../../services/obPointsService';
import { getTier, getRedemptionOptions, publicObPointsConfig, type ObPointsRules } from '../../utils/obPoints';
import { getActiveObPointsRules, saveObPointsRules } from '../../services/obPointsRulesStore';
import { routeParam } from '../../utils/params';

const router = Router();

function finiteAmount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

router.put('/adjust', async (req: Request, res: Response) => {
  const { userId, points, note } = req.body as { userId: string; points: number; note: string };
  if (!userId || !points || !note) { res.status(400).json({ error: 'userId, points, note required' }); return; }
  const newBalance = await adminAdjustPoints(userId, points, note);
  res.json({ message: 'Points adjusted', newBalance });
});

router.get('/rules', async (_req: Request, res: Response) => {
  const rules = await getActiveObPointsRules();
  res.json(publicObPointsConfig(rules));
});

router.put('/rules', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Partial<ObPointsRules>;
  const rules = await saveObPointsRules(body);
  res.json(publicObPointsConfig(rules));
});

router.get('/', async (req: Request, res: Response) => {
  const page = parseInt(String(req.query.page || '1'));
  const limit = 20;
  const rules = await getActiveObPointsRules();
  const users = await prisma.user.findMany({
    orderBy: { lifetimeSpend: 'desc' },
    skip: (page - 1) * limit,
    take: limit,
  });

  const withPoints = await Promise.all(
    users.map(async (u) => {
      const balance = await getBalance(u.id);
      const lifetimeSpend = finiteAmount(u.lifetimeSpend);
      const tier = getTier(lifetimeSpend, rules);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        lifetimeSpend,
        tier,
        balance,
        redemptionOptions: getRedemptionOptions(tier, balance, rules),
      };
    })
  );

  res.json({ users: withPoints, page, limit, rules });
});

router.get('/:userId', async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: routeParam(req.params.userId) } });
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }
  const rules = await getActiveObPointsRules();
  const balance = await getBalance(user.id);
  const tier = getTier(finiteAmount(user.lifetimeSpend), rules);
  const ledger = await getLedger(user.id);
  res.json({
    user,
    balance,
    tier,
    redemptionOptions: getRedemptionOptions(tier, balance, rules),
    ledger,
    rules,
  });
});

export default router;
