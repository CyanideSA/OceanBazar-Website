import type { Metadata } from 'next';
import { buildBilingualMetadata } from '@/lib/seoMetadata';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isBn = locale === 'bn';
  return buildBilingualMetadata({
    locale,
    path: '/products/top-brands',
    title: isBn ? 'শীর্ষ ব্র্যান্ডসমূহ' : 'Top Authentic Brands',
    description: isBn
      ? 'Blooming Buy বাংলাদেশে সব জনপ্রিয় ও আসল ব্র্যান্ডের পণ্য এক জায়গায় দেখুন।'
      : 'Browse all authentic beauty, skincare, nail care, and lifestyle brands at Blooming Buy Bangladesh.',
  });
}

export default function TopBrandsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
