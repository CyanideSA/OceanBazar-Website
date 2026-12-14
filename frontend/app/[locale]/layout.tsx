import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import Providers from '@/components/shared/Providers';
import { OrganizationJsonLd, WebSiteJsonLd } from '@/components/seo/JsonLd';
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt';

const locales = ['en', 'bn'];

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Blooming Buy — Quality & Integrity',
    template: '%s | Blooming Buy',
  },
  description:
    'Blooming Buy — বাংলাদেশের পার্সোনাল ও ঘরের জিনিসের দোকান। আসল পণ্য, টাকায় দাম, সারা দেশে ডেলিভারি। Quality & Integrity.',
  keywords: [
    'Blooming Buy', 'online shop bangladesh', 'বাংলাদেশ অনলাইন শপ',
    'press on nails bangladesh', 'sheet mask', 'wholesale bangladesh',
  ],
  authors: [{ name: 'Blooming Buy', url: SITE_URL }],
  creator: 'Blooming Buy',
  publisher: 'Blooming Buy',
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  openGraph: {
    type: 'website',
    locale: 'bn_BD',
    alternateLocale: 'en_US',
    url: SITE_URL,
    siteName: 'Blooming Buy',
    title: 'Blooming Buy — Quality & Integrity',
    description: 'Genuine personal and household goods in Bangladesh. Quality & Integrity.',
    images: [{ url: '/brand/og-image.png', width: 1200, height: 630, alt: 'Blooming Buy' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Blooming Buy',
    description: 'Quality & Integrity. Personal and household goods in Bangladesh.',
    images: ['/brand/og-image.png'],
  },
  alternates: {
    canonical: SITE_URL,
    languages: { en: `${SITE_URL}/en`, bn: `${SITE_URL}/bn` },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf7fb' },
    { media: '(prefers-color-scheme: dark)', color: '#140a1c' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default async function LocaleLayout(
  props: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
  }
) {
  const params = await props.params;

  const {
    children
  } = props;

  const { locale } = params;

  if (!locales.includes(locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages({ locale });

  return (
    <>
      {/* SEO JSON-LD — injected into <body> as Next.js recommends for RSC */}
      <OrganizationJsonLd />
      <WebSiteJsonLd />

      <NextIntlClientProvider messages={messages}>
        <Providers>{children}</Providers>
      </NextIntlClientProvider>

      {/* PWA install prompt — shown after 5s on first visit */}
      <PwaInstallPrompt />
    </>
  );
}

