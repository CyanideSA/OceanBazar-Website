import { prisma } from '../lib/prisma';
import { getPublicSeoVerificationConfig } from './growthOpsConfigService';

const SITE_URL = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
const SITE_HOST = SITE_URL.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');

export interface IndexNowResult {
  ok: boolean;
  status: number;
  submitted: number;
  keyLocation: string;
  message?: string;
}

export async function submitIndexNowUrls(urls: string[]): Promise<IndexNowResult> {
  const seo = await getPublicSeoVerificationConfig();
  const key = seo.indexNowKey;
  const keyLocation = `${SITE_URL}/indexnow-key.txt`;

  if (!seo.indexNowEnabled || !key || key.length < 8) {
    return {
      ok: false,
      status: 0,
      submitted: 0,
      keyLocation,
      message: 'IndexNow disabled or key not configured',
    };
  }

  const cleanUrls = Array.from(
    new Set(
      urls
        .map((u) => String(u || '').trim())
        .filter((u) => u.startsWith(SITE_URL)),
    ),
  ).slice(0, 100);

  if (cleanUrls.length === 0) {
    return { ok: true, status: 200, submitted: 0, keyLocation, message: 'No URLs to submit' };
  }

  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: SITE_HOST,
        key,
        keyLocation,
        urlList: cleanUrls,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return {
      ok: res.ok || res.status === 202,
      status: res.status,
      submitted: cleanUrls.length,
      keyLocation,
      message: res.ok || res.status === 202 ? 'Accepted by IndexNow (Bing, Copilot & partner engines)' : `HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      submitted: cleanUrls.length,
      keyLocation,
      message: err?.message || 'IndexNow request failed',
    };
  }
}

/** Fire-and-forget helper for product, blog, flash sale, LP, and Ads page publishes. */
export function pingIndexNowForPath(pathWithoutLocale: string): void {
  const clean = pathWithoutLocale === '/' ? '' : pathWithoutLocale.startsWith('/') ? pathWithoutLocale : `/${pathWithoutLocale}`;
  const urls = [`${SITE_URL}/en${clean}`, `${SITE_URL}/bn${clean}`];
  void submitIndexNowUrls(urls).catch(() => undefined);
}

/** Submit homepage + key hubs + most recently updated products, blogs, LPs, and Ads pages. */
export async function pingAllPriorityUrls(): Promise<IndexNowResult> {
  const urls: string[] = [
    `${SITE_URL}/en`,
    `${SITE_URL}/bn`,
    `${SITE_URL}/en/products`,
    `${SITE_URL}/bn/products`,
    `${SITE_URL}/en/flash-deals`,
    `${SITE_URL}/bn/flash-deals`,
    `${SITE_URL}/en/blog`,
    `${SITE_URL}/bn/blog`,
    `${SITE_URL}/en/bloom-points-guide`,
    `${SITE_URL}/bn/bloom-points-guide`,
    `${SITE_URL}/en/wholesale`,
    `${SITE_URL}/bn/wholesale`,
  ];

  try {
    const products = await prisma.product.findMany({
      where: { status: { in: ['active', 'published'] } },
      select: { id: true },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    for (const p of products) {
      urls.push(`${SITE_URL}/en/product/${p.id}`, `${SITE_URL}/bn/product/${p.id}`);
    }
  } catch { /* non-fatal */ }

  try {
    const posts = await prisma.blogPost.findMany({
      where: { status: 'published' },
      select: { slug: true },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    });
    for (const post of posts) {
      if (post.slug) urls.push(`${SITE_URL}/en/blog/${post.slug}`, `${SITE_URL}/bn/blog/${post.slug}`);
    }
  } catch { /* non-fatal */ }

  return submitIndexNowUrls(urls);
}
