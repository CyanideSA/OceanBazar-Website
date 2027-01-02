import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return buildBilingualMetadata({
    locale,
    path: '/contact',
    title: t('title'),
    description: t('intro'),
  });
}

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
