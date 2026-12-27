'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { RefreshCw, Home } from 'lucide-react';
import Logo from '@/components/shared/Logo';
import { reportClientError } from '@/lib/reportClientError';
import { isChunkLoadError, reloadOnceForChunkError } from '@/lib/chunkLoadRecovery';

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: Props) {
  const locale = useLocale();
  const t = useTranslations('status.oops');

  useEffect(() => {
    console.error('[Error boundary]', error);
    if (isChunkLoadError(error) && reloadOnceForChunkError(error.message)) return;
    reportClientError({
      digest: error.digest,
      message: error.message,
      stack: error.stack,
      locale,
      snapshot: { boundary: 'shop-error' },
    });
  }, [error, locale]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#FAF8F4] px-4 py-12 text-center">
      <div className="mb-6">
        <Logo width={160} height={75} interaction="brand" />
      </div>

      <h1 className="mb-2 font-serif text-2xl font-extrabold text-[#4B004B] sm:text-3xl">{t('title')}</h1>
      <p className="mb-2 max-w-md text-base text-[#5E4863] sm:text-lg">{t('lineEn')}</p>
      <p lang="bn" className="font-bengali mb-6 max-w-md text-base text-[#5E4863] sm:text-lg">
        {t('lineBn')}
      </p>

      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-full border border-[#F2E4C6] px-6 py-3 font-extrabold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
          style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
        >
          <RefreshCw className="h-4 w-4 text-[#FDE047]" />
          {t('tryAgain')}
        </button>
        <Link
          href={`/${locale}`}
          className="inline-flex items-center gap-2 rounded-full border border-[#DFC79E] bg-white px-6 py-3 font-bold text-[#4B004B] shadow-sm transition-colors hover:bg-[#FAF5FF]"
        >
          <Home className="h-4 w-4 text-[#830283]" />
          {t('ctaHome')}
        </Link>
      </div>

      <p className="mt-8 text-sm text-[#6B546B]">
        <Link href={`/${locale}/tickets`} className="font-semibold text-[#830283] hover:underline">
          {t('ctaSupport')}
        </Link>
      </p>
    </div>
  );
}
