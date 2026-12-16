import type { MetadataRoute } from 'next';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';
import { shouldSkipLoopbackBffDuringBuild } from '@/lib/shouldSkipLoopbackBffDuringBuild';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
const LOCALES = ['en', 'bn'];

async function safeFetch(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages = [
    { path: '',               priority: 1.0, freq: 'daily' as const },
    { path: '/products',      priority: 0.9, freq: 'daily' as const },
    { path: '/blog',          priority: 0.85, freq: 'daily' as const },
    { path: '/flash-deals',   priority: 0.9, freq: 'daily' as const },
    { path: '/wholesale',     priority: 0.8, freq: 'weekly' as const },
    { path: '/order-tracking',priority: 0.6, freq: 'monthly' as const },
    { path: '/contact',       priority: 0.6, freq: 'monthly' as const },
    { path: '/policies/terms',    priority: 0.4, freq: 'monthly' as const },
    { path: '/policies/privacy',  priority: 0.4, freq: 'monthly' as const },
    { path: '/policies/returns',  priority: 0.4, freq: 'monthly' as const },
    { path: '/policies/refunds',  priority: 0.4, freq: 'monthly' as const },
    { path: '/policies/shipping', priority: 0.4, freq: 'monthly' as const },
  ];

  const entries: MetadataRoute.Sitemap = [];
  const apiBase = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || '';

  for (const locale of LOCALES) {
    for (const { path, priority, freq } of staticPages) {
      entries.push({ url: `${BASE_URL}/${locale}${path}`, lastModified: new Date(), changeFrequency: freq, priority });
    }
  }

  if (!apiBase || shouldSkipLoopbackBffDuringBuild()) return entries;

  // All published/active products
  try {
    let page = 1;
    let hasMore = true;
    while (hasMore && page <= 100) {
      const data = await safeFetch(`${apiBase}/api/products?limit=100&page=${page}&sort=updatedAt_desc`);
      const products: any[] = data?.products ?? [];
      if (products.length === 0) { hasMore = false; break; }
      for (const p of products) {
        const pid = p.id || p.slug;
        if (!pid) continue;
        for (const locale of LOCALES) {
          entries.push({
            url: `${BASE_URL}/${locale}/product/${pid}`,
            lastModified: new Date(p.updatedAt ?? p.createdAt ?? Date.now()),
            changeFrequency: 'weekly',
            priority: p.isBestSeller ? 0.9 : p.isFeatured ? 0.85 : 0.75,
          });
        }
      }
      hasMore = products.length === 100;
      page++;
    }
  } catch { /* ignore */ }

  // Categories
  try {
    const catData = await safeFetch(`${apiBase}/api/categories`);
    const categories: any[] = catData?.categories ?? catData ?? [];
    for (const cat of categories) {
      if (!cat?.id) continue;
      for (const locale of LOCALES) {
        entries.push({
          url: `${BASE_URL}/${locale}/products?category=${encodeURIComponent(cat.id)}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.75,
        });
      }
    }
  } catch { /* ignore */ }

  // Brands
  try {
    const brandData = await safeFetch(`${apiBase}/api/brands`);
    const brands: any[] = brandData?.brands ?? brandData ?? [];
    for (const brand of brands) {
      const key = brand?.slug || brand?.id;
      if (!key) continue;
      for (const locale of LOCALES) {
        entries.push({
          url: `${BASE_URL}/${locale}/products?brand=${encodeURIComponent(key)}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }
    }
  } catch { /* ignore */ }

  // Blooming Blog groups & published posts
  try {
    const [groupsData, postsData] = await Promise.all([
      safeFetch(`${apiBase}/api/blog/groups`),
      safeFetch(`${apiBase}/api/blog/posts?limit=48&page=1`),
    ]);
    const groups: any[] = groupsData?.groups ?? [];
    for (const g of groups) {
      if (!g?.slug) continue;
      for (const locale of LOCALES) {
        entries.push({
          url: `${BASE_URL}/${locale}/blog/group/${encodeURIComponent(g.slug)}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.72,
        });
      }
    }
    const blogPosts: any[] = postsData?.posts ?? [];
    for (const post of blogPosts) {
      if (!post?.slug) continue;
      for (const locale of LOCALES) {
        entries.push({
          url: `${BASE_URL}/${locale}/blog/${encodeURIComponent(post.slug)}`,
          lastModified: new Date(post.updatedAt ?? post.publishedAt ?? Date.now()),
          changeFrequency: 'weekly',
          priority: post.isPinned ? 0.85 : 0.78,
        });
      }
    }
  } catch { /* ignore */ }

  return entries;
}
