'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import {
  Crown,
  Droplets,
  Flower2,
  Gem,
  Heart,
  Sparkles,
  Sun,
  Tag,
} from 'lucide-react';
import { categoriesApi } from '@/lib/api';
import { resolvePublicMediaUrl } from '@/lib/mediaUrl';
import type { Category } from '@/types';

interface SubcategoryItem {
  id: string;
  slug: string;
  nameEn: string;
  nameBn?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  sortOrder?: number;
}

/**
 * Collect homepage Featured Category tiles from the category tree:
 * - When admin has configured `homepageCategoryIds` in Admin CRM > Explorer,
 *   render ONLY those selected categories & subcategories (preserving selection order).
 * - Otherwise default to all subcategories (`parentId !== null`).
 */
function collectFeaturedCategories(
  tree: Category[],
  homepageCategoryIds: string[] | null | undefined,
): SubcategoryItem[] {
  const byId = new Map<string, SubcategoryItem>();
  const defaultSubs: SubcategoryItem[] = [];
  const seen = new Set<string>();

  const walk = (nodes: Category[], depth: number) => {
    const sorted = [...nodes].sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));
    for (const node of sorted) {
      if (!node || !node.id || !node.slug) continue;
      if (!seen.has(node.id)) {
        seen.add(node.id);
        const item: SubcategoryItem = {
          id: node.id,
          slug: node.slug,
          nameEn: node.nameEn,
          nameBn: node.nameBn,
          icon: node.icon,
          imageUrl: node.imageUrl,
          sortOrder: node.sortOrder,
        };
        byId.set(node.id, item);
        const isSub = depth > 0 || Boolean(node.parentId);
        if (isSub) defaultSubs.push(item);
      }
      if (Array.isArray(node.children) && node.children.length > 0) {
        walk(node.children, depth + 1);
      }
    }
  };

  walk(tree, 0);

  if (Array.isArray(homepageCategoryIds)) {
    const curated: SubcategoryItem[] = [];
    for (const id of homepageCategoryIds) {
      const hit = byId.get(String(id));
      if (hit) curated.push(hit);
    }
    return curated;
  }

  return defaultSubs;
}

function FallbackSubcatIcon({ slug }: { slug: string }) {
  const s = slug.toLowerCase();
  const Icon = s.includes('nail')
    ? Sparkles
    : s.includes('ring') || s.includes('neck') || s.includes('bangle') || s.includes('brace') || s.includes('ornament')
      ? Gem
      : s.includes('serum') || s.includes('lotion') || s.includes('moist') || s.includes('wash') || s.includes('shampoo') || s.includes('condit')
        ? Droplets
        : s.includes('mask') || s.includes('skin')
          ? Flower2
          : s.includes('kid')
            ? Heart
            : s.includes('men')
              ? Sun
              : s.includes('women')
                ? Crown
                : Tag;

  return <Icon className="h-7 w-7 text-[#4B004B] transition-colors duration-300 group-hover:text-[#830283]" strokeWidth={1.75} />;
}

