import { NextResponse } from 'next/server';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';
import { SITE_URL, stripHtml } from '@/lib/seoMetadata';

export const revalidate = 3600;

async function safeJson(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const api = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://api:4000';

  const allProducts: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const d = await safeJson(`${api}/api/products?limit=100&page=${page}&sort=updatedAt_desc`);
    const list: any[] = d?.products ?? [];
    if (list.length === 0) break;
    allProducts.push(...list);
    if (list.length < 100) break;
  }

  const [blogData, extras] = await Promise.all([
    safeJson(`${api}/api/blog/posts?limit=48&page=1`),
    safeJson(`${api}/api/seo/sitemap-extras`),
  ]);

  const posts: any[] = blogData?.posts ?? [];
  const landingPages: any[] = extras?.landingPages ?? [];
  const adsPages: any[] = extras?.adsPages ?? [];

  const lines: string[] = [
    '# Blooming Buy — Complete Agent-Readable Catalog & Knowledge Index',
    '',
    `> Full live catalog snapshot for AI search engines (ChatGPT, Perplexity, Claude, Gemini, Microsoft Copilot) and shopping agents. Website: ${SITE_URL} | Support: contact@bloomingbuy.shop | Currency: BDT (৳) | Payment: Cash on Delivery across Bangladesh via Steadfast Courier | Free Shipping Threshold: ৳1,500 BDT.`,
    '',
    `## Active Product Catalog (${allProducts.length} Products)`,
    '',
  ];

  for (const p of allProducts) {
    const key = p.slug || p.id;
    const title = p.title || p.titleEn;
    if (!key || !title) continue;
    const retail = p.pricing?.retail?.price ?? p.price;
    const compareAt = p.pricing?.retail?.compareAt ?? p.compareAtPrice;
    const stock = Number(p.stock ?? p.stockQuantity ?? 1) > 0 ? 'In Stock' : 'Out of Stock';
    const desc = stripHtml(p.seoDescription || p.description || '').slice(0, 220);

    lines.push(`### ${title}`);
    lines.push(`- URL (EN): ${SITE_URL}/en/product/${encodeURIComponent(key)}`);
    lines.push(`- URL (BN): ${SITE_URL}/bn/product/${encodeURIComponent(key)}`);
    if (p.brand) lines.push(`- Brand: ${p.brand}`);
    if (p.categoryName || p.category?.nameEn) lines.push(`- Category: ${p.categoryName || p.category?.nameEn}`);
    if (retail != null) {
      const comp = compareAt && Number(compareAt) > Number(retail) ? ` (Original: ৳${Number(compareAt).toLocaleString('en-US')})` : '';
      lines.push(`- Price: ৳${Number(retail).toLocaleString('en-US')} BDT${comp}`);
    }
    lines.push(`- Availability: ${stock}`);
    if (desc) lines.push(`- Summary: ${desc}`);
    lines.push('');
  }

  if (landingPages.length > 0) {
    lines.push(`## Campaign Landing Pages (${landingPages.length})`);
    for (const lp of landingPages) {
      if (!lp?.slug) continue;
      lines.push(`- [${lp.titleEn || lp.slug}](${SITE_URL}/en/lp/${encodeURIComponent(lp.slug)})`);
    }
    lines.push('');
  }

  if (adsPages.length > 0) {
    lines.push(`## Curated Collection & Ads Pages (${adsPages.length})`);
    for (const ap of adsPages) {
      if (!ap?.slug) continue;
      lines.push(`- [${ap.titleEn || ap.slug}](${SITE_URL}/en/ads/${encodeURIComponent(ap.slug)})`);
    }
    lines.push('');
  }

  if (posts.length > 0) {
    lines.push(`## Blooming Blog Articles (${posts.length})`);
    for (const post of posts) {
      if (!post?.slug || !post?.title) continue;
      lines.push(`- [${post.title}](${SITE_URL}/en/blog/${encodeURIComponent(post.slug)}): ${stripHtml(post.excerpt || '').slice(0, 180)}`);
    }
    lines.push('');
  }

  lines.push(`Last updated: ${new Date().toISOString()}`);

  return new NextResponse(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
