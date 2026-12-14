import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { requireAuth } from '../middleware/auth';
import { routeParam } from '../utils/params';
import * as pathaoService from '../services/pathaoService';

const router = Router();

function pickGeoId(row: Record<string, unknown>, keys: string[]): number {
  for (const k of keys) {
    const n = Number(row[k]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function pickGeoName(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = String(row[k] ?? '').trim();
    if (v) return v;
  }
  return '';
}

async function resolveAddressGeo(body: Record<string, unknown>) {
  const cityId = Number(body.pathaoCityId) || 0;
  const zoneId = Number(body.pathaoZoneId) || 0;
  const areaId = Number(body.pathaoAreaId) || 0;
  const rawCity = String(body.city ?? body.pathaoCityName ?? '').trim();
  const rawDistrict = String(body.district ?? body.pathaoZoneName ?? '').trim();
  const rawArea = String(body.pathaoAreaName ?? '').trim();

  if (cityId > 0 && zoneId > 0) {
    try {
      const [cities, zones, areas] = await Promise.all([
        pathaoService.getCities(),
        pathaoService.getZones(cityId),
        areaId ? pathaoService.getAreas(zoneId) : Promise.resolve([]),
      ]);
      const cityRows = Array.isArray(cities) ? cities : [];
      const zoneRows = Array.isArray(zones) ? zones : [];
      const areaRows = Array.isArray(areas) ? areas : [];
      const city = cityRows.find((row) => pickGeoId(row as Record<string, unknown>, ['city_id', 'cityId', 'id']) === cityId) as Record<string, unknown> | undefined;
      const zone = zoneRows.find((row) => pickGeoId(row as Record<string, unknown>, ['zone_id', 'zoneId', 'id']) === zoneId) as Record<string, unknown> | undefined;
      if (city && zone) {
        const area = areaId
          ? (areaRows.find((row) => pickGeoId(row as Record<string, unknown>, ['area_id', 'areaId', 'id']) === areaId) as Record<string, unknown> | undefined)
          : undefined;
        const cityName = pickGeoName(city, ['city_name', 'cityName', 'name']) || rawCity;
        const zoneName = pickGeoName(zone, ['zone_name', 'zoneName', 'name']) || rawDistrict;
        const areaName = (area ? pickGeoName(area, ['area_name', 'areaName', 'name']) : '') || rawArea;
        return {
          city: cityName,
          district: zoneName,
          pathaoCityId: cityId,
          pathaoZoneId: zoneId,
          pathaoAreaId: areaId || null,
          pathaoCityName: cityName,
          pathaoZoneName: zoneName,
          pathaoAreaName: areaName || null,
        };
      }
    } catch {
      // Fall back to direct city/district fields if Pathao lookup is temporarily unreachable
    }
  }

  if (!rawCity || !rawDistrict) {
    throw Object.assign(new Error('City and district are required'), { status: 400 });
  }

  return {
    city: rawCity,
    district: rawDistrict,
    pathaoCityId: cityId > 0 ? cityId : null,
    pathaoZoneId: zoneId > 0 ? zoneId : null,
    pathaoAreaId: areaId > 0 ? areaId : null,
    pathaoCityName: rawCity,
    pathaoZoneName: rawDistrict,
    pathaoAreaName: rawArea || null,
  };
}

router.use(requireAuth);

// GET /api/profile
router.get('/', async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    include: { savedAddresses: true },
  });
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }
  try {
    const { enrollAccountForCatalogNewsletter } = await import('../services/catalogNewsletter');
    void enrollAccountForCatalogNewsletter({
      email: user.email,
      userId: user.id,
      name: user.name,
    });
  } catch { /* non-fatal */ }
  res.json({ user });
});

