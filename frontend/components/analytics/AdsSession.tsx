'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { captureAdsAttributionFromLocation, pushAdsEvent } from '@/lib/adsDataLayer';

function AdsSessionInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    captureAdsAttributionFromLocation();
    pushAdsEvent('page_view', undefined, { page_path: pathname });
  }, [pathname, searchParams]);

  return null;
}

export default function AdsSession() {
  return (
    <Suspense fallback={null}>
      <AdsSessionInner />
    </Suspense>
  );
}
