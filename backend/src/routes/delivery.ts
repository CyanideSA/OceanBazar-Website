import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { optionalAuth, requireAuth } from '../middleware/auth';
import { routeParam } from '../utils/params';
import {
  getAreas,
  getPickupStores,
  getPickupStoreDetails,
  calculateParcelCharge,
} from '../services/redxService';
import {
  estimateCartWeightKg,
  getCachedPathaoAreas,
  getCachedPathaoCities,
  getCachedPathaoZones,
  isSteadfastLiveConfigured,
  quotePathaoDelivery,
  resolvePathaoGeoByText,
} from '../services/deliveryQuoteService';
import * as steadfastService from '../services/steadfastService';

const router = Router();

// ─── Steadfast Live Public Geo & Quote Endpoints (Primary Courier) ───────────

router.get('/steadfast/districts', async (_req: Request, res: Response) => {
  try {
    const cities = await getCachedPathaoCities();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      provider: isSteadfastLiveConfigured() ? 'steadfast' : 'fallback',
      districts: cities.map((c) => ({
        id: c.city_id,
        name: c.city_name,
        search_tags: c.search_tags || null,
      })),
      cities,
    });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load Steadfast districts', districts: [], cities: [] });
  }
});

router.get('/steadfast/police-stations/:districtId', async (req: Request, res: Response) => {
  try {
    const districtId = Number(routeParam(req.params.districtId));
    if (!Number.isFinite(districtId) || districtId <= 0) {
      res.status(400).json({ error: 'Valid districtId is required', policeStations: [], zones: [] });
      return;
    }
    const zones = await getCachedPathaoZones(districtId);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      provider: isSteadfastLiveConfigured() ? 'steadfast' : 'fallback',
      policeStations: zones.map((z) => ({
        id: z.zone_id,
        name: z.zone_name,
        district_id: districtId,
        search_tags: z.search_tags || null,
      })),
      zones,
    });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load Steadfast police stations', policeStations: [], zones: [] });
  }
});

router.get('/steadfast/police-stations', async (_req: Request, res: Response) => {
  try {
    const districts = isSteadfastLiveConfigured()
      ? await steadfastService.getPoliceStations()
      : [];
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ provider: 'steadfast', districts });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load Steadfast police stations', districts: [] });
  }
});

// ─── Unified Courier Public Geo Lookups (Steadfast-first, Pathao-compatible) ─

router.get('/pathao/cities', async (_req: Request, res: Response) => {
  try {
    const cities = await getCachedPathaoCities();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ provider: isSteadfastLiveConfigured() ? 'steadfast' : 'pathao', cities });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load courier cities', cities: [] });
  }
});

router.get('/pathao/zones/:cityId', async (req: Request, res: Response) => {
  try {
    const cityId = Number(routeParam(req.params.cityId));
    if (!Number.isFinite(cityId) || cityId <= 0) {
      res.status(400).json({ error: 'Valid cityId is required', zones: [] });
      return;
    }
    const zones = await getCachedPathaoZones(cityId);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ zones });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load courier zones', zones: [] });
  }
});

router.get('/pathao/areas/:zoneId', async (req: Request, res: Response) => {
  try {
    const zoneId = Number(routeParam(req.params.zoneId));
    if (!Number.isFinite(zoneId) || zoneId <= 0) {
      res.status(400).json({ error: 'Valid zoneId is required', areas: [] });
      return;
    }
    const areas = await getCachedPathaoAreas(zoneId);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ areas });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load courier areas', areas: [] });
  }
});

/**
 * POST /api/delivery/pathao/quote — Live Courier API delivery fee quote.
 * Works for BOTH logged-in AND guest checkout on Web & Mobile:
 *  - Accepts shippingAddressId (logged-in saved address; auto-resolves city/district if IDs missing)
 *  - OR pathaoCityId + pathaoZoneId (verified Pathao selection)
 *  - OR city + district (+ optional area) free-text auto-verification against Pathao catalog.
 */