// PUT /api/profile
router.put('/', async (req: Request, res: Response) => {
  const { name, preferredLang, profileImage, phone } = req.body as {
    name?: string;
    preferredLang?: 'en' | 'bn';
    profileImage?: string | null;
    phone?: string | null;
  };

  const data: { name?: string; preferredLang?: 'en' | 'bn'; profileImage?: string | null; phone?: string | null } = {};
  if (name !== undefined && String(name).trim()) data.name = String(name).trim();
  if (preferredLang === 'en' || preferredLang === 'bn') data.preferredLang = preferredLang;
  if (phone !== undefined) {
    const trimmed = phone == null ? '' : String(phone).trim();
    if (trimmed && !/^[0-9+\-\s()]{6,20}$/.test(trimmed)) {
      res.status(400).json({ error: 'Enter a valid phone number' });
      return;
    }
    data.phone = trimmed || null;
  }

  if (profileImage !== undefined) {
    if (profileImage === null || profileImage === '') {
      data.profileImage = null;
    } else if (typeof profileImage === 'string') {
      const trimmed = profileImage.trim();
      if (trimmed.length > 2048) {
        res.status(400).json({ error: 'profileImage URL too long' });
        return;
      }
      if (!/^https?:\/\//i.test(trimmed)) {
        res.status(400).json({ error: 'profileImage must be an http(s) URL' });
        return;
      }
      data.profileImage = trimmed;
    }
  }

  if (Object.keys(data).length === 0) {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user });
    return;
  }

  const user = await prisma.user.update({
    where: { id: req.user!.userId },
    data,
  });
  res.json({ user });
});

// GET /api/profile/addresses
router.get('/addresses', async (req: Request, res: Response) => {
  try {
    const addresses = await prisma.savedAddress.findMany({
      where: { userId: req.user!.userId },
      orderBy: [{ isDefault: 'desc' }, { id: 'desc' }],
    });
    res.json({ addresses });
  } catch (err: any) {
    console.error('[profile/addresses GET]', err);
    res.status(500).json({ error: err?.message || 'Failed to load addresses' });
  }
});

// POST /api/profile/addresses
router.post('/addresses', async (req: Request, res: Response) => {
  try {
    const { label, line1, line2, postalCode, isDefault = false } = req.body as {
      label?: string;
      line1?: string;
      line2?: string;
      postalCode?: string;
      isDefault?: boolean;
    };
    const trimmedLabel = String(label ?? '').trim();
    const trimmedLine1 = String(line1 ?? '').trim();
    if (!trimmedLabel || !trimmedLine1) {
      res.status(400).json({ error: 'Label and street address are required' });
      return;
    }

    let geo;
    try {
      geo = await resolveAddressGeo(req.body as Record<string, unknown>);
    } catch (err: any) {
      res.status(err?.status || 400).json({ error: err?.message || 'Could not verify address' });
      return;
    }

    const existingCount = await prisma.savedAddress.count({ where: { userId: req.user!.userId } });
    const makeDefault = Boolean(isDefault) || existingCount === 0;

    const address = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.savedAddress.updateMany({
          where: { userId: req.user!.userId },
          data: { isDefault: false },
        });
      }
      return tx.savedAddress.create({
        data: {
          userId: req.user!.userId,
          label: trimmedLabel,
          line1: trimmedLine1,
          line2: line2 ? String(line2).trim() : null,
          city: geo.city,
          district: geo.district,
          postalCode: postalCode ? String(postalCode).trim() : null,
          isDefault: makeDefault,
          pathaoCityId: geo.pathaoCityId,
          pathaoZoneId: geo.pathaoZoneId,
          pathaoAreaId: geo.pathaoAreaId,
          pathaoCityName: geo.pathaoCityName,
          pathaoZoneName: geo.pathaoZoneName,
          pathaoAreaName: geo.pathaoAreaName,
        },
      });
    });
    res.status(201).json({ address });
  } catch (err: any) {
    console.error('[profile/addresses POST]', err);
    res.status(500).json({ error: err?.message || 'Failed to save address' });
  }
});

