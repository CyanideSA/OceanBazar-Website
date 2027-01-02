'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Home, ShoppingBag, Sparkles } from 'lucide-react';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

export default function NotFound() {
  const locale = useLocale();
  const isBn = locale === 'bn';

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-5 h-24 w-24 overflow-hidden rounded-[26px] border-2 border-[#E5D3B3] bg-[#FAF8F4] shadow-[0_18px_40px_-14px_rgba(75,0,75,0.35)] ring-4 ring-white">
        <img
          src="/brand/storefront-app-icon.png"
          alt="Blooming Buy"
          className="h-full w-full object-cover"
        />
      </div>

      <h1 className="mb-2 bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] bg-clip-text text-7xl font-black tracking-tight text-transparent sm:text-8xl">
        404
      </h1>
      <h2 className="mb-2.5 text-2xl font-extrabold text-[#4B004B]">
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
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:brightness-110"
          style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 54%, #D9266E 100%)' }}
        >
          <Home className="h-4 w-4 text-[#FDE047]" />
          {isBn ? 'হোমপেজে ফিরুন' : 'Back to Home'}
        </Link>
        <Link
          href={`/${locale}/products`}
          className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#E5D3B3] bg-white px-6 py-3 text-sm font-extrabold text-[#4B004B] transition-colors hover:border-[#830283] hover:bg-[#FAF5FF]"
        >
          <ShoppingBag className="h-4 w-4 text-[#830283]" />
          {isBn ? 'পণ্য দেখুন' : 'Browse Products'}
        </Link>
      </div>

      <div className="mt-10 w-full max-w-xl">
        <AppStoreBadges variant="compact" />
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs font-bold text-[#7A6685]">
        <Sparkles className="h-3.5 w-3.5 text-[#C9A86A]" />
        <span>Blooming Buy — Style That Blooms</span>
      </div>
    </div>
  );
}
