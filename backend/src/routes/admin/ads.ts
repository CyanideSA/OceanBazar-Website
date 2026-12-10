import { Router, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth';
import { routeParam } from '../../utils/params';
import {
  adReport,
  adsOverview,
  campaignReport,
  catalogHealth,
  createAdsCampaign,
  deleteAdUnit,
  deleteAdsCampaign,
  listAdsCampaigns,
  listCampaignAds,
  patchAdUnit,
  patchAdsCampaign,
  runCatalogSync,
  trackingHealth,
} from '../../services/adsAdminService';

const router = Router();

router.get('/overview', async (_req: Request, res: Response) => {
  try {
    res.json(await adsOverview());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'overview_failed' });
  }
});

router.get('/campaigns', async (req: Request, res: Response) => {
  try {
    const campaigns = await listAdsCampaigns({
      platform: typeof req.query.platform === 'string' ? req.query.platform : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    res.json({ count: campaigns.length, campaigns });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'list_failed' });
  }
});

router.post('/campaigns', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const result = await createAdsCampaign({
      name: req.body?.name,
      platform: req.body?.platform,
      template: req.body?.template,
      budget: req.body?.budget != null ? Number(req.body.budget) : undefined,
      flashSaleId: req.body?.flashSaleId || req.body?.flash_sale_id,
      landingUrl: req.body?.landingUrl || req.body?.landing_url,
      createdBy: String((req as { admin?: { adminId?: string } }).admin?.adminId || 'admin'),
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'create_failed' });
  }
});

router.patch('/campaigns/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    res.json(await patchAdsCampaign(routeParam(req.params.id), {
      name: req.body?.name,
      budget: req.body?.budget != null ? Number(req.body.budget) : undefined,
      status: req.body?.status,
    }));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'patch_failed' });
  }
});

router.delete('/campaigns/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    res.json(await deleteAdsCampaign(routeParam(req.params.id)));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'delete_failed' });
  }
});

router.get('/campaigns/:id/ads', async (req: Request, res: Response) => {
  try {
    res.json(await listCampaignAds(routeParam(req.params.id)));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'ads_list_failed' });
  }
});

router.get('/campaigns/:id/report', async (req: Request, res: Response) => {
  try {
    const preset = typeof req.query.datePreset === 'string' ? req.query.datePreset : undefined;
    res.json(await campaignReport(routeParam(req.params.id), preset));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'report_failed' });
  }
});

router.patch('/ads/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    res.json(await patchAdUnit(routeParam(req.params.id), String(req.body?.status || 'paused')));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'ad_patch_failed' });
  }
});

router.delete('/ads/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    res.json(await deleteAdUnit(routeParam(req.params.id)));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'ad_delete_failed' });
  }
});

router.get('/ads/:id/report', async (req: Request, res: Response) => {
  try {
    const preset = typeof req.query.datePreset === 'string' ? req.query.datePreset : undefined;
    res.json(await adReport(routeParam(req.params.id), preset));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'ad_report_failed' });
  }
});

router.post('/catalog/sync', requireRole('super_admin', 'admin', 'staff'), async (_req: Request, res: Response) => {
  try {
    const result = await runCatalogSync();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'sync_failed' });
  }
});

router.get('/catalog', async (_req: Request, res: Response) => {
  try {
    res.json(await catalogHealth());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'catalog_failed' });
  }
});

router.get('/tracking', async (_req: Request, res: Response) => {
  try {
    res.json(await trackingHealth());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'tracking_failed' });
  }
});

export default router;
