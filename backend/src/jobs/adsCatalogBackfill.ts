import { backfillAdsCatalogs } from '../services/adsCatalogSyncService';

/** Nightly full catalog push to Meta + Google Merchant (default 03:00 local). */
export async function runAdsCatalogBackfill(): Promise<void> {
  try {
    const result = await backfillAdsCatalogs();
    console.log(
      `[ads-catalog-cron] synced=${result.synced}/${result.total} meta=${result.metaConfigured} google=${result.googleConfigured} errors=${result.errors.length}`,
    );
  } catch (err: unknown) {
    console.error('[ads-catalog-cron] failed:', (err as Error)?.message || err);
  }
}

function msUntilNextHour(hourUtc: number): number {
  const now = new Date();
  const next = new Date(now);
  next.setUTCHours(hourUtc, 0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next.getTime() - now.getTime();
}

/**
 * Schedule nightly backfill at 21:00 UTC (~03:00 BD).
 * Disable with ADS_CATALOG_SYNC_CRON=false.
 */
export function startAdsCatalogBackfillCron(): void {
  const hourUtc = Number(process.env.ADS_CATALOG_SYNC_HOUR_UTC || 21);
  const delay = msUntilNextHour(Number.isFinite(hourUtc) ? hourUtc : 21);
  console.log(`[ads-catalog-cron] first run in ${Math.round(delay / 60_000)}m`);
  setTimeout(() => {
    void runAdsCatalogBackfill();
    setInterval(() => void runAdsCatalogBackfill(), 24 * 60 * 60 * 1000);
  }, delay);
}
