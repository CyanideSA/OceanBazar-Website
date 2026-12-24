import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { optionalAuth, requireAdmin } from '../middleware/auth';
import { getActiveTaxPolicy, getActiveGatewayFeePolicy } from '../services/taxVatSystem';
import { isMaintenanceModeEnabled } from '../middleware/maintenanceMode';
import { isFcmConfigured } from '../services/fcmPushService';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || './uploads');
const OTA_ROOT = path.join(UPLOAD_ROOT, 'ota');
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_KEPT_OTA_RELEASES = 5;

const otaUpload = multer({
  dest: path.join(os.tmpdir(), 'bb-ota-uploads'),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB max bundle archive
  },
});

const MIME_BY_EXT: Record<string, string> = {
  js: 'application/javascript',
  hbc: 'application/javascript',
  bundle: 'application/javascript',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  txt: 'text/plain',
};

function mimeForExt(extRaw: string): string {
  const clean = extRaw.replace(/^\./, '').toLowerCase();
  return MIME_BY_EXT[clean] || 'application/octet-stream';
}

function sha256Base64Url(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('base64url');
}

function md5Hex(buf: Buffer): string {
  return crypto.createHash('md5').update(buf).digest('hex');
}

function resolvePublicApiOrigin(req: Request): string {
  const explicit = (process.env.MOBILE_OTA_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    return `${proto}://${host}`;
  }
  return 'https://api.bloomingbuy.shop';
}

function timingSafeEqualsStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendMultipartPart(res: Response, name: 'manifest' | 'directive', bodyObj: unknown): void {
  const boundary = `bb_ota_${crypto.randomBytes(12).toString('hex')}`;
  const jsonBody = JSON.stringify(bodyObj);
  const payload =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="${name}"\r\n` +
    `Content-Type: application/json; charset=utf-8\r\n` +
    `\r\n` +
    `${jsonBody}\r\n` +
    `--${boundary}--\r\n`;

  res.status(200);
  res.setHeader('expo-protocol-version', '1');
  res.setHeader('expo-sfv-version', '0');
  res.setHeader('cache-control', 'private, max-age=0');
  res.setHeader('content-type', `multipart/mixed; boundary=${boundary}`);
  res.send(payload);
}

function sendNoUpdate(res: Response, useMultipart: boolean): void {
  if (useMultipart) {
    sendMultipartPart(res, 'directive', { type: 'noUpdateAvailable' });
  } else {
    res.setHeader('expo-protocol-version', '1');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('cache-control', 'private, max-age=0');
    res.status(204).end();
  }
}

function pruneOldOtaVersions(app: 'store' | 'admin', keepVersion: string): void {
  try {
    const appDir = path.join(OTA_ROOT, app);
    if (!fs.existsSync(appDir)) return;
    const entries = fs
      .readdirSync(appDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => {
        const full = path.join(appDir, e.name);
        const stat = fs.statSync(full);
        return { name: e.name, full, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const toDelete = entries.slice(MAX_KEPT_OTA_RELEASES).filter((e) => e.name !== keepVersion);
    for (const item of toDelete) {
      fs.rmSync(item.full, { recursive: true, force: true });
    }
  } catch (err) {
    console.warn('[mobile/ota] prune warning:', err);
  }
}

function requireOtaPublisherAuth(req: Request, res: Response, next: () => void): void {
  const configuredSecret = (process.env.MOBILE_OTA_SECRET || '').trim();
  const providedSecret = String(req.headers['x-ota-deploy-secret'] || '').trim();

  if (configuredSecret && providedSecret && timingSafeEqualsStr(configuredSecret, providedSecret)) {
    next();
    return;
  }

  // Fallback: allow authenticated super_admin / admin bearer JWT
  if (req.headers.authorization?.startsWith('Bearer ')) {
    requireAdmin(req, res, () => {
      if (!req.admin || !['super_admin', 'admin'].includes(req.admin.role)) {
        res.status(403).json({ error: 'Insufficient permissions to publish OTA updates' });
        return;
      }
      next();
    });
    return;
  }

  res.status(401).json({ error: 'Valid x-ota-deploy-secret or admin JWT required' });
}

const DEFAULT_RELEASES = {
  store: {
    app: 'store',
    runtimeVersion: '1.0.0',
    otaVersion: '1.0.0-ota.1',
    minVersion: '1.0.0',
    latestVersion: '1.0.0',
    forceUpdate: true,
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
    forceUpdate: true,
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
              showVatOnCheckout: taxPolicy.showVatOnCheckout,
              taxType: taxPolicy.taxType,
            }
          : {
              vatRatePercent: 7.5,
              vatRate: 0.075,
              priceInclusive: true,
              showVatOnCheckout: false,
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
 * POST /api/mobile/updates/publish
 * 1-step self-hosted OTA bundle publisher (called by GitHub Actions or Admin CLI).
 * Accepts multipart/form-data with:
 *   - file: tar.gz of `npx expo export --platform android --output-dir dist-ota`
 *   - app: "store" | "admin"
 *   - runtimeVersion: e.g. "1.0.0"
 *   - otaVersion: e.g. "1.0.0-ota.20261220-1200"
 *   - platform: "android" | "ios" (default "android")
 *   - releaseNotesEn / releaseNotesBn
 */
router.post(
  '/updates/publish',
  requireOtaPublisherAuth,
  otaUpload.single('file'),
  async (req: Request, res: Response) => {
    const uploadedFile = req.file;
    let stagingDir = '';

    try {
      if (!uploadedFile) {
        res.status(400).json({ error: 'Missing multipart field "file" (.tar.gz OTA export archive)' });
        return;
      }

      const rawApp = String(req.body?.app || req.query.app || '').trim().toLowerCase();
      const app: 'store' | 'admin' | null =
        rawApp === 'store' || rawApp === 'storefront-mobile'
          ? 'store'
          : rawApp === 'admin' || rawApp === 'admin-crm-mobile'
            ? 'admin'
            : null;

      if (!app) {
        res.status(400).json({ error: 'app must be "store" or "admin"' });
        return;
      }

      const platform = String(req.body?.platform || 'android').trim().toLowerCase() === 'ios' ? 'ios' : 'android';
      const runtimeVersion = String(req.body?.runtimeVersion || '1.0.0').trim().slice(0, 32) || '1.0.0';
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
      const rawOtaVersion = String(req.body?.otaVersion || `${runtimeVersion}-ota.${stamp}`).trim();
      const otaVersion = rawOtaVersion.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 64);
      if (!SAFE_SEGMENT_RE.test(otaVersion)) {
        res.status(400).json({ error: 'Invalid otaVersion format' });
        return;
      }

      const releaseNotesEn = String(req.body?.releaseNotesEn || 'Bug fixes and performance improvements.').trim();
      const releaseNotesBn = String(req.body?.releaseNotesBn || 'বাগ ফিক্স এবং পারফরম্যান্স উন্নতি।').trim();

      fs.mkdirSync(path.join(OTA_ROOT, app), { recursive: true });
      stagingDir = path.join(OTA_ROOT, app, `.staging-${crypto.randomUUID()}`);
      fs.mkdirSync(stagingDir, { recursive: true });

      // Extract tar.gz safely into staging directory
      execFileSync('tar', ['-xzf', uploadedFile.path, '-C', stagingDir, '--no-same-owner'], {
        stdio: 'pipe',
      });

      const metadataPath = path.join(stagingDir, 'metadata.json');
      if (!fs.existsSync(metadataPath)) {
        res.status(400).json({ error: 'Uploaded archive is missing metadata.json from `npx expo export`' });
        return;
      }

      const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
      const platformMeta = metadata?.fileMetadata?.[platform];
      if (!platformMeta || !platformMeta.bundle) {
        res.status(400).json({ error: `metadata.json does not contain fileMetadata.${platform}.bundle` });
        return;
      }

      const bundleRelPath = String(platformMeta.bundle).replace(/^\/+/, '').replace(/\\/g, '/');
      const bundleAbsPath = path.resolve(stagingDir, bundleRelPath);
      if (!bundleAbsPath.startsWith(stagingDir + path.sep) || !fs.existsSync(bundleAbsPath)) {
        res.status(400).json({ error: `Bundle file not found in archive: ${bundleRelPath}` });
        return;
      }

      const publicOrigin = resolvePublicApiOrigin(req);
      const buildAssetUrl = (relPath: string) =>
        `${publicOrigin}/api/mobile/updates/assets/${app}/${encodeURIComponent(otaVersion)}/${relPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/')}`;

      const bundleBuf = fs.readFileSync(bundleAbsPath);
      const launchAsset = {
        hash: sha256Base64Url(bundleBuf),
        key: md5Hex(bundleBuf),
        fileExtension: '.bundle',
        contentType: 'application/javascript',
        url: buildAssetUrl(bundleRelPath),
      };

      const rawAssets: Array<{ path?: string; ext?: string }> = Array.isArray(platformMeta.assets)
        ? platformMeta.assets
        : [];

      const assets: Array<{
        hash: string;
        key: string;
        fileExtension: string;
        contentType: string;
        url: string;
      }> = [];

      for (const item of rawAssets) {
        const relPath = String(item?.path || '').replace(/^\/+/, '').replace(/\\/g, '/');
        if (!relPath) continue;
        const absPath = path.resolve(stagingDir, relPath);
        if (!absPath.startsWith(stagingDir + path.sep) || !fs.existsSync(absPath)) continue;
        const assetBuf = fs.readFileSync(absPath);
        const extClean = String(item?.ext || path.extname(relPath) || '')
          .replace(/^\./, '')
          .toLowerCase();
        assets.push({
          hash: sha256Base64Url(assetBuf),
          key: path.basename(relPath),
          fileExtension: extClean ? `.${extClean}` : '',
          contentType: mimeForExt(extClean),
          url: buildAssetUrl(relPath),
        });
      }

      // Optional expoClient config dumped by `npx expo config --json > dist-ota/expoConfig.json`
      let expoClient: Record<string, unknown> | undefined;
      const expoConfigPath = path.join(stagingDir, 'expoConfig.json');
      if (fs.existsSync(expoConfigPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(expoConfigPath, 'utf8'));
          if (parsed && typeof parsed === 'object') {
            expoClient = parsed;
          }
        } catch {
          // Non-fatal if expoConfig.json is absent or malformed
        }
      }

      const updateId = crypto.randomUUID();
      const createdAt = new Date().toISOString();

      const manifest = {
        id: updateId,
        createdAt,
        runtimeVersion,
        launchAsset,
        assets,
        metadata: {
          otaVersion,
          releaseNotesEn,
          releaseNotesBn,
        },
        extra: {
          ...(expoClient ? { expoClient } : {}),
          app,
          platform,
          otaVersion,
          releaseNotesEn,
          releaseNotesBn,
        },
      };

      fs.writeFileSync(path.join(stagingDir, `manifest.${platform}.json`), JSON.stringify(manifest, null, 2), 'utf8');
      fs.writeFileSync(path.join(stagingDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

      const finalDir = path.join(OTA_ROOT, app, otaVersion);
      if (fs.existsSync(finalDir)) {
        fs.rmSync(finalDir, { recursive: true, force: true });
      }
      fs.renameSync(stagingDir, finalDir);
      stagingDir = '';

      const existing = await db.mobileAppRelease.findUnique({ where: { app } }).catch(() => null);
      const rawForce = req.body?.forceUpdate;
      const forceUpdate = rawForce === false || String(rawForce || '').toLowerCase() === 'false' ? false : true;
      const updated = await db.mobileAppRelease.upsert({
        where: { app },
        create: {
          id: `mob_${app}_default`,
          app,
          runtimeVersion,
          otaVersion,
          minVersion: existing?.minVersion || runtimeVersion,
          latestVersion: existing?.latestVersion || runtimeVersion,
          forceUpdate,
          releaseNotesEn,
          releaseNotesBn,
          bundleUrl: launchAsset.url,
          playStoreUrl: DEFAULT_RELEASES[app].playStoreUrl,
          checksum: updateId,
          active: true,
        },
        update: {
          runtimeVersion,
          otaVersion,
          forceUpdate,
          releaseNotesEn,
          releaseNotesBn,
          bundleUrl: launchAsset.url,
          checksum: updateId,
          active: true,
        },
      });

      pruneOldOtaVersions(app, otaVersion);

      res.json({
        ok: true,
        app,
        platform,
        updateId,
        otaVersion,
        runtimeVersion,
        launchAssetUrl: launchAsset.url,
        launchAssetHash: launchAsset.hash,
        assetsCount: assets.length,
        manifestUrl: `${publicOrigin}/api/mobile/updates/manifest?app=${app}`,
        release: updated,
      });
    } catch (err: any) {
      console.error('[mobile/updates/publish]', err);
      res.status(500).json({ error: err?.message || 'Failed to publish OTA update' });
    } finally {
      if (uploadedFile?.path && fs.existsSync(uploadedFile.path)) {
        fs.rmSync(uploadedFile.path, { force: true });
      }
      if (stagingDir && fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
    }
  }
);

/**
 * GET /api/mobile/updates/assets/:app/:otaVersion/*
 * Immutable static asset & JS bundle server for Expo Updates clients.
 */
router.get('/updates/assets/:app/:otaVersion/*', (req: Request, res: Response) => {
  try {
    const app = String(req.params.app || '').toLowerCase();
    const otaVersion = String(req.params.otaVersion || '');
    const wildcardRel = String((req.params as Record<string, string>)[0] || '').replace(/^\/+/, '');

    if ((app !== 'store' && app !== 'admin') || !SAFE_SEGMENT_RE.test(otaVersion) || !wildcardRel) {
      res.status(400).json({ error: 'Invalid OTA asset path' });
      return;
    }

    const versionDir = path.resolve(OTA_ROOT, app, otaVersion);
    const targetPath = path.resolve(versionDir, wildcardRel);

    if (!targetPath.startsWith(versionDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'OTA asset not found' });
      return;
    }

    const stat = fs.statSync(targetPath);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'OTA asset not found' });
      return;
    }

    const ext = path.extname(targetPath).replace(/^\./, '').toLowerCase();
    const contentType = ext ? mimeForExt(ext) : 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  } catch (err: any) {
    console.error('[mobile/updates/assets]', err);
    res.status(500).json({ error: 'Failed to serve OTA asset' });
  }
});

