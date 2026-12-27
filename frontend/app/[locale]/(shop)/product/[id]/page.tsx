import { Metadata } from 'next';
import ProductDetailClient from './ProductDetailClient';
import { ProductJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import SeoContent from '@/components/seo/SeoContent';
import { redirect } from 'next/navigation';
import { shouldSkipLoopbackBffDuringBuild } from '@/lib/shouldSkipLoopbackBffDuringBuild';
import { fetchProductPathsForStaticExport } from '@/lib/staticExportProductPaths';
import { fetchSeoMeta } from '@/lib/seoMeta';
import { fetchStorefrontSettings, STOREFRONT_API_URL } from '@/lib/fetchStorefrontCatalog';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export async function generateStaticParams() {
  return fetchProductPathsForStaticExport();
}

interface Props {
  params: Promise<{ id: string; locale: string }>;
}

const API_URL = STOREFRONT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

async function getProduct(id: string, locale: string) {
  if (shouldSkipLoopbackBffDuringBuild()) return null;
  try {
    const res = await fetch(`${API_URL}/api/products/${id}?lang=${locale}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.product ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const product = await getProduct(params.id, params.locale);
  if (!product) return { title: 'Product | Blooming Buy' };

  const price = product.pricing?.retail?.price;
  const image = product.primaryImage;
  const canonicalKey = product.slug || params.id;
  const stock = Number(product.stock ?? product.stockQuantity ?? 1);

  // Admin/AI-managed SEO metadata takes precedence when present.
  const seo = await fetchSeoMeta('product', params.id, params.locale);
  const title = seo?.metaTitle || product.title;
  const description =
    seo?.metaDescription ?? product.seoDescription ?? (stripHtml(product.description).slice(0, 160) || product.title);

  const other: Record<string, string> = {};
  if (price !== undefined) {
    other['product:price:amount'] = String(price);
    other['product:price:currency'] = 'BDT';
  }
  other['product:availability'] = stock > 0 ? 'in stock' : 'out of stock';
  if (product.brand) other['product:brand'] = String(product.brand);

  const baseMeta = buildBilingualMetadata({
    locale: params.locale,
    path: `/product/${canonicalKey}`,
    title: seo?.ogTitle || title,
    description: seo?.ogDescription || description,
    image: (seo?.ogImage || image) as string | undefined,
    imageAlt: title,
    keywords: seo?.keywords?.length ? seo.keywords : undefined,
    other,
  });

  if (seo?.canonicalUrl && baseMeta.alternates) {
    baseMeta.alternates.canonical = seo.canonicalUrl;
  }

  return baseMeta;
}

export default async function ProductPage(props: Props) {
  const params = await props.params;
  const [product, settings] = await Promise.all([
    getProduct(params.id, params.locale),
    fetchStorefrontSettings().catch(() => ({ showProductReviews: false })),
  ]);
  if (product?.slug && product.slug !== params.id) {
    redirect(`/${params.locale}/product/${product.slug}`);
  }

  const breadcrumbs = [
    { name: 'Home', url: `${SITE_URL}/${params.locale}` },
    { name: 'Products', url: `${SITE_URL}/${params.locale}/products` },
    ...(product ? [{ name: product.title, url: `${SITE_URL}/${params.locale}/product/${product.slug || params.id}` }] : []),
  ];

  return (
    <>
      {/* JSON-LD structured data for Google rich snippets */}
      {product && (
        <ProductJsonLd
          product={product}
          locale={params.locale}
          includeReviews={Boolean((settings as { showProductReviews?: boolean })?.showProductReviews)}
        />
      )}
      <BreadcrumbJsonLd items={breadcrumbs} />

      <ProductDetailClient
        productId={params.id}
        locale={params.locale}
        initialProduct={product}
      />

      {/* AI/admin-managed SEO content blocks + FAQ (FAQPage JSON-LD) */}
      <SeoContent entityType="product" entityId={params.id} locale={params.locale} />
    </>
  );
}
