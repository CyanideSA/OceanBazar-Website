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
      className="relative border-y border-[#EADBC0]/70 bg-[#FAF8F4] py-10 sm:py-14"
      data-bb-featured-subcategories={String(subcategories.length)}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Clean Editorial Header */}
        <div className="mx-auto max-w-2xl text-center">
          <h2
            className={`font-serif text-2xl font-bold text-[#4B004B] sm:text-3xl ${
              isBn ? 'leading-[1.5]' : 'tracking-tight'
            }`}
          >
            {isBn ? 'জনপ্রিয় ক্যাটাগরি' : 'Featured Categories'}
          </h2>
          <p className={`mt-1.5 text-sm text-[#6B5A76] sm:text-base ${isBn ? 'leading-[1.65]' : ''}`}>
            {isBn
              ? 'স্কিনকেয়ার, নেলস, হেয়ার কেয়ার ও গহনা — সব এক জায়গায়'
              : 'Explore skincare, press-on nails, hair care, and everyday ornaments'}
          </p>
        </div>

        {/* Clean Single-Layer Category Tiles — 3 columns on Phone View */}
        <div className="mt-7 grid grid-cols-3 gap-2.5 sm:mt-8 sm:grid-cols-4 sm:gap-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
          {subcategories.map((sub) => {
            const label = isBn ? (sub.nameBn?.trim() || sub.nameEn) : sub.nameEn;
            const imgSrc = sub.imageUrl ? resolvePublicMediaUrl(sub.imageUrl) : '';

            return (
              <Link
                key={sub.id}
                href={`/${locale}/products?category=${encodeURIComponent(sub.id)}`}
                className="group flex min-h-[104px] flex-col items-center justify-center rounded-2xl border border-[#EADBC0] bg-white px-2 py-3.5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-[#830283] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#830283] sm:min-h-[118px] sm:px-3 sm:py-4"
              >
                {/* Single clean icon without inner card box */}
                <div className="flex h-12 w-12 items-center justify-center transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14">
                  {imgSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgSrc}
                      alt={label}
                      loading="lazy"
                      className="h-11 w-11 object-contain sm:h-12 sm:w-12"
                    />
                  ) : sub.icon ? (
                    <span className="text-2xl leading-none sm:text-3xl" role="img" aria-label={label}>
                      {sub.icon}
                    </span>
                  ) : (
                    <FallbackSubcatIcon slug={sub.slug} />
                  )}
                </div>

                {/* Subcategory Name */}
                <span
                  className={`mt-2.5 line-clamp-2 text-xs font-semibold text-[#261430] transition-colors duration-200 group-hover:text-[#830283] sm:text-[13px] ${
                    isBn ? 'leading-[1.5]' : 'leading-snug'
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
