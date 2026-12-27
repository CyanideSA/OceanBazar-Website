import { NextResponse } from 'next/server';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';
import { SITE_URL } from '@/lib/seoMetadata';

export const revalidate = 3600;

async function safeJson(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(6000) });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export async function GET() {
  const api = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://api:4000';
  const [catData, brandData, prodData, blogData, flashData] = await Promise.all([
    safeJson(`${api}/api/categories`),
    safeJson(`${api}/api/brands`),
    safeJson(`${api}/api/products?limit=24&page=1&sort=popular`),
    safeJson(`${api}/api/blog/posts?limit=12&page=1`),
    safeJson(`${api}/api/flash-sales/active?lang=en`),
  ]);

  const categories: any[] = (catData?.categories ?? (Array.isArray(catData) ? catData : [])).slice(0, 30);
  const brands: any[] = (brandData?.brands ?? (Array.isArray(brandData) ? brandData : [])).slice(0, 30);
  const products: any[] = prodData?.products ?? [];
  const posts: any[] = blogData?.posts ?? [];
  const campaigns: any[] = flashData?.campaigns ?? [];

  const lines: string[] = [
    '# Blooming Buy',
    '',
    '> Blooming Buy (bloomingbuy.shop) is a curated online beauty, skincare, press-on nails, ornaments, hair care, personal & household goods marketplace in Bangladesh. All prices are in Bangladeshi Taka (BDT / ৳), with Cash on Delivery nationwide via Steadfast Courier, free shipping on orders over ৳1,500, Bloom Points loyalty rewards, wholesale pricing for verified businesses, and bilingual English & Bangla shopping.',
    '',
    `- Website: ${SITE_URL}`,
    `- Languages: English (${SITE_URL}/en), Bangla (${SITE_URL}/bn)`,
    `- Currency: BDT (৳, Bangladeshi Taka)`,
    `- Payment: Cash on Delivery (inspect parcel on delivery before paying)`,
    `- Shipping: Nationwide Bangladesh via Steadfast Courier (Free delivery on orders ৳1,500+)`,
    `- Customer Support Email: contact@bloomingbuy.shop`,
    `- Full Catalog for AI Agents: ${SITE_URL}/llms-full.txt`,
    `- XML Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
    '## Key Storefront Pages',
    `- [Homepage (English)](${SITE_URL}/en): Featured collections, live flash deals, top brands, and Blooming Blog.`,
    `- [Homepage (Bangla)](${SITE_URL}/bn): ফুল বাংলা স্টোরফ্রন্ট অভিজ্ঞতা।`,
    `- [All Products](${SITE_URL}/en/products): Full searchable catalog with Banglish & typo-tolerant search and filters.`,
    `- [Flash Deals](${SITE_URL}/en/flash-deals): Time-limited flash sales with live countdown timers.`,
    `- [Categories](${SITE_URL}/en/categories): Browse skincare, press-on nails, hair care, ornaments, and personal essentials.`,
    `- [Top Brands](${SITE_URL}/en/products/top-brands): Authentic local and international brands.`,
    `- [Bloom Points Loyalty Guide](${SITE_URL}/en/bloom-points-guide): How to earn and redeem Bloom Points on every order, review, and referral.`,
    `- [Wholesale Hub](${SITE_URL}/en/wholesale): Tiered bulk & wholesale pricing for verified Bangladesh retailers and salons.`,
    `- [Blooming Blog](${SITE_URL}/en/blog): Beauty routines, skincare tips, nail care guides, and product spotlights.`,
    `- [Track Your Order](${SITE_URL}/en/order-tracking): Live courier shipment timeline and status updates.`,
    `- [Contact Us](${SITE_URL}/en/contact): Customer support and business inquiries.`,
    '',
    '## Policies',
    `- [Shipping Policy](${SITE_URL}/en/policies/shipping): Dhaka & nationwide Steadfast delivery rates and timelines.`,
    `- [Return Policy](${SITE_URL}/en/policies/returns): Easy return eligibility and step-by-step instructions.`,
    `- [Refund Policy](${SITE_URL}/en/policies/refunds): Refund processing details.`,
    `- [Privacy Policy](${SITE_URL}/en/policies/privacy): Customer data protection policy.`,
    `- [Terms & Conditions](${SITE_URL}/en/policies/terms): Storefront terms of service.`,
    '',
  ];

  if (campaigns.length > 0) {
    lines.push('## Active Flash Sales');
    for (const c of campaigns) {
      const s = c?.sale;
      if (!s) continue;
      lines.push(`- [${s.name}](${SITE_URL}/en/flash-deals?sale=${encodeURIComponent(s.id)}): ${s.banner_text || 'Limited-time discounts'} (ends ${s.ends_at})`);
    }
    lines.push('');
  }

  if (categories.length > 0) {
    lines.push('## Categories');
    for (const cat of categories) {
      const name = cat.nameEn || cat.name || cat.title;
      if (!cat.id || !name) continue;
      const bn = cat.nameBn ? ` (${cat.nameBn})` : '';
      lines.push(`- [${name}${bn}](${SITE_URL}/en/products?category=${encodeURIComponent(cat.id)})`);
    }
    lines.push('');
  }

  if (brands.length > 0) {
    lines.push('## Brands');
    for (const b of brands) {
      const name = b.nameEn || b.name;
      const key = b.slug || b.id;
      if (!key || !name) continue;
      lines.push(`- [${name}](${SITE_URL}/en/products?brand=${encodeURIComponent(key)})`);
    }
    lines.push('');
  }

  if (products.length > 0) {
    lines.push('## Popular Products (Live BDT Pricing)');
    for (const p of products) {
      const key = p.slug || p.id;
      const title = p.title || p.titleEn;
      const price = p.pricing?.retail?.price ?? p.price;
      if (!key || !title) continue;
      const priceStr = price != null ? ` — ৳${Number(price).toLocaleString('en-US')} BDT` : '';
      const brandStr = p.brand ? ` (${p.brand})` : '';
      lines.push(`- [${title}](${SITE_URL}/en/product/${encodeURIComponent(key)})${brandStr}${priceStr}`);
    }
    lines.push('');
  }

  if (posts.length > 0) {
    lines.push('## Blooming Blog Guides');
    for (const post of posts) {
      if (!post.slug || !post.title) continue;
      const excerpt = post.excerpt ? `: ${String(post.excerpt).slice(0, 140)}` : '';
      lines.push(`- [${post.title}](${SITE_URL}/en/blog/${encodeURIComponent(post.slug)})${excerpt}`);
    }
    lines.push('');
  }

  lines.push(`Last generated: ${new Date().toISOString()}`);

  return new NextResponse(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
