import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import HomePageContent from '@/components/home/HomePageContent';
import { HomeWebPageJsonLd } from '@/components/seo/JsonLd';
import { fetchHomeCatalog } from '@/lib/fetchHomeCatalog';

export const revalidate = 30;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale === 'bn' ? 'bn' : 'en';
  const isBn = locale === 'bn';
  const t = await getTranslations({ locale, namespace: 'home' });
  const pageUrl = `${SITE_URL}/${locale}`;
  const title = isBn
    ? 'Blooming Buy — কোয়ালিটি ও আস্থার অনলাইন শপ বাংলাদেশ'
    : 'Blooming Buy — Quality & Integrity | Online Shop Bangladesh';
  const description = t('hero.subtitle');

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
      languages: {
        en: `${SITE_URL}/en`,
        bn: `${SITE_URL}/bn`,
        'x-default': `${SITE_URL}/en`,
      },
    },
    other: {
      thumbnail: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
    },
    openGraph: {
      type: 'website',
      url: pageUrl,
      siteName: 'Blooming Buy',
      locale: isBn ? 'bn_BD' : 'en_US',
      title,
      description,
      images: [
        { url: `${SITE_URL}/brand/og-image.png`, width: 1200, height: 630, alt: 'Blooming Buy — Quality & Integrity' },
        { url: `${SITE_URL}/brand/blooming-buy-logo-square.png`, width: 1200, height: 1200, alt: 'Blooming Buy Logo' },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${SITE_URL}/brand/og-image.png`],
    },
  };
}

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  const catalog = await fetchHomeCatalog(params.locale);

  return (
    <>
      <HomeWebPageJsonLd locale={params.locale} />
      <h1 className="sr-only">
        {params.locale === 'bn'
          ? 'Blooming Buy — বাংলাদেশের আসল স্কিনকেয়ার, প্রেস-অন নেলস, হেয়ার কেয়ার ও গহনা'
          : 'Blooming Buy — Authentic Skincare, Press-On Nails, Hair Care & Ornaments in Bangladesh'}
      </h1>
      <HomePageContent catalog={catalog} />
    </>
  );
}
