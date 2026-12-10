import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'wholesale' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

export default function WholesaleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
