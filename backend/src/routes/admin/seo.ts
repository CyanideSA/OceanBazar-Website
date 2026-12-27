import { Router, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth';
import { aiGenerationLimiter } from '../../middleware/rateLimiter';
import {
  getOverview,
  listSeo,
  getSeo,
  upsertSeo,
  generateForEntity,
  bulkGenerate,
  buildInternalLinks,
  type SeoEntityType,
} from '../../services/seoService';
import { getGrowthOpsConfig, saveGrowthOpsConfig } from '../../services/growthOpsConfigService';
import { pingAllPriorityUrls, submitIndexNowUrls } from '../../services/indexNowService';

const router = Router();

const VALID_TYPES: SeoEntityType[] = ['product', 'category', 'brand', 'page'];

function isValidType(t: unknown): t is SeoEntityType {
  return typeof t === 'string' && (VALID_TYPES as string[]).includes(t);
}

/** GET /api/admin/seo/overview */
router.get('/overview', async (_req: Request, res: Response) => {
  try {
    res.json(await getOverview());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load SEO overview' });
  }
});

/** GET /api/admin/seo/metadata?entityType=&limit=&offset= */
router.get('/metadata', async (req: Request, res: Response) => {
  try {
    const result = await listSeo({
      entityType: (req.query.entityType as string) || undefined,
      limit: req.query.limit ? parseInt(String(req.query.limit)) : undefined,
      offset: req.query.offset ? parseInt(String(req.query.offset)) : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load SEO metadata' });
  }
});

/** GET /api/admin/seo/metadata/:entityType/:entityId?locale= */
router.get('/metadata/:entityType/:entityId', async (req: Request, res: Response) => {
  const meta = await getSeo(String(req.params.entityType), String(req.params.entityId), (req.query.locale as string) || 'en');
  const links = await buildInternalLinks(req.params.entityType as SeoEntityType, String(req.params.entityId), (req.query.locale as string) || 'en');
  res.json({ meta, internalLinks: links });
});

/** POST /api/admin/seo/metadata — manual upsert */
router.post('/metadata', requireRole('super_admin', 'admin', 'staff'), async (req: Request, res: Response) => {
  const body = req.body || {};
  if (!isValidType(body.entityType) || !body.entityId) {
    res.status(400).json({ error: 'entityType (product|category|brand|page) and entityId are required' });
    return;
  }
  const saved = await upsertSeo(body);
  res.json({ meta: saved });
});

/** POST /api/admin/seo/generate — AI/heuristic generate for one entity */
router.post('/generate', aiGenerationLimiter, requireRole('super_admin', 'admin', 'staff'), async (req: Request, res: Response) => {
  const { entityType, entityId, locale, persist } = req.body || {};
  if (!isValidType(entityType) || !entityId) {
    res.status(400).json({ error: 'entityType and entityId are required' });
    return;
  }
  try {
    const meta = await generateForEntity(entityType, String(entityId), locale || 'en', persist !== false);
    res.json({ meta });
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'generation_failed' });
  }
});

/** POST /api/admin/seo/bulk-generate — generate for many entities */
router.post('/bulk-generate', aiGenerationLimiter, requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const { entityType, ids, limit, locale } = req.body || {};
  if (!isValidType(entityType)) {
    res.status(400).json({ error: 'entityType is required' });
    return;
  }
  const result = await bulkGenerate(entityType, { ids, limit, locale });
  res.json(result);
});

/** GET /api/admin/seo/discovery-config — GSC, Bing Webmaster & IndexNow settings */
router.get('/discovery-config', async (_req: Request, res: Response) => {
  try {
    const cfg = await getGrowthOpsConfig();
    const site = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
    res.json({
      seo: cfg.seo,
      endpoints: {
        sitemapUrl: `${site}/sitemap.xml`,
        robotsUrl: `${site}/robots.txt`,
        llmsTxtUrl: `${site}/llms.txt`,
        llmsFullTxtUrl: `${site}/llms-full.txt`,
        indexNowKeyUrl: `${site}/indexnow-key.txt`,
        googleMerchantFeedUrl: `${site}/google-merchant.xml`,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load discovery settings' });
  }
});

/** PUT /api/admin/seo/discovery-config — save GSC, Bing msvalidate.01 & IndexNow settings */
router.put('/discovery-config', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const saved = await saveGrowthOpsConfig({
      seo: {
        googleSiteVerification: String(body.googleSiteVerification ?? '').trim(),
        bingSiteVerification: String(body.bingSiteVerification ?? '').trim(),
        indexNowKey: String(body.indexNowKey ?? '').trim(),
        indexNowEnabled: body.indexNowEnabled !== false,
      },
    });
    res.json({ seo: saved.seo });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to save discovery settings' });
  }
});

/** POST /api/admin/seo/indexnow/ping — instant Bing/Copilot/ChatGPT IndexNow ping */
router.post('/indexnow/ping', requireRole('super_admin', 'admin', 'staff'), async (req: Request, res: Response) => {
  try {
    const customUrls = Array.isArray(req.body?.urls) ? req.body.urls : null;
    const result = customUrls?.length ? await submitIndexNowUrls(customUrls) : await pingAllPriorityUrls();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'IndexNow ping failed' });
  }
});

/** POST /api/admin/seo/sitemap/ping — notify search engines + fire IndexNow */
router.post('/sitemap/ping', requireRole('super_admin', 'admin'), async (_req: Request, res: Response) => {
  const site = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
  const sitemapUrl = `${site}/sitemap.xml`;
  const indexNow = await pingAllPriorityUrls();
  res.json({
    sitemapUrl,
    indexNow,
    results: [
      { target: 'IndexNow (Bing, Microsoft Copilot, ChatGPT Search, Yandex)', ok: indexNow.ok, status: indexNow.status, submitted: indexNow.submitted },
    ],
  });
});

export default router;