const handleDeliveryQuote = async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      shippingAddressId?: number | string;
      pathaoCityId?: number | string;
      pathaoZoneId?: number | string;
      districtId?: number | string;
      policeStationId?: number | string;
      city?: string;
      district?: string;
      area?: string;
      itemCount?: number | string;
      weightKg?: number | string;
    };

    const itemCount = Math.max(1, Number(body.itemCount) || 1);
    const weightKg = Number(body.weightKg) > 0 ? Number(body.weightKg) : estimateCartWeightKg(itemCount);

    let pathaoCityId = Number(body.districtId ?? body.pathaoCityId) || 0;
    let pathaoZoneId = Number(body.policeStationId ?? body.pathaoZoneId) || 0;
    let pathaoCityName = String(body.city || '').trim();
    let pathaoZoneName = String(body.district || '').trim();
    let areaName = String(body.area || '').trim();

    const shippingAddressId = Number(body.shippingAddressId);
    if (Number.isFinite(shippingAddressId) && shippingAddressId > 0) {
      if (!req.user?.userId) {
        res.status(401).json({ error: 'Sign in required to quote a saved address' });
        return;
      }
      const address = await prisma.savedAddress.findFirst({
        where: { id: shippingAddressId, userId: req.user.userId },
      });
      if (!address) {
        res.status(404).json({ error: 'Address not found' });
        return;
      }
      pathaoCityId = Number((address as any).pathaoCityId) || 0;
      pathaoZoneId = Number((address as any).pathaoZoneId) || 0;
      pathaoCityName = String((address as any).pathaoCityName || address.city || '').trim();
      pathaoZoneName = String((address as any).pathaoZoneName || address.district || '').trim();
      areaName = String((address as any).pathaoAreaName || '').trim();

      if ((!pathaoCityId || !pathaoZoneId) && (pathaoCityName || pathaoZoneName)) {
        const resolved = await resolvePathaoGeoByText(pathaoCityName, pathaoZoneName, areaName).catch(() => null);
        if (resolved) {
          pathaoCityId = resolved.pathaoCityId;
          pathaoZoneId = resolved.pathaoZoneId;
          pathaoCityName = resolved.pathaoCityName;
          pathaoZoneName = resolved.pathaoZoneName;
          prisma.savedAddress
            .update({
              where: { id: address.id },
              data: { pathaoCityId, pathaoZoneId, pathaoCityName, pathaoZoneName },
            })
            .catch(() => {});
        }
      }
    }

    if ((!pathaoCityId || !pathaoZoneId) && (pathaoCityName || pathaoZoneName)) {
      const resolved = await resolvePathaoGeoByText(pathaoCityName, pathaoZoneName, areaName).catch(() => null);
      if (resolved) {
        pathaoCityId = resolved.pathaoCityId;
        pathaoZoneId = resolved.pathaoZoneId;
        pathaoCityName = resolved.pathaoCityName;
        pathaoZoneName = resolved.pathaoZoneName;
      }
    }

    if (!pathaoCityId || !pathaoZoneId) {
      res.status(400).json({
        error: 'Please select a verified District and Police Station / Thana to calculate your live delivery charge.',
      });
      return;
    }

    const quote = await quotePathaoDelivery({
      pathaoCityId,
      pathaoZoneId,
      cityName: pathaoCityName,
      zoneName: pathaoZoneName,
      itemWeightKg: weightKg,
    });

    res.json({
      quote: {
        price: quote.price,
        provider: quote.provider,
        providerLabel: quote.providerLabel,
        tariffSource: quote.tariffSource,
        zoneType: quote.zoneType,
        estimatedDays: quote.estimatedDays || '1–3 days',
        discount: quote.discount || 0,
        weightKg: quote.weightKg,
        verified: true,
        pathaoCityId,
        pathaoZoneId,
        districtId: pathaoCityId,
        policeStationId: pathaoZoneId,
        pathaoCityName,
        pathaoZoneName,
      },
    });
  } catch (err: any) {
    console.error('[delivery/quote]', err?.message || err);
    res.status(502).json({ error: err?.message || 'Could not load live courier delivery charge' });
  }
};

router.post('/steadfast/quote', optionalAuth, handleDeliveryQuote);
router.post('/pathao/quote', optionalAuth, handleDeliveryQuote);

// ─── RedX Area Lookup (public) ────────────────────────────────────────────────

router.get('/redx/areas', async (req: Request, res: Response) => {
  try {
    const areas = await getAreas({
      postCode: req.query.post_code ? Number(req.query.post_code) : undefined,
      districtName: req.query.district_name as string | undefined,
    });
    res.json({ areas });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load RedX areas', areas: [] });
  }
});

