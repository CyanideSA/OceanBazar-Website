'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock } from 'lucide-react';
import { getRecentlyViewed } from '@/hooks/useRecentlyViewed';
import { productsApi } from '@/lib/api';
import { shuffleArray } from '@/lib/shuffle';
import ProductCard from '@/components/product/ProductCard';
import type { Product } from '@/types';

/**
 * Recently Viewed Products — Full Blooming Buy ProductCard on BOTH Phone & Desktop:
 * - Phone: 2 cols × 3 rows (6 products) + 1 Show More button
 * - Desktop: 6-col full grid (6 products) + 1 Show More button
 * Reshuffles on every visit/refresh and hydrates real live product data (prices, ratings, flash deals, images).
 */
export default function RecentlyViewedProducts({ excludeId }: { excludeId?: string }) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const [recentRaw, setRecentRaw] = useState<Array<{ id: string; title: string; image: string | null; price: number | null }>>([]);

  useEffect(() => {
    const all = getRecentlyViewed().filter((p) => p.id !== excludeId);
    setRecentRaw(shuffleArray(all).slice(0, 6));
  }, [excludeId]);

  const ids = useMemo(() => recentRaw.map((r) => r.id).filter(Boolean), [recentRaw]);

  const { data: hydratedData } = useQuery({
    queryKey: ['recently-viewed-hydrated', ids.join(','), locale],
    queryFn: () =>
      productsApi
        .list({ ids: ids.join(','), limit: 12, lang: locale })
        .then((r) => (r.data?.products ?? []) as Product[]),
    enabled: ids.length > 0,
    staleTime: 60_000,
  });

  const fullProducts: Product[] = useMemo(() => {
    if (recentRaw.length === 0) return [];
    const byId = new Map<string, Product>((hydratedData ?? []).map((p) => [p.id, p]));
    return recentRaw.map((item) => {
      const found = byId.get(item.id);
      if (found) return found;
      return {
        id: item.id,
        title: item.title,
        titleEn: item.title,
        images: item.image ? [item.image] : [],
        retailPrice: item.price ?? 0,
        pricing: {
          retail: { price: item.price ?? 0, compareAtPrice: null },
          wholesale: null,
        },
      } as unknown as Product;
    });
  }, [recentRaw, hydratedData]);

  if (fullProducts.length === 0) return null;

  return (
    <section className="mt-10 sm:mt-14">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#82601C]">
            <Clock className="h-3.5 w-3.5 text-[#D9266E]" />
            {isBn ? 'আপনি সম্প্রতি দেখেছেন' : 'Your Browsing History'}
          </span>
          <h2 className="mt-1 font-serif text-xl font-extrabold tracking-tight text-[#4B004B] sm:text-2xl">
            {isBn ? 'সম্প্রতি দেখা পণ্য' : 'Recently Viewed'}
          </h2>
          <div
            className="mt-2 h-1 w-14 rounded-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 65%, #F59E0B 100%)' }}
          />
        </div>
      </div>

      {/* Phone: 2×3 (6 items) | Desktop: 6-col (6 items) — full ProductCard */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-6">
        {fullProducts.slice(0, 6).map((p) => (
          <ProductCard key={p.id} product={p} compact />
        ))}
      </div>

      {/* Single Prominent "Show More" Button */}
      <div className="mt-6 flex justify-center">
        <Link
          href={`/${locale}/products`}
          className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#F2E4C6] px-7 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.5)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
          style={{
            background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
          }}
        >
          <span>{isBn ? 'আরও দেখুন' : 'Show More'}</span>
          <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
