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

/**
 * Exact Phone vs Desktop Grid Matrix per section:
 * - featured:  Phone 2×4 (8)  | Desktop 5×3 (15)
 * - bestRated: Phone 3×3 (9)  | Desktop 4×4 (16)
 * - trending:  Horizontal cards (9)
 * Plus exactly ONE prominent "Show More" button per section.
 */
function getSectionGridConfig(titleKey: SectionKey, cardVariant: 'vertical' | 'horizontal') {
  if (cardVariant === 'horizontal' || titleKey === 'trending') {
    return {
      maxItems: 9,
      mobileCount: 9,
      desktopCount: 9,
      desktopBp: 'md' as 'md' | 'lg',
      compact: false,
      gridClass: 'grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 lg:gap-5',
    };
  }
  if (titleKey === 'featured') {
    return {
      maxItems: 15,
      mobileCount: 8,   // Phone: 2 cols × 4 rows = 8
      desktopCount: 15, // Desktop: 5 cols × 3 rows = 15
      desktopBp: 'md' as 'md' | 'lg',
      compact: false,
      gridClass: 'grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-5 lg:gap-4',
    };
  }
  if (titleKey === 'bestRated') {
    return {
      maxItems: 16,
      mobileCount: 9,   // Phone: 3 cols × 3 rows = 9 + Show More button
      desktopCount: 16, // Desktop: 4 cols × 4 rows = 16 + Show More button
      desktopBp: 'lg' as 'md' | 'lg',
      compact: true,
      gridClass: 'grid grid-cols-3 gap-2 sm:gap-3.5 lg:grid-cols-4 lg:gap-4',
    };
  }
  return {
    maxItems: 12,
    mobileCount: 8,
    desktopCount: 12,
    desktopBp: 'md' as 'md' | 'lg',
    compact: false,
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5',
  };
}

function getResponsiveItemVisibility(
  idx: number,
  mobileCount: number,
  desktopCount: number,
  desktopBp: 'md' | 'lg' = 'md',
): string {
  const showMobile = idx < mobileCount;
  const showDesktop = idx < desktopCount;
  if (showMobile && showDesktop) return '';
  if (!showMobile && showDesktop) return desktopBp === 'lg' ? 'hidden lg:block' : 'hidden md:block';
  if (showMobile && !showDesktop) return desktopBp === 'lg' ? 'lg:hidden' : 'md:hidden';
  return 'hidden';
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
  const cfg = getSectionGridConfig(titleKey, cardVariant);
  const FETCH_POOL = 25;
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
  const [displayed, setDisplayed] = useState<Product[]>(() => rawProducts.slice(0, cfg.maxItems));

  // Reshuffle on every client mount / page refresh
  useEffect(() => {
    if (rawProducts.length > 1) {
      setDisplayed(shuffleArray(rawProducts).slice(0, cfg.maxItems));
    } else {
      setDisplayed(rawProducts.slice(0, cfg.maxItems));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawProducts.length, titleKey, locale, cfg.maxItems]);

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
  const showMoreLabel = isBn ? 'আরও দেখুন' : 'Show More';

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
        </div>

        {/* Exact Responsive Product Grid */}
        {showSkeleton ? (
          <div className={cfg.gridClass}>
            {Array.from({ length: cfg.maxItems }).map((_, i) => (
              <div key={`sk-${i}`} className={getResponsiveItemVisibility(i, cfg.mobileCount, cfg.desktopCount, cfg.desktopBp)}>
                <SkeletonCard horizontal={isHorizontal} />
              </div>
            ))}
          </div>
        ) : (
          <div className={cfg.gridClass}>
            {displayed.map((p, idx) => (
              <div key={p.id} className={getResponsiveItemVisibility(idx, cfg.mobileCount, cfg.desktopCount, cfg.desktopBp)}>
                <ProductCard product={p} variant={cardVariant} compact={cfg.compact} />
              </div>
            ))}
          </div>
        )}

        {/* Single Prominent "Show More" Button */}
        {!showSkeleton && (
          <div className="mt-7 flex justify-center sm:mt-9">
            <Link
              href={allHref}
              className="group inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F2E4C6] px-8 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
              style={{
                background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
              }}
            >
              <span>{showMoreLabel}</span>
              <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
