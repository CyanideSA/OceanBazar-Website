import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LandingPageClient from '@/components/lp/LandingPageClient';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const revalidate = 30;

async function fetchLpData(slug: string) {
  const res = await fetch(`${SERVER_API_URL}/api/landing-pages/${encodeURIComponent(slug)}`, {
    next: { revalidate: 30 },
  }).catch(() => null);
  if (!res || !res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data?.landingPage || !data?.product) return null;
  return data;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchLpData(slug);
  if (!data) return { title: 'Blooming Buy' };
  const productTitle = String(data.product?.titleEn || data.landingPage?.titleEn || 'Blooming Buy').trim();
  const primaryImage = data.product?.assets?.[0]?.url || 'https://bloomingbuy.shop/brand/og-image.png';
  const desc =
    data.landingPage?.subtitleEn ||
    `Shop ${productTitle} at Blooming Buy — 100% Authentic · Fast Cash on Delivery across Bangladesh.`;
  return {
    title: `${productTitle} | Blooming Buy`,
    description: desc,
    openGraph: {
      title: `${productTitle} | Blooming Buy`,
      description: desc,
      images: [primaryImage],
    },
  };
}

export default async function SingleProductLandingPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === 'bn' ? 'bn' : 'en';

  const data = await fetchLpData(slug);
  if (!data) notFound();

  return <LandingPageClient locale={locale} data={data} />;
}
