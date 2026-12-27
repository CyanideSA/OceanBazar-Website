import type { Metadata } from 'next';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
export const DEFAULT_OG_IMAGE = `${SITE_URL}/brand/og-image.png`;

export function normalizeOgImage(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return DEFAULT_OG_IMAGE;
  if (/^http:\/\/res\.cloudinary\.com\//i.test(raw)) {
    return raw.replace(/^http:\/\//i, 'https://');
  }
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${SITE_URL}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function stripHtml(html?: string | null): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface BilingualMetaInput {
  locale: string;
  /** Route path WITHOUT locale prefix, e.g. '' for home, '/flash-deals', '/product/abc' */
  path: string;
  title: string;
  description: string;
  image?: string | null;
  imageAlt?: string;
  type?: 'website' | 'article';
  keywords?: string[];
  noIndex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  other?: Record<string, string>;
}

export function buildBilingualMetadata(input: BilingualMetaInput): Metadata {
  const loc = input.locale === 'bn' ? 'bn' : 'en';
  const cleanPath = input.path === '/' ? '' : input.path.startsWith('/') || input.path === '' ? input.path : `/${input.path}`;
  const enUrl = `${SITE_URL}/en${cleanPath}`;
  const bnUrl = `${SITE_URL}/bn${cleanPath}`;
  const canonicalUrl = loc === 'bn' ? bnUrl : enUrl;
  const ogImage = normalizeOgImage(input.image);
  const fullTitle = input.title.includes('Blooming Buy') ? input.title : `${input.title} | Blooming Buy`;

  const ogBase: NonNullable<Metadata['openGraph']> = {
    type: input.type || 'website',
    locale: loc === 'bn' ? 'bn_BD' : 'en_US',
    alternateLocale: [loc === 'bn' ? 'en_US' : 'bn_BD'],
    url: canonicalUrl,
    siteName: 'Blooming Buy',
    title: fullTitle,
    description: input.description,
    images: [
      {
        url: ogImage,
        width: 1200,
        height: 630,
        alt: input.imageAlt || input.title,
      },
    ],
    ...(input.type === 'article' && input.publishedTime ? { publishedTime: input.publishedTime } : {}),
    ...(input.type === 'article' && input.modifiedTime ? { modifiedTime: input.modifiedTime } : {}),
  };

  return {
    title: input.title,
    description: input.description,
    ...(input.keywords?.length ? { keywords: input.keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
      languages: {
        en: enUrl,
        bn: bnUrl,
        'x-default': enUrl,
      },
    },
    robots: input.noIndex
      ? { index: false, follow: false, googleBot: { index: false, follow: false } }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    openGraph: ogBase,
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: input.description,
      images: [ogImage],
    },
    ...(input.other ? { other: input.other } : {}),
  };
}

export const NOINDEX_METADATA: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};
