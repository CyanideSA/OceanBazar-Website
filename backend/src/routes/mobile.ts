import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { optionalAuth } from '../middleware/auth';
import { getActiveTaxPolicy, getActiveGatewayFeePolicy } from '../services/taxVatSystem';
import { isMaintenanceModeEnabled } from '../middleware/maintenanceMode';
import { isFcmConfigured } from '../services/fcmPushService';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const DEFAULT_RELEASES = {
  store: {
    app: 'store',
    runtimeVersion: '1.0.0',
    otaVersion: '1.0.0-ota.1',
    minVersion: '1.0.0',
    latestVersion: '1.0.0',
    forceUpdate: false,
    releaseNotesEn: 'Blooming Buy mobile app — fast Cash on Delivery shopping, Bloom Points, and Blooming Blog.',
    releaseNotesBn: 'ব্লুমিং বাই মোবাইল অ্যাপ — দ্রুত ক্যাশ অন ডেলিভারি শপিং, ব্লুম পয়েন্ট এবং ব্লুমিং ব্লগ।',
    bundleUrl: null as string | null,
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.bloomingbuy.store',
    appStoreUrl: null as string | null,
    checksum: null as string | null,
  },
  admin: {
    app: 'admin',
    runtimeVersion: '1.0.0',
    otaVersion: '1.0.0-ota.1',
    minVersion: '1.0.0',
    latestVersion: '1.0.0',
    forceUpdate: false,
    releaseNotesEn: 'Blooming Buy Admin CRM — orders, courier booking, live chat, and catalog.',
    releaseNotesBn: 'ব্লুমিং বাই অ্যাডমিন সিআরএম — অর্ডার, কুরিয়ার বুকিং, লাইভ চ্যাট এবং ক্যাটালগ।',
    bundleUrl: null as string | null,
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.bloomingbuy.admin',
    appStoreUrl: null as string | null,
    checksum: null as string | null,
  },
};

async function loadReleaseMap() {
  try {
    const rows = await db.mobileAppRelease.findMany({ where: { active: true } });
    const map: Record<string, typeof DEFAULT_RELEASES.store> = {
      store: { ...DEFAULT_RELEASES.store },
      admin: { ...DEFAULT_RELEASES.admin },
    };
    for (const r of rows) {
      if (r.app === 'store' || r.app === 'admin') {
        map[r.app] = {
          app: r.app,
          runtimeVersion: r.runtimeVersion || '1.0.0',
          otaVersion: r.otaVersion || '1.0.0-ota.1',
          minVersion: r.minVersion || '1.0.0',
          latestVersion: r.latestVersion || '1.0.0',
          forceUpdate: Boolean(r.forceUpdate),
          releaseNotesEn: r.releaseNotesEn || '',
          releaseNotesBn: r.releaseNotesBn || '',
          bundleUrl: r.bundleUrl || null,
          playStoreUrl: r.playStoreUrl || DEFAULT_RELEASES[r.app as 'store' | 'admin'].playStoreUrl,
          appStoreUrl: r.appStoreUrl || null,
          checksum: r.checksum || null,
        };
      }
    }
    return map;
  } catch {
    return {
      store: { ...DEFAULT_RELEASES.store },
      admin: { ...DEFAULT_RELEASES.admin },
    };
  }
}

/**
 * GET /api/mobile/bootstrap
 * Single lightweight startup payload for both Blooming Buy Store and Admin CRM mobile apps:
 * version gates, in-app OTA update info, dynamic VAT policy, COD rules, and feature flags.
 */