/**
 * GET /api/mobile/updates/manifest
 * Self-hosted Expo Updates Protocol v1 manifest endpoint ($0/mo unlimited OTA updates on Contabo).
 * Headers from expo-updates:
 *   - expo-protocol-version: 1
 *   - expo-platform: android | ios
 *   - expo-runtime-version: 1.0.0
 *   - expo-current-update-id: <uuid>
 */
router.get('/updates/manifest', async (req: Request, res: Response) => {
  const protocolHeader = String(req.headers['expo-protocol-version'] || '').trim();
  const acceptHeader = String(req.headers['accept'] || '').toLowerCase();
  const useMultipart = protocolHeader === '1' || acceptHeader.includes('multipart/mixed');

  try {
    const app = String(req.query.app || req.headers['x-bloomingbuy-app'] || 'store').toLowerCase() === 'admin'
      ? 'admin'
      : 'store';
    const platform = String(req.headers['expo-platform'] || req.query.platform || 'android').toLowerCase() === 'ios'
      ? 'ios'
      : 'android';
    const runtimeVersion = String(req.headers['expo-runtime-version'] || req.query.runtimeVersion || '1.0.0').trim();
    const currentUpdateId = String(req.headers['expo-current-update-id'] || '').trim().toLowerCase();
    const currentOta = String(req.headers['x-current-ota-version'] || req.query.currentOta || '').trim();

    const releases = await loadReleaseMap();
    const release = releases[app];

    if (!release || !release.otaVersion || release.runtimeVersion !== runtimeVersion) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    if (currentOta && currentOta === release.otaVersion) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    if (!SAFE_SEGMENT_RE.test(release.otaVersion)) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    const versionDir = path.join(OTA_ROOT, app, release.otaVersion);
    const platformManifestPath = path.join(versionDir, `manifest.${platform}.json`);
    const fallbackManifestPath = path.join(versionDir, 'manifest.json');
    const manifestPath = fs.existsSync(platformManifestPath)
      ? platformManifestPath
      : fs.existsSync(fallbackManifestPath)
        ? fallbackManifestPath
        : '';

    if (!manifestPath) {
      // No compiled OTA bundle published to disk yet
      sendNoUpdate(res, useMultipart);
      return;
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    if (!manifest?.id || !manifest?.launchAsset?.url || !manifest?.launchAsset?.hash) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    if (manifest.runtimeVersion && manifest.runtimeVersion !== runtimeVersion) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    if (currentUpdateId && String(manifest.id).toLowerCase() === currentUpdateId) {
      sendNoUpdate(res, useMultipart);
      return;
    }

    if (useMultipart) {
      sendMultipartPart(res, 'manifest', manifest);
    } else {
      res.setHeader('expo-protocol-version', '1');
      res.setHeader('expo-sfv-version', '0');
      res.setHeader('cache-control', 'private, max-age=0');
      res.json(manifest);
    }
  } catch (err: any) {
    console.error('[mobile/updates/manifest]', err);
    sendNoUpdate(res, useMultipart);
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
