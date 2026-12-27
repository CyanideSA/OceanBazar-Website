'use client';

import { useEffect } from 'react';
import { useLocale } from 'next-intl';
import { useShopRouter } from '@/lib/shopNavigation';

/** Payment Methods section is temporarily removed while Blooming Buy runs COD-only. */
export default function AccountPaymentsRedirectPage() {
  const locale = useLocale();
  const router = useShopRouter();

  useEffect(() => {
    router.replace(`/${locale}/account`);
  }, [locale, router]);

  return null;
}
