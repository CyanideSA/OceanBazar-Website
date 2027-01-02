import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { requireRole } from '../../middleware/auth';
import { sendMobilePushToAdmins, isFcmConfigured } from '../../services/fcmPushService';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;
const editors = requireRole('super_admin', 'admin');

/** POST /api/admin/mobile/push-token — Register Admin CRM device FCM token */
router.post('/push-token', async (req: Request, res: Response) => {
  try {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      res.status(401).json({ error: 'Admin auth required' });
      return;
    }
    const fcmToken = String(req.body?.fcmToken || '').trim();
    if (!fcmToken || fcmToken.length < 16 || fcmToken.length > 512) {
      res.status(400).json({ error: 'Valid fcmToken is required' });
      return;
    }
    const platform = String(req.body?.platform || 'android').toLowerCase() === 'ios' ? 'ios' : 'android';
    const deviceId = String(req.body?.deviceId || req.headers['x-device-id'] || '').trim().slice(0, 128) || null;
    const appVersion = String(req.body?.appVersion || '').trim().slice(0, 32) || null;

    await db.mobileDeviceToken.upsert({
      where: { fcmToken },
      create: {
        fcmToken,
        adminId,
        app: 'admin',
        platform,
        deviceId,
        locale: 'en',
        appVersion,
        lastSeenAt: new Date(),
      },
      update: {
        adminId,
        app: 'admin',
        platform,
        deviceId,
        appVersion,
        lastSeenAt: new Date(),
      },
    });
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[admin/mobile/push-token]', err);
    res.status(500).json({ error: 'Failed to register admin push token' });
  }
});

/** DELETE /api/admin/mobile/push-token */
router.delete('/push-token', async (req: Request, res: Response) => {
  try {
    const fcmToken = String(req.body?.fcmToken || req.query.fcmToken || '').trim();
    if (!fcmToken) {
      res.status(400).json({ error: 'fcmToken is required' });
      return;
    }
    await db.mobileDeviceToken.deleteMany({
      where: { fcmToken, app: 'admin', adminId: req.admin?.adminId },
    });
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[admin/mobile/push-token delete]', err);
    res.status(500).json({ error: 'Failed to unregister admin push token' });
  }
});

/** GET /api/admin/mobile/config — Mobile release configs & device counts */
router.get('/config', async (_req: Request, res: Response) => {
  try {
    const [releases, storeDevices, adminDevices] = await Promise.all([
      db.mobileAppRelease.findMany({ orderBy: { app: 'asc' } }),
      db.mobileDeviceToken.count({ where: { app: 'store' } }),
      db.mobileDeviceToken.count({ where: { app: 'admin' } }),
    ]);
    res.json({
      releases,
      stats: {
        storeDevices,
        adminDevices,
        fcmConfigured: isFcmConfigured(),
      },
    });
  } catch (err: any) {
    console.error('[admin/mobile/config]', err);
    res.status(500).json({ error: 'Failed to load mobile app config' });
  }
});

/** PUT /api/admin/mobile/config/:app — Update Store or Admin version gate & OTA release notes */
router.put('/config/:app', editors, async (req: Request, res: Response) => {
  try {
    const app = String(req.params.app || '').toLowerCase();
    if (app !== 'store' && app !== 'admin') {
      res.status(400).json({ error: 'app must be store or admin' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const existing = await db.mobileAppRelease.findUnique({ where: { app } }).catch(() => null);
    const data = {
      runtimeVersion:
        body.runtimeVersion !== undefined
          ? String(body.runtimeVersion || '1.0.0').trim().slice(0, 32)
          : existing?.runtimeVersion || '1.0.0',
      otaVersion:
        body.otaVersion !== undefined
          ? String(body.otaVersion || '1.0.0-ota.1').trim().slice(0, 64)
          : existing?.otaVersion || '1.0.0-ota.1',
      minVersion:
        body.minVersion !== undefined
          ? String(body.minVersion || '1.0.0').trim().slice(0, 32)
          : existing?.minVersion || '1.0.0',
      latestVersion:
        body.latestVersion !== undefined
          ? String(body.latestVersion || '1.0.0').trim().slice(0, 32)
          : existing?.latestVersion || '1.0.0',
      forceUpdate:
        body.forceUpdate !== undefined ? Boolean(body.forceUpdate) : Boolean(existing?.forceUpdate),
      releaseNotesEn:
        body.releaseNotesEn !== undefined
          ? String(body.releaseNotesEn || '').trim() || null
          : existing?.releaseNotesEn ?? null,
      releaseNotesBn:
        body.releaseNotesBn !== undefined
          ? String(body.releaseNotesBn || '').trim() || null
          : existing?.releaseNotesBn ?? null,
      bundleUrl:
        body.bundleUrl !== undefined
          ? String(body.bundleUrl || '').trim().slice(0, 500) || null
          : existing?.bundleUrl ?? null,
      playStoreUrl:
        body.playStoreUrl !== undefined
          ? String(body.playStoreUrl || '').trim().slice(0, 500) || null
          : existing?.playStoreUrl ?? null,
      appStoreUrl:
        body.appStoreUrl !== undefined
          ? String(body.appStoreUrl || '').trim().slice(0, 500) || null
          : existing?.appStoreUrl ?? null,
      checksum:
        body.checksum !== undefined || body.bundleSha256 !== undefined
          ? String(body.checksum || body.bundleSha256 || '').trim().slice(0, 128) || null
          : existing?.checksum ?? null,
      active: body.active !== undefined ? body.active !== false : existing?.active ?? true,
    };

    const updated = await db.mobileAppRelease.upsert({
      where: { app },
      create: { id: `mob_${app}_default`, app, ...data },
      update: data,
    });

    try {
      if (req.admin?.adminId) {
        await prisma.auditLog.create({
          data: {
            adminId: req.admin.adminId,
            action: 'UPDATE_MOBILE_RELEASE',
            targetType: 'mobile_app_release',
            targetId: updated.id,
            details: { app, latestVersion: data.latestVersion, otaVersion: data.otaVersion, forceUpdate: data.forceUpdate } as any,
          },
        });
      }
    } catch { /* non-fatal */ }

    res.json({ release: updated });
  } catch (err: any) {
    console.error('[admin/mobile/config put]', err);
    res.status(500).json({ error: 'Failed to update mobile release config' });
  }
});

/** POST /api/admin/mobile/test-push — Send a live test notification to the calling admin's phone */
router.post('/test-push', editors, async (req: Request, res: Response) => {
  try {
    const result = await sendMobilePushToAdmins(
      {
        title: 'Blooming Buy Admin Alert Test',
        body: 'High-priority push notifications are working on your phone.',
        channelId: 'orders',
        screen: 'dashboard',
      },
      req.admin?.adminId
    );
    res.json({ ok: true, fcmConfigured: isFcmConfigured(), ...result });
  } catch (err: any) {
    console.error('[admin/mobile/test-push]', err);
    res.status(500).json({ error: 'Failed to send test push' });
  }
});

export default router;
