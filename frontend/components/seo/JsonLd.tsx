/**
 * JSON-LD structured data components for SEO rich snippets.
 * Used on product pages, homepage, and category pages.
 * Helps Google show price, rating, availability in search results.
 */

import type { Product } from '@/types';

/** Live storefront origin — structured data must reference the real domain. */
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

// ─── Organization (homepage) ──────────────────────────────────────────────────

export function OrganizationJsonLd({ sameAs = [] }: { sameAs?: string[] }) {
  const cleanSameAs = sameAs
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u) && !u.toLowerCase().includes('oceanbazar'));

  const logoObject = {
    '@type': 'ImageObject',
    '@id': `${SITE_URL}/#logo`,
    url: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
    contentUrl: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
    width: 1200,
    height: 1200,
    caption: 'Blooming Buy — Quality & Integrity',
  };

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: 'Blooming Buy',
    alternateName: ['BloomingBuy', 'Blooming Buy Bangladesh', 'BloomingBuy Shop'],
    url: SITE_URL,
    logo: logoObject,
    image: [
      `${SITE_URL}/brand/blooming-buy-logo-square.png`,
      `${SITE_URL}/brand/og-image.png`,
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      email: 'contact@bloomingbuy.shop',
      url: `${SITE_URL}/en/contact`,
      contactType: 'customer service',
      areaServed: 'BD',
      availableLanguage: ['Bengali', 'English'],
    },
  };
  if (cleanSameAs.length > 0) {
    data.sameAs = cleanSameAs;
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── WebSite + Sitelinks SearchBox ───────────────────────────────────────────

export function WebSiteJsonLd() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: 'Blooming Buy',
    alternateName: 'BloomingBuy',
    url: SITE_URL,
    publisher: { '@id': `${SITE_URL}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/en/products?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── Homepage WebPage primaryImageOfPage (Ensures Google SERP shows Blooming Buy Logo) ──

export function HomeWebPageJsonLd({ locale = 'en' }: { locale?: string }) {
  const pageUrl = `${SITE_URL}/${locale === 'bn' ? 'bn' : 'en'}`;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${pageUrl}#webpage`,
    url: pageUrl,
    name:
      locale === 'bn'
        ? 'Blooming Buy — কোয়ালিটি ও আস্থার অনলাইন শপ বাংলাদেশ'
        : 'Blooming Buy — Quality & Integrity | Online Shop Bangladesh',
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#organization` },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
      width: 1200,
      height: 1200,
      caption: 'Blooming Buy Logo',
    },
    thumbnailUrl: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
    image: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── Product rich snippet ─────────────────────────────────────────────────────

interface ProductJsonLdProps {
  product: Product & {
    description?: string;
    images?: string[];
    ratingAvg?: number | null;
    reviewCount?: number;
    brand?: string;
    sku?: string;
    stock?: number;
  };
  locale?: string;
  includeReviews?: boolean;
}

export function ProductJsonLd({ product, locale = 'en', includeReviews = false }: ProductJsonLdProps) {
  const baseUrl = SITE_URL;
  const productUrl = `${baseUrl}/${locale}/product/${(product as { slug?: string }).slug || product.id}`;
  const price = product.pricing?.retail?.price ?? 0;
  const compareAt = product.pricing?.retail?.compareAt;
  const stock = product.stock ?? (product as { stockQuantity?: number }).stockQuantity ?? 1;
  const sku =
    product.sku ||
    (product as { mpn?: string }).mpn ||
    null;
  const ratingAvg =
    product.ratingAvg ??
    (product as { rating?: number }).rating ??
    null;
  const reviewCount =
    product.reviewCount ??
    (product as { reviewsCount?: number }).reviewsCount ??
    0;

  const offers: Record<string, unknown> = {
    '@type': 'Offer',
    url: productUrl,
    priceCurrency: 'BDT',
    price: Number(price).toFixed(2),
    availability:
      Number(stock) > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: {
      '@type': 'Organization',
      name: 'Blooming Buy',
    },
    priceValidUntil: new Date(Date.now() + 30 * 86400_000).toISOString().split('T')[0],
  };

  if (sku) {
    offers.sku = sku;
  }

  offers.hasMerchantReturnPolicy = {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'BD',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 7,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/FreeReturn',
  };

  offers.shippingDetails = {
    '@type': 'OfferShippingDetails',
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: 'BD',
    },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 4, unitCode: 'DAY' },
    },
  };

  if (compareAt && compareAt > price) {
    offers.priceSpecification = {
      '@type': 'UnitPriceSpecification',
      price: Number(price).toFixed(2),
      priceCurrency: 'BDT',
    };
  }

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: (product.description ?? product.title).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 5000) || product.title,
    url: productUrl,
    offers,
  };

  const toHttps = (u: string) => u.replace(/^http:\/\/res\.cloudinary\.com\//i, 'https://res.cloudinary.com/');
  const imageUrls = (product.images ?? [])
    .filter((img: any) => typeof img === 'string' || (img && (img.mediaType ?? 'image') === 'image'))
    .map((img: any) => toHttps(typeof img === 'string' ? img : img.url))
    .filter(Boolean);

  if (imageUrls.length > 0) {
    data.image = imageUrls;
  } else if (product.primaryImage) {
    data.image = toHttps(product.primaryImage);
  }

  const brandDetailName = (product as { brandDetail?: { nameEn?: string } | null }).brandDetail?.nameEn;
  if (product.brand) {
    data.brand = { '@type': 'Brand', name: product.brand };
  } else if (brandDetailName) {
    data.brand = {
      '@type': 'Brand',
      name: brandDetailName,
    };
  }

  if (sku) {
    data.sku = sku;
    data.mpn = sku;
  }

  if (includeReviews && ratingAvg != null && Number(reviewCount) > 0) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(ratingAvg).toFixed(1),
      reviewCount: Number(reviewCount),
      bestRating: '5',
      worstRating: '1',
    };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── BreadcrumbList ───────────────────────────────────────────────────────────

