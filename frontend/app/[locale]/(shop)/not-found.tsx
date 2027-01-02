'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Home, ShoppingBag } from 'lucide-react';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

export default function NotFound() {
  const locale = useLocale();
  const isBn = locale === 'bn';

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-5 h-24 w-24 overflow-hidden rounded-[26px] border border-[#E5D3B3] bg-[#FAF8F4] shadow-sm">
        <img
          src="/brand/storefront-app-icon.png"
          alt="Blooming Buy"
          className="h-full w-full object-cover"
        />
      </div>

      <h1 className="mb-2 font-serif text-7xl font-bold tracking-tight text-[#4B004B] sm:text-8xl">
        404
      </h1>
      <h2 className="mb-2.5 text-2xl font-bold text-[#4B004B]">
        {isBn ? 'পেজটি খুঁজে পাওয়া যায়নি' : 'Page Not Found'}
      </h2>
      <p className="mb-7 max-w-sm text-sm font-medium text-[#5E4863]">
        {isBn
          ? 'আপনি যে পেজটি খুঁজছেন তা সরানো হয়েছে বা লিংকটি সঠিক নয়।'
          : "The page you're looking for doesn't exist, was moved, or the link is outdated."}
      </p>

      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href={`/${locale}`}
          className="inline-flex items-center gap-2 rounded-xl bg-[#4B004B] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#830283]"
        >
          <Home className="h-4 w-4 text-[#E6C27A]" />
          {isBn ? 'হোমপেজে ফিরুন' : 'Back to Home'}
        </Link>
        <Link
          href={`/${locale}/products`}
          className="inline-flex items-center gap-2 rounded-xl border border-[#DFCDAE] bg-white px-6 py-3 text-sm font-bold text-[#4B004B] transition-colors hover:border-[#830283] hover:bg-[#FAF8F4]"
        >
          <ShoppingBag className="h-4 w-4 text-[#830283]" />
          {isBn ? 'পণ্য দেখুন' : 'Browse Products'}
        </Link>
      </div>

      <div className="mt-10 w-full max-w-xl">
        <AppStoreBadges variant="compact" />
      </div>

      <div className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#9A742A]">
        Blooming Buy — Style That Blooms
      </div>
    </div>
  );
}
