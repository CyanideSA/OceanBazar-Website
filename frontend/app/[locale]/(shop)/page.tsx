import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import HomePageContent from '@/components/home/HomePageContent';
import { fetchHomeCatalog } from '@/lib/fetchHomeCatalog';

export const revalidate = 30;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale === 'bn' ? 'bn' : 'en';
  const t = await getTranslations({ locale, namespace: 'home' });
  const pageUrl = `${SITE_URL}/${locale}`;
  return {
    title: t('hero.title'),
    description: t('hero.subtitle'),
    alternates: {
      canonical: pageUrl,
      languages: {
        en: `${SITE_URL}/en`,
        bn: `${SITE_URL}/bn`,
        'x-default': `${SITE_URL}/en`,
      },
    },
    openGraph: {
      url: pageUrl,
    },
  };
}

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  const catalog = await fetchHomeCatalog(params.locale);

  return <HomePageContent catalog={catalog} />;
}