interface BreadcrumbItem {
  name: string;
  url: string;
}

export function BreadcrumbJsonLd({ items }: { items: BreadcrumbItem[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── FAQPage (category buying guides, product FAQ) ────────────────────────────

export function FaqJsonLd({ faq }: { faq: Array<{ question: string; answer: string }> }) {
  if (!Array.isArray(faq) || faq.length === 0) return null;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── Raw schema.org node (driven by SeoMetadata.schemaJson from the BFF) ──────

export function GenericJsonLd({ data }: { data: Record<string, unknown> | null | undefined }) {
  if (!data || typeof data !== 'object') return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── ItemList (category / search results page) ────────────────────────────────

export function ItemListJsonLd({
  products,
  locale = 'en',
}: {
  products: Array<{ id: string; title: string; primaryImage?: string }>;
  locale?: string;
}) {
  const baseUrl = SITE_URL;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.slice(0, 20).map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${baseUrl}/${locale}/product/${p.id}`,
      name: p.title,
      image: p.primaryImage,
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// ─── BlogPosting / Article (Blooming Blog) ────────────────────────────────────

export function ArticleJsonLd({
  post,
  locale = 'en',
}: {
  post: {
    slug: string;
    title: string;
    excerpt?: string;
    coverImageUrl?: string | null;
    authorName?: string;
    publishedAt?: string;
    updatedAt?: string;
    products?: Array<{ id: string; title: string }>;
  };
  locale?: string;
}) {
  const url = `${SITE_URL}/${locale}/blog/${post.slug}`;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt || post.title,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: post.publishedAt || new Date().toISOString(),
    dateModified: post.updatedAt || post.publishedAt || new Date().toISOString(),
    author: {
      '@type': 'Organization',
      name: 'Blooming Buy',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Blooming Buy',
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/brand/blooming-buy-logo-480.png`,
      },
    },
  };
  if (post.coverImageUrl) {
    data.image = [post.coverImageUrl];
  }
  if (Array.isArray(post.products) && post.products.length > 0) {
    data.mentions = post.products.map((p) => ({
      '@type': 'Product',
      name: p.title,
      url: `${SITE_URL}/${locale}/product/${p.id}`,
    }));
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
