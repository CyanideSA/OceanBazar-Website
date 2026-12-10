import type { Request, Response, NextFunction } from 'express';
import { getRedisClient, isRedisConnected } from './redisClient';

interface CacheOptions {
  ttlSeconds: number;
  keyPrefix: string;
  /** When false, browsers / shared caches must not keep catalog payloads. */
  browserCache?: boolean;
}

/**
 * Express middleware that caches GET responses in Redis.
 * On cache hit, returns the cached JSON immediately.
 * On cache miss, intercepts res.json() to store the response before sending.
 */
export function cacheResponse(options: CacheOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') return next();
    if (!isRedisConnected()) return next();

    const key = `${options.keyPrefix}:${req.originalUrl}`;

    const swr = options.ttlSeconds * 2; // stale-while-revalidate = 2× TTL
    const cacheControl =
      options.browserCache === false
        ? 'private, no-store, no-cache, must-revalidate'
        : `public, max-age=${options.ttlSeconds}, stale-while-revalidate=${swr}`;

    try {
      const redis = await getRedisClient();
      const cached = await redis.get(key);

      if (cached) {
        res.setHeader('X-Cache', 'HIT');
        res.setHeader('Cache-Control', cacheControl);
        return res.json(JSON.parse(cached));
      }
    } catch {
      // Redis unavailable, proceed without cache
    }

    const originalJson = res.json.bind(res);
    res.json = function (body: any) {
      res.setHeader('X-Cache', 'MISS');
      res.setHeader('Cache-Control', cacheControl);
      // Store in Redis asynchronously (fire and forget)
      getRedisClient()
        .then((redis) => redis.setEx(key, options.ttlSeconds, JSON.stringify(body)))
        .catch(() => {});
      return originalJson(body);
    } as any;

    next();
  };
}

/**
 * Invalidate cache entries by prefix pattern.
 */
export async function invalidateCache(keyPrefix: string): Promise<number> {
  if (!isRedisConnected()) {
    return 0;
  }
  try {
    const redis = await getRedisClient();
    const keys = await redis.keys(`${keyPrefix}:*`);
    if (keys.length > 0) {
      await redis.del(keys);
    }
    return keys.length;
  } catch {
    return 0;
  }
}

const STOREFRONT_CATALOG_PREFIXES = [
  'bff:products',
  'bff:product-detail',
  'bff:product-compare',
  'bff:product-filters',
  'bff:top-brands',
  'bff:brands',
  'bff:categories',
] as const;

/** Drop every public catalog cache so CRM create/edit/delete/move shows on the storefront immediately. */
export async function invalidateStorefrontCatalogCache(): Promise<void> {
  await Promise.all(STOREFRONT_CATALOG_PREFIXES.map((prefix) => invalidateCache(prefix)));
}