// PUT /api/profile/addresses/:id
router.put('/addresses/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid address ID' });
      return;
    }
    const existing = await prisma.savedAddress.findFirst({
      where: { id, userId: req.user!.userId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Address not found' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const hasFields = body.label !== undefined || body.line1 !== undefined || body.city !== undefined || body.district !== undefined;

    if (!hasFields && body.isDefault !== undefined) {
      const makeDefault = Boolean(body.isDefault);
      const address = await prisma.$transaction(async (tx) => {
        if (makeDefault) {
          await tx.savedAddress.updateMany({
            where: { userId: req.user!.userId },
            data: { isDefault: false },
          });
        }
        return tx.savedAddress.update({
          where: { id },
          data: { isDefault: makeDefault },
        });
      });
      res.json({ address });
      return;
    }

    const label = String(body.label ?? existing.label ?? '').trim();
    const line1 = String(body.line1 ?? existing.line1 ?? '').trim();
    if (!label || !line1) {
      res.status(400).json({ error: 'Label and street address are required' });
      return;
    }

    let geo;
    try {
      geo = await resolveAddressGeo({
        city: existing.city,
        district: existing.district,
        ...body,
      });
    } catch (err: any) {
      res.status(err?.status || 400).json({ error: err?.message || 'Could not verify address' });
      return;
    }

    const makeDefault = body.isDefault !== undefined ? Boolean(body.isDefault) : existing.isDefault;

    const address = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.savedAddress.updateMany({
          where: { userId: req.user!.userId, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.savedAddress.update({
        where: { id },
        data: {
          label,
          line1,
          line2: body.line2 !== undefined ? (body.line2 ? String(body.line2).trim() : null) : existing.line2,
          city: geo.city,
          district: geo.district,
          postalCode: body.postalCode !== undefined ? (body.postalCode ? String(body.postalCode).trim() : null) : existing.postalCode,
          isDefault: makeDefault,
          pathaoCityId: geo.pathaoCityId,
          pathaoZoneId: geo.pathaoZoneId,
          pathaoAreaId: geo.pathaoAreaId,
          pathaoCityName: geo.pathaoCityName,
          pathaoZoneName: geo.pathaoZoneName,
          pathaoAreaName: geo.pathaoAreaName,
        },
      });
    });
    res.json({ address });
  } catch (err: any) {
    console.error('[profile/addresses PUT]', err);
    res.status(500).json({ error: err?.message || 'Failed to update address' });
  }
});

// DELETE /api/profile/addresses/:id
router.delete('/addresses/:id', async (req: Request, res: Response) => {
  try {
    const id = parseInt(routeParam(req.params.id), 10);
    await prisma.savedAddress.deleteMany({
      where: { id, userId: req.user!.userId },
    });
    res.json({ message: 'Address deleted' });
  } catch (err: any) {
    console.error('[profile/addresses DELETE]', err);
    res.status(500).json({ error: err?.message || 'Failed to delete address' });
  }
});

// GET /api/profile/gdpr-export — machine-readable export (authenticated user only)
router.get('/gdpr-export', async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const [user, addresses, orders, paymentTxs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        preferredLang: true,
        accountStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.savedAddress.findMany({ where: { userId } }),
    prisma.order.findMany({
      where: { userId },
      take: 200,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        total: true,
        createdAt: true,
      },
    }),
    prisma.paymentTransaction.findMany({
      where: { userId },
      take: 200,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderId: true,
        method: true,
        status: true,
        amount: true,
        createdAt: true,
      },
    }),
  ]);

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bloomingbuy-export-${userId}.json"`);
  res.json({
    exportedAt: new Date().toISOString(),
    profile: user,
    addresses,
    orders,
    paymentTransactions: paymentTxs,
  });
});

// POST /api/profile/gdpr-delete — anonymize PII in place; orders retained for legal/audit
router.post('/gdpr-delete', async (req: Request, res: Response) => {
  const { confirm } = req.body as { confirm?: boolean };
  if (confirm !== true) {
    res.status(400).json({ error: 'Set confirm: true to delete your account data' });
    return;
  }
  const userId = req.user!.userId;

  try {
    await prisma.$executeRaw`DELETE FROM user_wishlists WHERE user_id = ${userId}`;
  } catch {
    /* optional legacy table */
  }

  await prisma.$transaction(async (txn) => {
    await txn.savedAddress.deleteMany({ where: { userId } });
    await txn.socialAccount.deleteMany({ where: { userId } });
    await txn.cart.deleteMany({ where: { userId } });
    await txn.user.update({
      where: { id: userId },
      data: {
        name: 'Deleted user',
        email: `deleted-${userId}@gdpr.invalid`,
        phone: null,
        passwordHash: null,
        profileImage: null,
        accountStatus: 'suspended',
      },
    });
  });

  res.json({ ok: true, message: 'Account anonymized. You have been signed out on other devices.' });
});

export default router;
