import type { MetadataRoute } from 'next';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';
import { shouldSkipLoopbackBffDuringBuild } from '@/lib/shouldSkipLoopbackBffDuringBuild';

export const dynamic = 'force-dynamic';
export const revalidate = 1800;

const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
const LOCALES = ['en', 'bn'] as const;

async function safeFetch(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

function addBilingualUrl(
  entries: MetadataRoute.Sitemap,
  path: string,
  lastModified: Date,
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
  priority: number,
) {
  const clean = path === '/' ? '' : path;
  const enUrl = `${BASE_URL}/en${clean}`;
  const bnUrl = `${BASE_URL}/bn${clean}`;
  const languages = {
    en: enUrl,
    bn: bnUrl,
    'x-default': enUrl,
  };
  for (const locale of LOCALES) {
    entries.push({
      url: locale === 'bn' ? bnUrl : enUrl,
      lastModified,
      changeFrequency,
      priority,
      alternates: { languages },
    });
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticPages: Array<{
    path: string;
    priority: number;
    freq: MetadataRoute.Sitemap[number]['changeFrequency'];
  }> = [
    { path: '', priority: 1.0, freq: 'daily' },
    { path: '/products', priority: 0.95, freq: 'daily' },
    { path: '/flash-deals', priority: 0.92, freq: 'daily' },
    { path: '/products/top-brands', priority: 0.85, freq: 'weekly' },
    { path: '/products/best-rated', priority: 0.85, freq: 'daily' },
    { path: '/products/top-trending', priority: 0.85, freq: 'daily' },
    { path: '/products/featured', priority: 0.85, freq: 'daily' },
    { path: '/blog', priority: 0.88, freq: 'daily' },
    { path: '/bloom-points-guide', priority: 0.82, freq: 'monthly' },
    { path: '/wholesale', priority: 0.8, freq: 'weekly' },
    { path: '/why-bloomingbuy', priority: 0.78, freq: 'monthly' },
    { path: '/order-tracking', priority: 0.65, freq: 'monthly' },
    { path: '/contact', priority: 0.65, freq: 'monthly' },
    { path: '/policies', priority: 0.5, freq: 'monthly' },
    { path: '/policies/terms', priority: 0.45, freq: 'monthly' },
    { path: '/policies/privacy', priority: 0.45, freq: 'monthly' },
    { path: '/policies/returns', priority: 0.45, freq: 'monthly' },
    { path: '/policies/refunds', priority: 0.45, freq: 'monthly' },
    { path: '/policies/shipping', priority: 0.45, freq: 'monthly' },
    { path: '/policies/warranty', priority: 0.4, freq: 'monthly' },
  ];

  const entries: MetadataRoute.Sitemap = [];
  const apiBase = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || '';

  for (const { path, priority, freq } of staticPages) {
    addBilingualUrl(entries, path, now, freq, priority);
  }

  if (!apiBase || shouldSkipLoopbackBffDuringBuild()) return entries;

  // 1. All published/active products (paginated, canonical slug || id)
  try {
    let page = 1;
    let hasMore = true;
    const seen = new Set<string>();
    while (hasMore && page <= 100) {
      const data = await safeFetch(`${apiBase}/api/products?limit=100&page=${page}&sort=updatedAt_desc`);
      const products: any[] = data?.products ?? [];
      if (products.length === 0) break;
      for (const p of products) {
        const key = String(p.slug || p.id || '').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const lastMod = new Date(p.updatedAt ?? p.createdAt ?? Date.now());
        const prio = p.isBestSeller ? 0.9 : p.isFeatured ? 0.86 : 0.78;
        addBilingualUrl(entries, `/product/${encodeURIComponent(key)}`, lastMod, 'weekly', prio);
      }
      hasMore = products.length === 100;
      page++;
    }
  } catch { /* ignore */ }

  // 2. Categories & Brands
  try {
    const [catData, brandData] = await Promise.all([
      safeFetch(`${apiBase}/api/categories`),
      safeFetch(`${apiBase}/api/brands`),
    ]);
    const categories: any[] = catData?.categories ?? (Array.isArray(catData) ? catData : []);
    for (const cat of categories) {
      if (!cat?.id) continue;
      addBilingualUrl(entries, `/products?category=${encodeURIComponent(cat.id)}`, now, 'weekly', 0.76);
    }
    const brands: any[] = brandData?.brands ?? (Array.isArray(brandData) ? brandData : []);
    for (const brand of brands) {
      const key = brand?.slug || brand?.id;
      if (!key) continue;
      addBilingualUrl(entries, `/products?brand=${encodeURIComponent(key)}`, now, 'weekly', 0.72);
    }
  } catch { /* ignore */ }

  // 3. Blooming Blog groups & ALL published posts (paginated)
  try {
    const groupsData = await safeFetch(`${apiBase}/api/blog/groups`);
    const groups: any[] = groupsData?.groups ?? [];
    for (const g of groups) {
      if (!g?.slug) continue;
      addBilingualUrl(entries, `/blog/group/${encodeURIComponent(g.slug)}`, now, 'weekly', 0.74);
    }

    let blogPage = 1;
    let moreBlogs = true;
    const seenPosts = new Set<string>();
    while (moreBlogs && blogPage <= 50) {
      const postsData = await safeFetch(`${apiBase}/api/blog/posts?limit=48&page=${blogPage}`);
      const blogPosts: any[] = postsData?.posts ?? [];
      if (blogPosts.length === 0) break;
      for (const post of blogPosts) {
        if (!post?.slug || seenPosts.has(post.slug)) continue;
        seenPosts.add(post.slug);
        addBilingualUrl(
          entries,
          `/blog/${encodeURIComponent(post.slug)}`,
          new Date(post.updatedAt ?? post.publishedAt ?? Date.now()),
          'weekly',
          post.isPinned ? 0.86 : 0.8,
        );
      }
      moreBlogs = blogPosts.length === 48;
      blogPage++;
    }
  } catch { /* ignore */ }

  // 4. Published Landing Pages (/lp/{slug}) & Ads Pages (/ads/{slug})
  try {
    const extras = await safeFetch(`${apiBase}/api/seo/sitemap-extras`);
    for (const lp of extras?.landingPages ?? []) {
      if (!lp?.slug) continue;
      addBilingualUrl(
        entries,
        `/lp/${encodeURIComponent(lp.slug)}`,
        new Date(lp.updatedAt ?? Date.now()),
        'weekly',
        0.84,
      );
    }
    for (const ap of extras?.adsPages ?? []) {
      if (!ap?.slug) continue;
      addBilingualUrl(
        entries,
        `/ads/${encodeURIComponent(ap.slug)}`,
        new Date(ap.updatedAt ?? Date.now()),
        'weekly',
        0.82,
      );
    }
  } catch { /* ignore */ }

  return entries;
}
