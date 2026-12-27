'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sparkles, Star, Flame } from 'lucide-react';
import { productsApi } from '@/lib/api';
import ProductCard from '@/components/product/ProductCard';
import { shuffleArray } from '@/lib/shuffle';
import type { Product } from '@/types';
import { cn } from '@/lib/utils';

type SectionKey = 'featured' | 'trending' | 'bestRated' | 'beauty' | 'mostSold' | 'latest';

function sectionToCollectionSlug(key: SectionKey): string {
  switch (key) {
    case 'featured':   return 'featured';
    case 'trending':   return 'top-trending';
    case 'bestRated':  return 'best-rated';
    case 'beauty':     return 'beauty';
    case 'mostSold':   return 'most-sold';
    case 'latest':     return 'latest';
    default:           return 'featured';
  }
}

function SkeletonCard({ horizontal }: { horizontal?: boolean }) {
  if (horizontal) {
    return (
      <div className="flex gap-3 overflow-hidden rounded-[22px] border border-[#EFE1C6] bg-white p-3">
        <div className="h-32 w-32 shrink-0 animate-pulse rounded-2xl bg-[#F3EAE0]" />
        <div className="flex-1 space-y-2.5 py-2">
          <div className="h-4 w-3/4 animate-pulse rounded bg-[#F3EAE0]" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-[#F3EAE0]" />
          <div className="mt-4 h-10 w-full animate-pulse rounded-xl bg-[#F3EAE0]" />
        </div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-[22px] border border-[#EFE1C6] bg-white p-2.5">
      <div className="aspect-square animate-pulse rounded-2xl bg-[#F3EAE0]" />
      <div className="space-y-2.5 p-2.5">
        <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#F3EAE0]" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-[#F3EAE0]" />
        <div className="h-10 w-full animate-pulse rounded-xl bg-[#F3EAE0]" />
      </div>
    </div>
  );
}

/**
 * Homepage Product Sections (3×3 = 9 products + View All).
 * Every refresh reshuffles the product order client-side so customers always see fresh picks.
 * Supports both Blooming Buy card templates:
 * - 'vertical' (Featured, Best Rated): 2-col mobile, 3×3 desktop
 * - 'horizontal' (Top Trending): 1-col mobile, 2-col tablet, 3×3 desktop landscape cards
 */
export default function ProductSection({
  titleKey,
  categoryId,
  initialProducts,
  cardVariant = 'vertical',
}: {
  titleKey: SectionKey;
  categoryId?: string;
  initialProducts?: Product[];
  cardVariant?: 'vertical' | 'horizontal';
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const t = useTranslations('home.sections');
  const collection = sectionToCollectionSlug(titleKey);
  const FETCH_POOL = 24;
  const DISPLAY_LIMIT = 9; // 3 rows × 3 columns
  const hasInitial = Array.isArray(initialProducts) && initialProducts.length > 0;

  const { data, isLoading } = useQuery({
    queryKey: ['home-section', titleKey, categoryId, locale],
    queryFn: () =>
      productsApi
        .list({
          limit: FETCH_POOL,
          lang: locale,
          collection,
          ...(categoryId ? { category: categoryId } : {}),
        })
        .then((r) => r.data),
    initialData: hasInitial ? { products: initialProducts } : undefined,
    staleTime: 60_000,
  });

  const rawProducts: Product[] = data?.products ?? initialProducts ?? [];
  const [displayed, setDisplayed] = useState<Product[]>(() => rawProducts.slice(0, DISPLAY_LIMIT));

  // Reshuffle on every client mount / page refresh
  useEffect(() => {
    if (rawProducts.length > 1) {
      setDisplayed(shuffleArray(rawProducts).slice(0, DISPLAY_LIMIT));
    } else {
      setDisplayed(rawProducts.slice(0, DISPLAY_LIMIT));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawProducts.length, titleKey, locale]);

  const showSkeleton = isLoading && displayed.length < 1;
  const title = t(titleKey);
  const allHref = `/${locale}/products/${collection}`;

  if (!showSkeleton && displayed.length < 1) return null;

  const SectionIcon =
    titleKey === 'featured' ? Sparkles : titleKey === 'bestRated' ? Star : Flame;
  const eyebrow =
    titleKey === 'featured'
      ? isBn ? 'আমাদের বাছাইকৃত কালেকশন' : 'Handpicked By Blooming Buy'
      : titleKey === 'bestRated'
        ? isBn ? 'ক্রেতাদের সর্বোচ্চ রেটিং প্রাপ্ত' : 'Highest Rated By Shoppers'
        : isBn ? 'সর্বাধিক জনপ্রিয় ও আলোচিত' : 'Most Clicked & Most Engaged';

  const isHorizontal = cardVariant === 'horizontal';
  const gridClass = isHorizontal
    ? 'grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 lg:gap-5'
    : 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5';

  return (
    <section
      className="section-padding"
      data-ob-section={titleKey}
      data-ob-product-count={String(displayed.length)}
    >
      <div className="container-tight">
        {/* Section Header */}
        <div className="mb-5 flex items-end justify-between gap-3 sm:mb-7">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#9A742A]">
              <SectionIcon className="h-3.5 w-3.5 text-[#D9266E]" />
              {eyebrow}
            </span>
            <h2 className="mt-1 font-serif text-xl font-extrabold tracking-tight text-[#4B004B] sm:text-3xl">
              {title}
            </h2>
            <div
              className="mt-2 h-1 w-14 rounded-full"
              style={{ background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 65%, #F59E0B 100%)' }}
            />
          </div>

          <Link
            href={allHref}
            className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DFC79E] bg-white px-4 py-2 text-xs font-extrabold text-[#4B004B] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF5FF] sm:text-sm"
          >
            {t('viewAll')}
            <ArrowRight className="h-4 w-4 text-[#D9266E] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* 3×3 Product Grid */}
        {showSkeleton ? (
          <div className={gridClass}>
            {Array.from({ length: DISPLAY_LIMIT }).map((_, i) => (
              <SkeletonCard key={`sk-${i}`} horizontal={isHorizontal} />
            ))}
          </div>
        ) : (
          <div className={gridClass}>
            {displayed.map((p) => (
              <ProductCard key={p.id} product={p} variant={cardVariant} />
            ))}
          </div>
        )}

        {/* Prominent Bottom "View All" CTA */}
        {!showSkeleton && (
          <div className="mt-7 flex justify-center sm:mt-9">
            <Link
              href={allHref}
              className="group inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F2E4C6] px-7 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
              style={{
                background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
              }}
            >
              <span>{t('viewAll')}</span>
              <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
