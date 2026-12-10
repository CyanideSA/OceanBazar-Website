import { prisma } from './prisma';
import { isRedisConnected } from '../cache/redisClient';

export type DbHealthResult = {
  ok: boolean;
  latencyMs: number;
  error?: string;
};

/** Lightweight Postgres ping — used by /api/health and the DB watchdog. */
export async function pingDatabase(timeoutMs = 8000): Promise<DbHealthResult> {
  const started = Date.now();
  try {
    await Promise.race([
      prisma.$queryRawUnsafe('SELECT 1'),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('db ping timeout')), timeoutMs);
      }),
    ]);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Drop stale pool connections after Neon sleep / network blips. */
export async function reconnectDatabase(): Promise<DbHealthResult> {
  try {
    await prisma.$disconnect();
  } catch {
    /* ignore */
  }
  try {
    await prisma.$connect();
  } catch (err) {
    return {
      ok: false,
      latencyMs: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
  return pingDatabase();
}

export async function warmDatabaseConnection(retries = 5): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const result = await reconnectDatabase();
    if (result.ok) {
      console.log(`[db] Connected (${result.latencyMs}ms)`);
      return;
    }
    const waitMs = Math.min(attempt * 2000, 10000);
    console.warn(`[db] Connect attempt ${attempt}/${retries} failed: ${result.error?.slice(0, 160)} — retry in ${waitMs}ms`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  console.error('[db] Could not establish database connection after startup retries');
}

export function startDatabaseWatchdog(): void {
  if (process.env.DB_WATCHDOG === 'false') return;

  let consecutiveFailures = 0;
  const maxFailures = Number(process.env.DB_WATCHDOG_MAX_FAILURES || 3);
  const intervalMs = Number(process.env.DB_WATCHDOG_INTERVAL_MS || 30_000);

  setInterval(async () => {
    let result = await pingDatabase();
    if (!result.ok) {
      console.warn('[db-watchdog] ping failed, attempting reconnect:', result.error?.slice(0, 160));
      result = await reconnectDatabase();
    }

    if (result.ok) {
      if (consecutiveFailures > 0) {
        console.log('[db-watchdog] database recovered');
      }
      consecutiveFailures = 0;
      return;
    }

    consecutiveFailures += 1;
    console.error(`[db-watchdog] failure ${consecutiveFailures}/${maxFailures}: ${result.error?.slice(0, 200)}`);

    if (consecutiveFailures >= maxFailures) {
      console.error('[db-watchdog] max failures reached — exiting so Docker can restart the BFF');
      process.exit(1);
    }
  }, intervalMs).unref();
}

export function redisHealth(): { ok: boolean; connected: boolean } {
  return { ok: isRedisConnected(), connected: isRedisConnected() };
}
