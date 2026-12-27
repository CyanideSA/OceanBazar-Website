import type { Metadata } from 'next';
import AccountLayoutClient from '@/components/account/AccountLayoutClient';
import { NOINDEX_METADATA } from '@/lib/seoMetadata';

export const metadata: Metadata = { title: 'My Account', ...NOINDEX_METADATA };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountLayoutClient>{children}</AccountLayoutClient>;
}
