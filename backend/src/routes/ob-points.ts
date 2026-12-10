import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { getBalance, getUserTierInfo, redeemPoints, getLedger } from '../services/obPointsService';
import { publicObPointsConfig } from '../utils/obPoints';
import { getActiveObPointsRules } from '../services/obPointsRulesStore';

const router = Router();

router.get('/tiers', async (_req, res: Response) => {
  const rules = await getActiveObPointsRules();
  res.json(publicObPointsConfig(rules));
});

router.use(requireAuth);

router.get('/balance', async (req: Request, res: Response) => {
  const info = await getUserTierInfo(req.user!.userId);
  res.json(info);
});

router.get('/ledger', async (req: Request, res: Response) => {
  const page = parseInt(String(req.query.page || '1'));
  const limit = parseInt(String(req.query.limit || '20'));
  const data = await getLedger(req.user!.userId, page, limit);
  res.json(data);
});

router.post('/redeem', async (req: Request, res: Response) => {
  const { points } = req.body as { points: number };
  if (!points) { res.status(400).json({ error: 'points required' }); return; }
  try {
    const result = await redeemPoints(req.user!.userId, Number(points));
    res.json(result);
  } catch (e: unknown) {
    const err = e as Error & { status?: number };
    res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
