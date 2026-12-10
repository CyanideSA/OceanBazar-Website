import { Router, Request, Response } from 'express';
import { apiLimiter } from '../middleware/rateLimiter';
import { sendMetaCapiEvent } from '../services/meta/metaCapiService';
import { extractMetaAttributionFromRequest } from '../lib/metaAttribution';
import { trackEvent } from '../middleware/analytics';

const router = Router();

const ALLOWED = new Set(['AddToCart', 'InitiateCheckout', 'ViewContent', 'Search', 'PageView']);

router.post('/capi', apiLimiter, async (req: Request, res: Response) => {
  const eventName = String(req.body?.eventName || '');
  if (!ALLOWED.has(eventName)) {
    res.status(400).json({ error: 'unsupported_event' });
    return;
  }
  const attr = extractMetaAttributionFromRequest(req);
  const body = req.body || {};
  const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : undefined;
  const result = await sendMetaCapiEvent({
    eventName: eventName as 'AddToCart' | 'InitiateCheckout' | 'ViewContent' | 'Search' | 'PageView',
    eventId,
    eventSourceUrl: typeof body.eventSourceUrl === 'string' ? body.eventSourceUrl : undefined,
    value: body.value != null ? Number(body.value) : undefined,
    contentIds: Array.isArray(body.contentIds) ? body.contentIds.map(String) : undefined,
    contents: Array.isArray(body.contents) ? body.contents : undefined,
    numItems: body.numItems != null ? Number(body.numItems) : undefined,
    searchString: typeof body.searchString === 'string' ? body.searchString : undefined,
    customData: {
      utm_source: body.utm_source,
      utm_medium: body.utm_medium,
      utm_campaign: body.utm_campaign,
    },
    userData: {
      fbp: attr.fbp || (typeof body.fbp === 'string' ? body.fbp : undefined),
      fbc: attr.fbc || (typeof body.fbc === 'string' ? body.fbc : undefined),
      clientIp: attr.clientIp,
      userAgent: attr.userAgent,
      email: typeof body.email === 'string' ? body.email : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
    },
  });
  void trackEvent('page_view', { capi: eventName, eventId, ok: result.ok });
  res.json(result);
});

export default router;
