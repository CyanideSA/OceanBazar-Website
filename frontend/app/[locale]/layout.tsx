import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import Providers from '@/components/shared/Providers';
import { OrganizationJsonLd, WebSiteJsonLd } from '@/components/seo/JsonLd';
import { fetchStorefrontSettings } from '@/lib/fetchStorefrontCatalog';
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt';

const locales = ['en', 'bn'];

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const isBn = locale === 'bn';
  const settings = (await fetchStorefrontSettings().catch(() => ({}))) as {
    seoVerification?: { google?: string; bing?: string };
  };
  const googleToken =
    settings?.seoVerification?.google || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '';
  const bingToken =
    settings?.seoVerification?.bing || process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || '';

  const defaultTitle = isBn
    ? 'Blooming Buy — কোয়ালিটি ও আস্থার অনলাইন শপ বাংলাদেশ'
    : 'Blooming Buy — Quality & Integrity | Online Shop Bangladesh';
  const defaultDesc = isBn
    ? 'Blooming Buy — বাংলাদেশের আসল স্কিনকেয়ার, প্রেস-অন নখ, গহনা ও পার্সোনাল কেয়ার শপ। ক্যাশ অন ডেলিভারি ও সারা দেশে দ্রুত ডেলিভারি।'
    : 'Blooming Buy — Curated skincare, press-on nails, ornaments, hair care & essentials in Bangladesh. Genuine products in BDT with nationwide Cash on Delivery.';

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: defaultTitle,
      template: '%s | Blooming Buy',
    },
    description: defaultDesc,
    keywords: [
      'Blooming Buy',
      'BloomingBuy',
      'bloomingbuy.shop',
      'online shop bangladesh',
      'বাংলাদেশ অনলাইন শপ',
      'press on nails bangladesh',
      'skincare bangladesh',
      'sheet mask',
      'ornaments bangladesh',
      'wholesale bangladesh',
    ],
    authors: [{ name: 'Blooming Buy', url: SITE_URL }],
    creator: 'Blooming Buy',
    publisher: 'Blooming Buy',
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
    ...(googleToken || bingToken
      ? {
          verification: {
            ...(googleToken ? { google: googleToken } : {}),
            ...(bingToken ? { other: { 'msvalidate.01': bingToken } } : {}),
          },
        }
      : {}),
    other: {
      thumbnail: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
    },
    openGraph: {
      type: 'website',
      locale: isBn ? 'bn_BD' : 'en_US',
      alternateLocale: [isBn ? 'en_US' : 'bn_BD'],
      url: `${SITE_URL}/${isBn ? 'bn' : 'en'}`,
      siteName: 'Blooming Buy',
      title: defaultTitle,
      description: defaultDesc,
      images: [
        { url: '/brand/og-image.png', width: 1200, height: 630, alt: 'Blooming Buy — Quality & Integrity' },
        { url: '/brand/blooming-buy-logo-square.png', width: 1200, height: 1200, alt: 'Blooming Buy Logo' },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: defaultTitle,
      description: defaultDesc,
      images: ['/brand/og-image.png'],
    },
  };
}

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
  const [messages, settings] = await Promise.all([
    getMessages({ locale }),
    fetchStorefrontSettings().catch(() => ({} as { facebookUrl?: string; instagramUrl?: string; youtubeUrl?: string; twitterUrl?: string })),
  ]);
  const sameAs = [settings.facebookUrl, settings.instagramUrl, settings.youtubeUrl, settings.twitterUrl].filter(
    (u): u is string => Boolean(u && typeof u === 'string'),
  );

  return (
    <>
      {/* SEO JSON-LD — injected into <body> as Next.js recommends for RSC */}
      <OrganizationJsonLd sameAs={sameAs} />
      <WebSiteJsonLd />

      <NextIntlClientProvider messages={messages}>
        <Providers>
          {children}
          {/* Smart mobile app download prompt — shown after 5s on first visit */}
          <PwaInstallPrompt />
        </Providers>
      </NextIntlClientProvider>
    </>
  );
}