router.get('/bootstrap', async (_req: Request, res: Response) => {
  try {
    const [releases, taxPolicy, gatewayFeePolicy] = await Promise.all([
      loadReleaseMap(),
      getActiveTaxPolicy().catch(() => null),
      getActiveGatewayFeePolicy().catch(() => null),
    ]);

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({
      brand: {
        name: 'Blooming Buy',
        nameBn: 'ব্লুমিং বাই',
        pointsNameEn: 'Bloom Points',
        pointsNameBn: 'ব্লুম পয়েন্ট',
        currency: 'BDT',
        symbol: '৳',
        webUrl: 'https://bloomingbuy.shop',
        supportEmail: 'contact@bloomingbuy.shop',
        adminEmail: 'admin@bloomingbuy.shop',
        systemEmail: 'no-reply@bloomingbuy.shop',
        theme: {
          storefrontTheme: 'light-only',
          canvas: '#FAF8F4',
          surface: '#FFFFFF',
          ink: '#4B004B',
          cta: '#830283',
          ctaPressed: '#4D0078',
          gold: '#C9A86A',
          goldInk: '#9A742A',
          border: '#E8DEC8',
        },
      },
      maintenanceMode: isMaintenanceModeEnabled(),
      fcmEnabled: isFcmConfigured(),
      store: releases.store,
      admin: releases.admin,
      releases: {
        store: releases.store,
        admin: releases.admin,
      },
      checkout: {
        codOnly: true,
        codLimit: 5000,
        freeShippingThreshold: 5000,
        baseShippingFee: 25,
        onlinePaymentsEnabled: false,
        paymentNoticeEn: 'Cash on Delivery — Pay conveniently when your order arrives.',
        paymentNoticeBn: 'ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে নিশ্চিন্তে পেমেন্ট করুন।',
        taxPolicy: taxPolicy
          ? {
              vatRatePercent: taxPolicy.vatRatePercent,
              vatRate: taxPolicy.vatRate,
              priceInclusive: taxPolicy.priceInclusive,
              taxType: taxPolicy.taxType,
            }
          : {
              vatRatePercent: 7.5,
              vatRate: 0.075,
              priceInclusive: true,
              taxType: 'vat',
            },
        gatewayFeePolicy: gatewayFeePolicy
          ? {
              enabled: gatewayFeePolicy.feeRatePercent > 0 || gatewayFeePolicy.fixedFee > 0,
              passThroughToCustomer: gatewayFeePolicy.passThroughToCustomer,
              feePercent: gatewayFeePolicy.feeRatePercent,
            }
          : { enabled: false, passThroughToCustomer: false, feePercent: 0 },
      },
      features: {
        blog: true,
        trustBadges: true,
        verifiedWholesaleMode: true,
        googleAuth: true,
        facebookAuth: false,
        whatsapp: false,
        storefrontDarkMode: false,
      },
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[mobile/bootstrap]', err);
    res.status(500).json({ error: 'Failed to load mobile bootstrap config' });
  }
});

/**
 * GET /api/mobile/updates/manifest
 * Self-hosted Expo Updates Protocol v1 manifest endpoint ($0/mo unlimited OTA updates on Contabo).
 * Query / headers: app=store|admin, expo-platform=android|ios, expo-runtime-version=1.0.0
 */
router.get('/updates/manifest', async (req: Request, res: Response) => {
  try {
    const app = String(req.query.app || req.headers['x-bloomingbuy-app'] || 'store').toLowerCase() === 'admin'
      ? 'admin'
      : 'store';
    const platform = String(req.headers['expo-platform'] || req.query.platform || 'android').toLowerCase();
    const runtimeVersion = String(req.headers['expo-runtime-version'] || req.query.runtimeVersion || '1.0.0').trim();
    const currentOta = String(req.headers['x-current-ota-version'] || req.query.currentOta || '').trim();

    const releases = await loadReleaseMap();
    const release = releases[app];

    if (
      !release ||
      !release.bundleUrl ||
      release.runtimeVersion !== runtimeVersion ||
      (currentOta && currentOta === release.otaVersion)
    ) {
      res.status(204).end();
      return;
    }

    res.setHeader('expo-protocol-version', '1');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('cache-control', 'private, max-age=0');
    res.json({
      id: `${app}-${release.otaVersion}`,
      createdAt: new Date().toISOString(),
      runtimeVersion: release.runtimeVersion,
      launchAsset: {
        hash: release.checksum || release.otaVersion,
        key: `${app}-${platform}-${release.otaVersion}`,
        contentType: 'application/javascript',
        url: release.bundleUrl,
      },
      assets: [],
      metadata: {
        otaVersion: release.otaVersion,
        releaseNotesEn: release.releaseNotesEn,
        releaseNotesBn: release.releaseNotesBn,
      },
      extra: {
        app,
        platform,
      },
    });
  } catch (err: any) {
    console.error('[mobile/updates/manifest]', err);
    res.status(204).end();
  }
});

/**
 * POST /api/mobile/push-token
 * Register or refresh a customer Storefront App FCM push token (works for both guests and signed-in users).
 */
router.post('/push-token', optionalAuth, async (req: Request, res: Response) => {
  try {
    const fcmToken = String(req.body?.fcmToken || '').trim();
    if (!fcmToken || fcmToken.length < 16 || fcmToken.length > 512) {
      res.status(400).json({ error: 'Valid fcmToken is required' });
      return;
    }
    const platform = String(req.body?.platform || 'android').toLowerCase() === 'ios' ? 'ios' : 'android';
    const deviceId = String(req.body?.deviceId || req.headers['x-device-id'] || '').trim().slice(0, 128) || null;
    const locale = String(req.body?.locale || 'en').toLowerCase().startsWith('bn') ? 'bn' : 'en';
    const appVersion = String(req.body?.appVersion || '').trim().slice(0, 32) || null;
    const userId = req.user?.userId || null;

    await db.mobileDeviceToken.upsert({
      where: { fcmToken },
      create: {
        fcmToken,
        userId,
        app: 'store',
        platform,
        deviceId,
        locale,
        appVersion,
        lastSeenAt: new Date(),
      },
      update: {
        ...(userId ? { userId } : {}),
        platform,
        deviceId,
        locale,
        appVersion,
        lastSeenAt: new Date(),
      },
    });

    res.json({ ok: true });
  } catch (err: any) {
    console.error('[mobile/push-token]', err);
    res.status(500).json({ error: 'Failed to register push token' });
  }
});

/** DELETE /api/mobile/push-token — Remove device token on sign-out or opt-out */
router.delete('/push-token', optionalAuth, async (req: Request, res: Response) => {
  try {
    const fcmToken = String(req.body?.fcmToken || req.query.fcmToken || '').trim();
    if (!fcmToken) {
      res.status(400).json({ error: 'fcmToken is required' });
      return;
    }
    await db.mobileDeviceToken.deleteMany({ where: { fcmToken, app: 'store' } });
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[mobile/push-token delete]', err);
    res.status(500).json({ error: 'Failed to unregister push token' });
  }
});

export default router;
