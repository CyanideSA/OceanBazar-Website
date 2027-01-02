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
    path: '/bloom-points-guide',
    title: isBn ? 'ব্লুম পয়েন্টস গাইড — শপিংয়ে সাশ্রয় করুন' : 'Bloom Points Loyalty Guide — Save on Every Order',
    description: isBn
      ? 'Blooming Buy-এ সাইন আপ, অর্ডার, রিভিউ ও রেফারেল করে ব্লুম পয়েন্টস অর্জন করুন এবং পরবর্তী অর্ডারে সরাসরি ডিসকাউন্ট পান।'
      : 'Learn how to earn Bloom Points on every order, referral, and review at Blooming Buy and redeem instant discounts on checkout.',
  });
}

export default function BloomPointsGuideLayout({ children }: { children: React.ReactNode }) {
  return children;
}