export default function FeaturedSubcategories({
  initialCategories,
  initialHomepageCategoryIds,
}: {
  initialCategories?: Category[];
  initialHomepageCategoryIds?: string[] | null;
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';

  const hasInitial = Array.isArray(initialCategories) && initialCategories.length > 0;

  const { data } = useQuery({
    queryKey: ['storefront-categories-tree-v2'],
    queryFn: async () => {
      const res = await categoriesApi.list();
      return {
        categories: (res.data?.categories ?? []) as Category[],
        homepageCategoryIds: (Array.isArray(res.data?.homepageCategoryIds)
          ? res.data.homepageCategoryIds
          : null) as string[] | null,
      };
    },
    initialData: hasInitial
      ? { categories: initialCategories!, homepageCategoryIds: initialHomepageCategoryIds ?? null }
      : undefined,
    staleTime: 60_000,
    refetchOnMount: hasInitial ? false : 'always',
  });

  const subcategories = useMemo(
    () =>
      collectFeaturedCategories(
        Array.isArray(data?.categories) && data.categories.length > 0 ? data.categories : initialCategories || [],
        data?.homepageCategoryIds !== undefined ? data.homepageCategoryIds : initialHomepageCategoryIds,
      ),
    [data, initialCategories, initialHomepageCategoryIds],
  );

  if (subcategories.length === 0) return null;

  return (
    <section
      className="relative overflow-hidden py-12 sm:py-16"
      style={{
        background: 'linear-gradient(180deg, #FAF8F4 0%, #FDF6FA 52%, #FAF8F4 100%)',
      }}
      data-bb-featured-subcategories={String(subcategories.length)}
    >
      <style>{`
        @keyframes bbSubcatEnter {
          0% { opacity: 0; transform: translateY(14px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .bb-subcat-tile {
          animation: bbSubcatEnter 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
      `}</style>

      {/* Subtle ambient blush & gold glow behind the grid */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -left-24 top-8 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(131,2,131,0.08) 0%, rgba(131,2,131,0) 70%)' }}
        />
        <div
          className="absolute -right-24 bottom-4 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(201,168,106,0.14) 0%, rgba(201,168,106,0) 70%)' }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Header (Blooming Buy Luxury Style) */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5CE9E] bg-white/90 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#9A742A] shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/blooming-butterfly.png" alt="" className="h-3.5 w-3.5 object-contain" />
            <span className={isBn ? 'tracking-normal text-xs' : ''}>
              {isBn ? 'ক্যাটাগরি কালেকশন' : 'Featured Categories'}
            </span>
          </span>

          <h2
            className={`mt-3 font-serif text-2xl font-extrabold text-[#4B004B] sm:text-3xl ${
              isBn ? 'leading-[1.5]' : 'tracking-tight'
            }`}
          >
            {isBn ? 'আপনার পছন্দের সাব-ক্যাটাগরি' : 'Featured Category'}
          </h2>
          <p className={`mt-1.5 text-sm text-[#5F4B6B] sm:text-base ${isBn ? 'leading-[1.65]' : ''}`}>
            {isBn
              ? 'ফিচার্ড সাব-ক্যাটাগরি থেকে আপনার পছন্দের বিউটি ও লাইফস্টাইল পণ্য বেছে নিন!'
              : 'Get your desired beauty & lifestyle essentials from Featured Category!'}
          </p>
        </div>

        {/* Animated Sub-Category Icon Buttons Grid — 3 columns on Phone View */}
        <div className="mt-7 grid grid-cols-3 gap-2.5 sm:mt-8 sm:grid-cols-4 sm:gap-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
          {subcategories.map((sub, idx) => {
            const label = isBn ? (sub.nameBn?.trim() || sub.nameEn) : sub.nameEn;
            const imgSrc = sub.imageUrl ? resolvePublicMediaUrl(sub.imageUrl) : '';

            return (
              <Link
                key={sub.id}
                href={`/${locale}/products?category=${encodeURIComponent(sub.id)}`}
                style={{ animationDelay: `${Math.min(idx * 35, 420)}ms` }}
                className="bb-subcat-tile group relative flex min-h-[108px] flex-col items-center justify-between overflow-hidden rounded-[18px] border border-[#EFE2CE] bg-white/95 px-2 py-3 text-center shadow-[0_8px_22px_-14px_rgba(75,0,75,0.16)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[#C9A86A] hover:bg-white hover:shadow-[0_18px_36px_-14px_rgba(131,2,131,0.26)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#830283] sm:min-h-[126px] sm:rounded-[20px] sm:px-3 sm:py-4"
              >
                {/* Soft top blush/champagne sheen on hover */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  style={{
                    background: 'radial-gradient(ellipse at top, rgba(242,228,198,0.45) 0%, rgba(255,255,255,0) 75%)',
                  }}
                />

                {/* Icon Stage */}
                <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FAF8F4] to-[#FFF4FA] ring-1 ring-[#F2E4C6]/80 transition-all duration-300 group-hover:scale-110 group-hover:-translate-y-0.5 group-hover:ring-[#C9A86A] sm:h-16 sm:w-16">
                  {imgSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgSrc}
                      alt={label}
                      loading="lazy"
                      className="h-11 w-11 object-contain transition-transform duration-300 group-hover:scale-105 sm:h-12 sm:w-12"
                    />
                  ) : sub.icon ? (
                    <span className="text-2xl leading-none sm:text-3xl" role="img" aria-label={label}>
                      {sub.icon}
                    </span>
                  ) : (
                    <FallbackSubcatIcon slug={sub.slug} />
                  )}
                </div>

                {/* Subcategory Name at Bottom */}
                <span
                  className={`relative z-10 mt-3 line-clamp-2 text-xs font-bold text-[#261430] transition-colors duration-200 group-hover:text-[#830283] sm:text-[13px] ${
                    isBn ? 'leading-[1.5]' : 'leading-snug'
                  }`}
                >
                  {label}
                </span>

                {/* Animated Blooming Buy Plum-to-Gold Bottom Bar */}
                <span
                  aria-hidden
                  className="absolute bottom-0 left-1/2 h-[3px] w-0 -translate-x-1/2 rounded-full transition-all duration-300 group-hover:w-3/5"
                  style={{
                    background: 'linear-gradient(90deg, #4B004B 0%, #830283 50%, #C9A86A 100%)',
                  }}
                />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
