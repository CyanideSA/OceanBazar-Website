import { notFound } from 'next/navigation';
import LandingPageClient from '@/components/lp/LandingPageClient';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const revalidate = 30;

export default async function SingleProductLandingPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === 'bn' ? 'bn' : 'en';

  const res = await fetch(`${SERVER_API_URL}/api/landing-pages/${encodeURIComponent(slug)}`, {
    next: { revalidate: 30 },
  }).catch(() => null);

  if (!res || !res.ok) notFound();
  const data = await res.json();
  if (!data?.landingPage || !data?.product) notFound();

  return <LandingPageClient locale={locale} data={data} />;
}
