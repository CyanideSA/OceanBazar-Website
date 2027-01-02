#!/usr/bin/env node
/**
 * Blooming Buy Self-Hosted $0/mo OTA Release Helper
 *
 * Exports the Expo JS/asset bundle for either `store` or `admin` and publishes the
 * release metadata to Contabo (`PUT /api/admin/mobile/config/:app`) so installed apps
 * automatically detect the new update inside Settings -> App Updates.
 *
 * Usage:
 *   node scripts/publish-ota.mjs --app store --otaVersion 1.0.0-ota.2 --notesEn "Faster checkout" --notesBn "আরও দ্রুত চেকআউট" --bundleUrl "https://bloomingbuy.shop/ota/store/1.0.0-ota.2/index.hbc"
 *
 * Environment variables:
 *   BLOOMING_API_URL   (default: https://api.bloomingbuy.shop/api)
 *   BLOOMING_ADMIN_JWT (admin bearer token from Admin CRM login)
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function argValue(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return fallback;
  return process.argv[idx + 1];
}

const appKey = argValue('--app', 'store');
if (appKey !== 'store' && appKey !== 'admin') {
  console.error('Error: --app must be "store" or "admin"');
  process.exit(1);
}

const appDir = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
  '..',
  'apps',
  appKey === 'store' ? 'storefront-mobile' : 'admin-crm-mobile'
);

const otaVersion = argValue('--otaVersion', `1.0.0-ota.${Date.now()}`);
const notesEn = argValue('--notesEn', 'Performance and UI improvements.');
const notesBn = argValue('--notesBn', 'পারফরম্যান্স এবং ডিজাইন উন্নয়ন করা হয়েছে।');
const bundleUrl = argValue('--bundleUrl', '');
const skipExport = process.argv.includes('--skip-export');
const apiBase = (process.env.BLOOMING_API_URL || 'https://api.bloomingbuy.shop/api').replace(/\/$/, '');
const adminJwt = process.env.BLOOMING_ADMIN_JWT || '';

const outDir = path.join(appDir, 'dist-ota', otaVersion);

if (!skipExport) {
  console.log(`[1/3] Exporting Expo OTA bundle for ${appKey} -> ${outDir}`);
  fs.mkdirSync(outDir, { recursive: true });
  execSync(`npx expo export --platform all --output-dir "${outDir}"`, {
    cwd: appDir,
    stdio: 'inherit',
  });
}

let bundleSha256 = '';
const metadataPath = path.join(outDir, 'metadata.json');
if (fs.existsSync(metadataPath)) {
  const raw = fs.readFileSync(metadataPath);
  bundleSha256 = crypto.createHash('sha256').update(raw).digest('hex');
  console.log(`[2/3] Computed bundle SHA-256: ${bundleSha256}`);
}

const payload = {
  otaVersion,
  releaseNotesEn: notesEn,
  releaseNotesBn: notesBn,
  ...(bundleUrl ? { bundleUrl } : {}),
  ...(bundleSha256 ? { bundleSha256 } : {}),
};

if (!adminJwt) {
  console.log('\n[3/3] BLOOMING_ADMIN_JWT not set — skipping API publish.');
  console.log('Upload the exported dist-ota folder to Contabo Nginx (/var/www/ota) and PUT this payload to:');
  console.log(`  PUT ${apiBase}/admin/mobile/config/${appKey}`);
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

console.log(`[3/3] Publishing release metadata to ${apiBase}/admin/mobile/config/${appKey}`);
const res = await fetch(`${apiBase}/admin/mobile/config/${appKey}`, {
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminJwt}`,
    'X-Client-Platform': 'mobile',
    'X-Device-Id': 'bb-ota-cli',
  },
  body: JSON.stringify(payload),
});

if (!res.ok) {
  console.error('Publish failed:', res.status, await res.text());
  process.exit(1);
}

console.log('Published successfully:', await res.json());
