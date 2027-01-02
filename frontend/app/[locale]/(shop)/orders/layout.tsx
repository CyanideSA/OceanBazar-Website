import type { Metadata } from 'next';
import { NOINDEX_METADATA } from '@/lib/seoMetadata';

export const metadata: Metadata = { title: 'Orders', ...NOINDEX_METADATA };

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
