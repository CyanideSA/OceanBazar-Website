import type { Metadata } from 'next';
import { NOINDEX_METADATA } from '@/lib/seoMetadata';

export const metadata: Metadata = { title: 'Shopping Cart', ...NOINDEX_METADATA };

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
