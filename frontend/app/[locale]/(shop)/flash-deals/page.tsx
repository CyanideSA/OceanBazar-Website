import { Suspense } from 'react';
import type { Metadata } from 'next';
import FlashDealsPageClient from '@/components/flash-sale/FlashDealsPageClient';
import { fetchFlashDealsPage } from '@/lib/fetchStorefrontCatalog';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const saleId = first(sp.sale).trim() || null;
  const isBn = locale === 'bn';
  const payload = await fetchFlashDealsPage(locale, saleId).catch(() => null);
  const activeSale = payload?.campaigns?.[0]?.sale;
  const bannerCfg = (activeSale?.banner_config || {}) as { imageUrl?: string };
  const title = activeSale?.name
    ? `${activeSale.name} — ${isBn ? 'ফ্ল্যাশ ডিল' : 'Flash Deals'}`
    : isBn
      ? 'লাইভ ফ্ল্যাশ ডিল ও সীমিত সময়ের অফার'
      : 'Live Flash Deals & Limited-Time Offers';
  const description =
    activeSale?.banner_text ||
    (isBn
      ? 'Blooming Buy ফ্ল্যাশ সেলে সীমিত সময়ের বিশাল ডিসকাউন্ট! আসল পণ্য, ক্যাশ অন ডেলিভারি সারা বাংলাদেশে।'
      : 'Shop limited-time Flash Deals at Blooming Buy Bangladesh. Exclusive discounts on authentic skincare, nails & essentials with Cash on Delivery.');

  return buildBilingualMetadata({
    locale,
    path: '/flash-deals',
    title,
    description,
    image: bannerCfg.imageUrl || (activeSale as { banner_url?: string } | undefined)?.banner_url || null,
  });
}

export default async function FlashDealsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  const sale = first(sp.sale).trim() || null;
  const initialPayload = await fetchFlashDealsPage(locale, sale);


  return (
    <Suspense fallback={<div className="section-padding container-tight min-h-[50vh] animate-pulse rounded-2xl bg-muted/30" />}>
      <FlashDealsPageClient initialPayload={initialPayload} />
    </Suspense>
  );
}
