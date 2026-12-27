import type { Metadata } from 'next';
import ProductsPageClient from '@/components/product/ProductsPageClient';
import type { FiltersData } from '@/components/product/ProductFilterSidebar';
import {
  fetchProductList,
  fetchStorefrontJson,
  STOREFRONT_API_URL,
} from '@/lib/fetchStorefrontCatalog';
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
  const isBn = locale === 'bn';
  const search = (first(sp.search) || first(sp.q)).trim();
  const title = search
    ? isBn
      ? `"${search}" সার্চ ফলাফল`
      : `Search: "${search}"`
    : isBn
      ? 'সব পণ্য — স্কিনকেয়ার, নখ, গহনা ও হেয়ার কেয়ার'
      : 'All Products — Skincare, Press-On Nails, Ornaments & Hair Care';
  const description = isBn
    ? 'Blooming Buy-এ বাংলাদেশের সেরা আসল পণ্য ব্রাউজ করুন। টাকায় দাম, ফাস্ট ক্যাশ অন ডেলিভারি এবং ব্লুম পয়েন্টস রিওয়ার্ড।'
    : 'Explore genuine skincare, press-on nails, ornaments, hair care & essentials at Blooming Buy Bangladesh. BDT pricing & nationwide Cash on Delivery.';

  return buildBilingualMetadata({
    locale,
    path: '/products',
    title,
    description,
    noIndex: Boolean(search),
  });
}

export default async function ProductsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  const search = (first(sp.search) || first(sp.q)).trim();
  const category = first(sp.category).trim();
  const brand = first(sp.brand).trim();
  const trustBadge = first(sp.trustBadge).trim();

  const [initialData, initialFiltersData] = await Promise.all([
    fetchProductList({
      locale,
      page: 1,
      limit: 24,
      search: search || undefined,
      category: category || undefined,
      brands: brand || undefined,
      trustBadge: trustBadge || undefined,
      sort: 'createdAt_desc',
    }),
    fetchStorefrontJson<FiltersData>(`${STOREFRONT_API_URL}/api/products/filters?lang=${encodeURIComponent(locale)}`),
  ]);


  return (
    <ProductsPageClient
      initialData={initialData}
      initialFiltersData={initialFiltersData}
    />
  );
}