router.get('/redx/charge', async (req: Request, res: Response) => {
  try {
    const { delivery_area_id, pickup_area_id, cash_collection_amount, weight } = req.query;
    if (!delivery_area_id || !pickup_area_id || !cash_collection_amount || !weight) {
      res.status(400).json({ error: 'delivery_area_id, pickup_area_id, cash_collection_amount, weight required' });
      return;
    }
    const result = await calculateParcelCharge({
      delivery_area_id: Number(delivery_area_id),
      pickup_area_id: Number(pickup_area_id),
      cash_collection_amount: Number(cash_collection_amount),
      weight: Number(weight),
    });
    if (!result) {
      res.status(502).json({ error: 'Could not calculate charge' });
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not calculate RedX charge' });
  }
});

router.get('/redx/pickup-stores', async (_req: Request, res: Response) => {
  try {
    const stores = await getPickupStores();
    res.json({ pickup_stores: stores });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load pickup stores', pickup_stores: [] });
  }
});

router.get('/redx/pickup-stores/:id', async (req: Request, res: Response) => {
  try {
    const store = await getPickupStoreDetails(Number(routeParam(req.params.id)));
    if (!store) {
      res.status(404).json({ error: 'Pickup store not found' });
      return;
    }
    res.json({ pickup_store: store });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not load pickup store' });
  }
});

// GET /api/delivery/track/:trackingNumber
router.get('/track/:trackingNumber', async (req: Request, res: Response) => {
  try {
    const shipment = await prisma.shipment.findFirst({
      where: { trackingNumber: routeParam(req.params.trackingNumber).toUpperCase() },
      include: { order: { select: { orderNumber: true, status: true, userId: true } } },
    });
    if (!shipment) {
      res.status(404).json({ error: 'Tracking number not found' });
      return;
    }
    res.json({ shipment });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to look up shipment' });
  }
});

// GET /api/delivery/carriers — list supported BD carriers
router.get('/carriers', (_req, res: Response) => {
  res.json({
    carriers: [
      { id: 'pathao', name: 'Pathao Courier', website: 'https://pathao.com' },
      { id: 'steadfast', name: 'Steadfast Courier', website: 'https://steadfast.com.bd' },
      { id: 'redx', name: 'RedX', website: 'https://redx.com.bd' },
      { id: 'paperfly', name: 'Paperfly', website: 'https://paperfly.com.bd' },
    ],
  });
});

// POST /api/delivery/webhook/:carrier — carrier webhook for status updates
router.post('/webhook/:carrier', async (req: Request, res: Response) => {
  try {
    const carrier = routeParam(req.params.carrier);
    const { trackingNumber, status, location, timestamp } = req.body as {
      trackingNumber: string;
      status: string;
      location?: string;
      timestamp?: string;
    };

    const shipment = await prisma.shipment.findFirst({
      where: { trackingNumber: (trackingNumber ?? '').toUpperCase(), carrier },
    });

    if (shipment) {
      const events = Array.isArray(shipment.events) ? shipment.events : [];
      const newEvent = { status, location, timestamp: timestamp ?? new Date().toISOString() };

      await prisma.shipment.update({
        where: { id: shipment.id },
        data: {
          status: mapCarrierStatus(status),
          events: [...(events as object[]), newEvent],
          updatedAt: new Date(),
        },
      });

      if (status === 'delivered') {
        await prisma.order.update({
          where: { id: shipment.orderId },
          data: { status: 'delivered' },
        });
        await prisma.orderTimeline.create({
          data: {
            orderId: shipment.orderId,
            status: 'delivered',
            note: `Delivered via ${carrier}`,
            actorType: 'system',
          },
        });
      }
    }

    res.status(200).json({ received: true });
  } catch (err: any) {
    console.error('[delivery/webhook]', err?.message || err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// ─── Customer-authenticated tracking ─────────────────────────────────────────

router.use(requireAuth);

router.get('/my-shipments', async (req: Request, res: Response) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.userId },
      select: { id: true, orderNumber: true, shipments: true },
    });
    res.json({ orders });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load shipments' });
  }
});

function mapCarrierStatus(s: string): 'pending' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'returned' {
  const map: Record<string, 'pending' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'returned'> = {
    picked_up: 'picked_up',
    in_transit: 'in_transit',
    out_for_delivery: 'out_for_delivery',
    delivered: 'delivered',
    returned: 'returned',
  };
  return map[s] ?? 'in_transit';
}

export default router;
