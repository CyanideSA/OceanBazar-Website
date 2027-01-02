'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, Layers, MoveHorizontal } from 'lucide-react';
import { productsApi } from '@/lib/api';
import ProductCard from './ProductCard';
import { shuffleArray } from '@/lib/shuffle';
import type { Product } from '@/types';

interface Props {
  productId: string;
  categoryId: string;
}

/**
 * Product Detail Page Related Sections with exact Phone vs Desktop matrices:
 * 1. Similar in this category:
 *    - Phone: Horizontal left-right swipe slider with shrunken 152px cards + clear "Swipe to see more" visual cue + arrows
 *    - Desktop: Kept as 3/4-column grid
 * 2. More products for you:
 *    - Phone: 3 cols × 4 rows (12 products) + 1 Show More button
 *    - Desktop: 6 cols × 3 rows (18 products) + 1 Show More button
 * 3. Featured picks:
 *    - Phone: 2 cols × 4 rows (8 products) + 1 Show More button
 *    - Desktop: 5 cols × 5 rows (25 products) + 1 Show More button
 */
export default function ProductRelatedSections({ productId, categoryId }: Props) {
  const t = useTranslations('productDetail');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const similarScrollRef = useRef<HTMLDivElement>(null);

  const { data: similarData, isLoading: simLoad } = useQuery({
    queryKey: ['products-similar', categoryId, productId, locale],
    queryFn: () =>
      productsApi
        .list({ category: categoryId, limit: 20, excludeId: productId, lang: locale })
        .then((r) => r.data as { products: Product[] }),
  });

  const { data: moreData, isLoading: moreLoad } = useQuery({
    queryKey: ['products-more', productId, locale],
    queryFn: () =>
      productsApi
        .list({ limit: 30, excludeId: productId, lang: locale })
        .then((r) => r.data as { products: Product[] }),
  });

  const { data: featData, isLoading: featLoad } = useQuery({
    queryKey: ['products-featured-pdp', productId, locale],
    queryFn: () =>
      productsApi
        .list({ collection: 'featured', limit: 35, excludeId: productId, lang: locale })
        .then((r) => r.data as { products: Product[] }),
  });

  const [similar, setSimilar] = useState<Product[]>([]);
  const [more, setMore] = useState<Product[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);

  // Reshuffle every time customer refreshes or navigates to a product page
  useEffect(() => {
    const list = similarData?.products ?? [];
    setSimilar(list.length > 1 ? shuffleArray(list).slice(0, 8) : list.slice(0, 8));
  }, [similarData, productId]);

  useEffect(() => {
    const list = moreData?.products ?? [];
    setMore(list.length > 1 ? shuffleArray(list).slice(0, 18) : list.slice(0, 18));
  }, [moreData, productId]);

  useEffect(() => {
    const list = featData?.products ?? [];
    setFeatured(list.length > 1 ? shuffleArray(list).slice(0, 25) : list.slice(0, 25));
  }, [featData, productId]);

  const scrollSimilar = (dir: -1 | 1) => {
    similarScrollRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  const showMoreLabel = isBn ? 'আরও দেখুন' : 'Show More';

  return (
    <div className="mt-10 space-y-12 sm:mt-16 sm:space-y-16">
      {/* 1. Similar in this category — Swipeable on mobile with clear swipe cue, grid on desktop */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#82601C]">
              <Layers className="h-3.5 w-3.5 text-[#D9266E]" />
              {isBn ? 'একই ক্যাটাগরির আরও পণ্য' : 'From The Same Category'}
            </span>
            <h2 className="mt-1 font-serif text-xl font-extrabold text-[#4B004B] sm:text-2xl">
              {t('similarCategory')}
            </h2>
            <div
              className="mt-2 h-1 w-14 rounded-full"
              style={{ background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 65%, #F59E0B 100%)' }}
            />
          </div>

          {/* Mobile swipe hint pill + desktop View All */}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-[#FFF8EC] px-3 py-1 text-[11px] font-extrabold text-[#4B004B] shadow-sm sm:hidden">
              <MoveHorizontal className="h-3.5 w-3.5 animate-pulse text-[#D9266E]" />
              {isBn ? 'ডানে-বামে স্লাইড করুন' : 'Swipe left / right'}
            </span>
            <Link
              href={`/${locale}/products?category=${categoryId}`}
              className="hidden shrink-0 items-center gap-1 rounded-full border border-[#DFC79E] bg-white px-4 py-1.5 text-xs font-extrabold text-[#4B004B] shadow-sm transition hover:border-[#830283] sm:inline-flex"
            >
              {t('viewAll')}
              <ArrowRight className="h-3.5 w-3.5 text-[#D9266E]" />
            </Link>
          </div>
        </div>

        {simLoad ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-[#F3EAE0] sm:h-72" />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile: Horizontal slider with shrunken cards so next card peeks + left/right buttons */}
            <div className="relative sm:hidden">
              <div
                ref={similarScrollRef}
                className="scrollbar-hide -mx-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-3 pb-3 pt-1 pr-10"
              >
                {similar.map((p) => (
                  <div key={p.id} className="w-[152px] shrink-0 snap-start">
                    <ProductCard product={p} compact />
                  </div>
                ))}
              </div>
              {/* Subtle right-edge fade + floating arrow cues to signal horizontal scroll */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-gradient-to-l from-[#FAF8F4] via-[#FAF8F4]/70 to-transparent"
              />
              {similar.length > 2 && (
                <div className="mt-1 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => scrollSimilar(-1)}
                    aria-label="Scroll left"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DFC79E] bg-white text-[#4B004B] shadow-sm active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-[11px] font-bold text-[#7A5D7A]">
                    {isBn ? 'আরও দেখতে স্লাইড করুন' : 'Slide to explore more'}
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollSimilar(1)}
                    aria-label="Scroll right"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DFC79E] bg-white text-[#4B004B] shadow-sm active:scale-95"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Desktop (sm+): keep as 3/4-column grid */}
            <div className="hidden grid-cols-3 gap-4 sm:grid lg:grid-cols-4">
              {similar.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </>
        )}
      </section>

      {/* 2. More products for you — Phone: 3×4 (12) | Desktop: 6×3 (18) + 1 Show More */}
      <section>
        <div className="mb-5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#82601C]">
            <Sparkles className="h-3.5 w-3.5 text-[#D9266E]" />
            {isBn ? 'আপনার পছন্দের সাথে মিলিয়ে' : 'Curated Just For You'}
          </span>
          <h2 className="mt-1 font-serif text-xl font-extrabold text-[#4B004B] sm:text-2xl">
            {t('moreProducts')}
          </h2>
          <div
            className="mt-2 h-1 w-14 rounded-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 65%, #F59E0B 100%)' }}
          />
        </div>

        {moreLoad ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-[#F3EAE0]" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 lg:grid-cols-6">
              {more.slice(0, 18).map((p, idx) => (
                <div key={p.id} className={idx >= 12 ? 'hidden md:block' : ''}>
                  <ProductCard product={p} compact />
                </div>
              ))}
            </div>
            <div className="mt-7 flex justify-center">
              <Link
                href={`/${locale}/products`}
                className="group inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F2E4C6] px-8 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
                }}
              >
                <span>{showMoreLabel}</span>
                <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </>
        )}
      </section>

      {/* 3. Featured picks — Phone: 2×4 (8) | Desktop: 5×5 (25) + 1 Show More */}
      <section className="rounded-[26px] border border-[#E9D7B7] bg-gradient-to-b from-[#FFFDF9] to-[#F7F1E7] p-4 shadow-[0_16px_42px_-20px_rgba(75,0,75,0.14)] sm:p-6">
        <div className="mb-5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#82601C]">
            <Sparkles className="h-3.5 w-3.5 text-[#D9266E]" />
            {isBn ? 'ব্লুমিং বাই-এর সেরা বাছাই' : 'Blooming Buy Signature Picks'}
          </span>
          <h2 className="mt-1 font-serif text-xl font-extrabold text-[#4B004B] sm:text-2xl">
            {t('featuredProducts')}
          </h2>
          <div
            className="mt-2 h-1 w-14 rounded-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 65%, #F59E0B 100%)' }}
          />
        </div>

        {featLoad ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-60 animate-pulse rounded-2xl bg-[#EFE5D7]" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-5">
              {featured.slice(0, 25).map((p, idx) => (
                <div key={p.id} className={idx >= 8 ? 'hidden md:block' : ''}>
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
            <div className="mt-7 flex justify-center">
              <Link
                href={`/${locale}/products/featured`}
                className="group inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#F2E4C6] px-8 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
                }}
              >
                <span>{showMoreLabel}</span>
                <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
