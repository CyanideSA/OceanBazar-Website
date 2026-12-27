import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

/** Match ProductSection collection keys + extras used by `/products/[collection]` client page */
const COLLECTION_KEYS = [
  'featured',
  'top-trending',
  'latest',
  'best-rated',
  'best-seller',
  'most-sold',
  'beauty',
  'gadgets',
  'home',
  'kids',
  'more-for-you',
] as const;

const COLLECTION_TITLES: Record<string, { en: string; bn: string }> = {
  featured: { en: 'Featured Products', bn: 'ফিচার্ড পণ্যসমূহ' },
  'top-trending': { en: 'Top Trending Products', bn: 'শীর্ষ ট্রেন্ডিং পণ্য' },
  latest: { en: 'Latest Arrivals', bn: 'নতুন আগমন' },
  'best-rated': { en: 'Best Rated Products', bn: 'সেরা রেটেড পণ্য' },
  'best-seller': { en: 'Best Sellers', bn: 'বেস্টসেলার পণ্য' },
  'most-sold': { en: 'Most Sold Products', bn: 'সর্বাধিক বিক্রিত পণ্য' },
  beauty: { en: 'Beauty & Skincare', bn: 'বিউটি ও স্কিনকেয়ার' },
  'more-for-you': { en: 'More Products For You', bn: 'আপনার জন্য আরও পণ্য' },
};

export function generateStaticParams() {
  return COLLECTION_KEYS.map((collection) => ({ collection }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; collection: string }>;
}): Promise<Metadata> {
  const { locale, collection } = await params;
  const isBn = locale === 'bn';
  const label =
    COLLECTION_TITLES[collection]?.[isBn ? 'bn' : 'en'] ||
    collection.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const description = isBn
    ? `Blooming Buy বাংলাদেশের ${label} কালেকশন দেখুন — ১০০% আসল পণ্য ও সারা দেশে ক্যাশ অন ডেলিভারি।`
    : `Shop ${label} at Blooming Buy Bangladesh — 100% authentic curated picks with fast Cash on Delivery.`;

  return buildBilingualMetadata({
    locale,
    path: `/products/${collection}`,
    title: label,
    description,
  });
}

export default function ProductsCollectionLayout({ children }: { children: ReactNode }) {
  return children;
}
