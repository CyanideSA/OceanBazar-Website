import { notFound } from 'next/navigation';
import AdsPageClient from '@/components/ads/AdsPageClient';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const revalidate = 30;

export default async function AdsCampaignPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === 'bn' ? 'bn' : 'en';

  const res = await fetch(`${SERVER_API_URL}/api/ads-pages/${encodeURIComponent(slug)}`, {
    next: { revalidate: 30 },
  }).catch(() => null);

  if (!res || !res.ok) notFound();
  const data = await res.json();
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
