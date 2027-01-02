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
    path: '/order-tracking',
    title: isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order Live',
    description: isBn
      ? 'আপনার অর্ডার নম্বর দিয়ে Blooming Buy-এর লাইভ শিপমেন্ট ও কুরিয়ার ডেলিভারি স্ট্যাটাস দেখুন।'
      : 'Track your Blooming Buy parcel in real time with live Steadfast courier updates and delivery timeline.',
  });
}

export default function OrderTrackingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
