import type { Metadata } from 'next';
import { NOINDEX_METADATA } from '@/lib/seoMetadata';

export const metadata: Metadata = { title: 'Sign In', ...NOINDEX_METADATA };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
