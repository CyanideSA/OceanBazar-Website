'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function resolveGaMeasurementId(): string {
  const raw = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim();
  return /^G-[A-Z0-9]+$/.test(raw) ? raw : '';
}

function GaPageViews({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const booted = useRef(false);

  useEffect(() => {
    if (!measurementId || typeof window.gtag !== 'function') return;
    const qs = searchParams?.toString();
    const pagePath = qs ? `${pathname}?${qs}` : pathname;
    // Skip duplicate of the initial gtag('config') fire.
    if (!booted.current) {
      booted.current = true;
      return;
    }
    window.gtag('config', measurementId, {
      page_path: pagePath,
      page_location: window.location.href,
    });
  }, [pathname, searchParams, measurementId]);

  return null;
}

/** SPA route updates only — base Google tag (gtag.js) lives in root layout <head>. */
export default function GoogleAnalytics() {
  const measurementId = resolveGaMeasurementId();
  if (!measurementId) return null;

  return (
    <Suspense fallback={null}>
      <GaPageViews measurementId={measurementId} />
    </Suspense>
  );
}
