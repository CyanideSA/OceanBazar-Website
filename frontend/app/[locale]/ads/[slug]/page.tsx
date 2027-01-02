import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AdsPageClient from '@/components/ads/AdsPageClient';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

export const revalidate = 30;

async function fetchAdsData(slug: string) {
  const res = await fetch(`${SERVER_API_URL}/api/ads-pages/${encodeURIComponent(slug)}`, {
    next: { revalidate: 30 },
  }).catch(() => null);
  if (!res || !res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data?.adsPage) return null;
  return data;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await fetchAdsData(slug);
  if (!data?.adsPage) return { title: 'Collection | Blooming Buy' };
  const isBn = locale === 'bn';
  const ap = data.adsPage;
  const title = (isBn ? ap.titleBn || ap.titleEn : ap.titleEn || ap.titleBn) || 'Curated Collection';
  const description =
    (isBn ? ap.subtitleBn || ap.subtitleEn : ap.subtitleEn || ap.subtitleBn) ||
    `Shop ${title} at Blooming Buy Bangladesh — 100% authentic products with nationwide Cash on Delivery.`;
  const heroImg =
    ap.bannerUrl ||
    data.flashSale?.bannerUrl ||
    data.products?.[0]?.primaryImage ||
    null;

  return buildBilingualMetadata({
    locale,
    path: `/ads/${slug}`,
    title,
    description,
    image: heroImg,
  });
}

export default async function AdsCampaignPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === 'bn' ? 'bn' : 'en';

  const data = await fetchAdsData(slug);
  if (!data?.adsPage) notFound();

  return (
    <AdsPageClient
      locale={locale}
      adsPage={data.adsPage}
      flashSale={data.flashSale || null}
      products={Array.isArray(data.products) ? data.products : []}
      showProductReviews={Boolean(data.showProductReviews)}
    />
  );
}
