'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { categoriesApi } from '@/lib/api';
import { cloudinaryUrl } from '@/lib/mediaUrl';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import type { CategoryProductBannerGroup, CategoryProductBannerSlide } from '@/lib/fetchStorefrontCatalog';
import type { ProductDetail } from '@/types';

interface FlatCat {
  id: string;
  parentId?: string | null;
  slug?: string;
}

function flattenCatNodes(nodes: unknown, out: FlatCat[] = []): FlatCat[] {
  if (!Array.isArray(nodes)) return out;
  for (const n of nodes as Array<Record<string, unknown>>) {
    if (!n || !n.id) continue;
    out.push({
      id: String(n.id),
      parentId: n.parentId ? String(n.parentId) : n.parent_id ? String(n.parent_id) : null,
      slug: n.slug ? String(n.slug) : undefined,
    });
    if (Array.isArray(n.children)) flattenCatNodes(n.children, out);
  }
  return out;
}

/**
 * Product-Page Top Category/Subcategory Banner Slider.
 * Automatically matches the product's direct subcategory first, then walks up parent categories,
 * rendering an auto-sliding banner carousel with customizable transitions right after the header.
 */
export default function CategoryProductBannerSlider({ product }: { product: ProductDetail }) {
  const { settings } = useStorefrontSettings();
  const [current, setCurrent] = useState(0);
  const [mounted, setMounted] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const groups: CategoryProductBannerGroup[] = useMemo(
    () =>
      Array.isArray(settings?.categoryProductBanners)
        ? settings.categoryProductBanners.filter(
            (g) => g && g.enabled !== false && g.categoryId && Array.isArray(g.slides) && g.slides.length > 0,
          )
        : [],
    [settings?.categoryProductBanners],
  );

  // Only fetch categories tree when at least one category banner group is configured
  const { data: catData } = useQuery({
    queryKey: ['categories-for-pdp-banners'],
    queryFn: () => categoriesApi.list().then((r) => r.data),
    enabled: groups.length > 0,
    staleTime: 5 * 60_000,
  });

  const matchedGroup = useMemo(() => {
    if (groups.length === 0) return null;

    // Collect all direct category/subcategory IDs & slugs on the product
    const directIds: string[] = [];
    const directSlugs: string[] = [];
    const pushId = (v?: unknown) => {
      const s = String(v || '').trim();
      if (s && !directIds.includes(s)) directIds.push(s);
    };
    const pushSlug = (v?: unknown) => {
      const s = String(v || '').trim().toLowerCase();
      if (s && !directSlugs.includes(s)) directSlugs.push(s);
    };

    pushId(product.categoryId);
    pushId(product.category?.id);
    pushSlug((product.category as { slug?: string } | undefined)?.slug);
    const pCats = (product as unknown as { categories?: Array<{ id?: string; slug?: string; parentId?: string }> }).categories;
    if (Array.isArray(pCats)) {
      for (const c of pCats) {
        pushId(c?.id);
        pushSlug(c?.slug);
      }
    }

    // Priority 1: Direct subcategory / category match
    const directMatch = groups.find(
      (g) =>
        directIds.includes(String(g.categoryId)) ||
        (g.categorySlug && directSlugs.includes(String(g.categorySlug).toLowerCase())),
    );
    if (directMatch) return directMatch;

    // Priority 2: Walk up parent category chain (e.g. Hair Serum -> Hair Care; Moisturiser -> Skin Care)
    const rawCats = Array.isArray(catData) ? catData : Array.isArray(catData?.categories) ? catData.categories : [];
    const flat = flattenCatNodes(rawCats);
    const byId = new Map(flat.map((c) => [c.id, c]));

    const ancestorIds: string[] = [];
    for (const startId of directIds) {
      let cur = byId.get(startId);
      let depth = 0;
      while (cur?.parentId && depth < 6) {
        if (!ancestorIds.includes(cur.parentId)) ancestorIds.push(cur.parentId);
        cur = byId.get(cur.parentId);
        depth += 1;
      }
    }

    for (const ancId of ancestorIds) {
      const ancMatch = groups.find((g) => String(g.categoryId) === ancId);
      if (ancMatch) return ancMatch;
    }

    return null;
  }, [groups, product, catData]);

  const slides: CategoryProductBannerSlide[] = useMemo(() => {
    if (!matchedGroup) return [];
    return [...(matchedGroup.slides || [])]
      .filter((s) => s && s.enabled !== false && (s.imageUrl || s.videoUrl))
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
  }, [matchedGroup]);

  const transitionRaw = String(matchedGroup?.transition || 'slide').toLowerCase();
  const transition: 'slide' | 'fade' | 'zoom' | 'flip' | 'coverflow' =
    transitionRaw === 'fade' ||
    transitionRaw === 'zoom' ||
    transitionRaw === 'flip' ||
    transitionRaw === 'coverflow'
      ? transitionRaw
      : 'slide';
  const useStacked = mounted && transition !== 'slide';
  const rotationMs = Math.max(1500, Number(matchedGroup?.rotationMs) || 5500);

  useEffect(() => {
    setCurrent(0);
  }, [matchedGroup?.id]);

  const goTo = useCallback(
    (index: number) => {
      if (slides.length === 0) return;
      const nextIdx = ((index % slides.length) + slides.length) % slides.length;
      setCurrent(nextIdx);
      const el = trackRef.current;
      if (el && !useStacked) {
        el.scrollTo({ left: (el.clientWidth || 1) * nextIdx, behavior: 'smooth' });
      }
    },
    [slides.length, useStacked],
  );

  useEffect(() => {
    if (!mounted || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setCurrent((prev) => {
        const nextIdx = (prev + 1) % slides.length;
        const el = trackRef.current;
        if (el && !useStacked) {
          el.scrollTo({ left: (el.clientWidth || 1) * nextIdx, behavior: 'smooth' });
        }
        return nextIdx;
      });
    }, rotationMs);
    return () => window.clearInterval(id);
  }, [mounted, slides.length, rotationMs, useStacked]);

  if (slides.length === 0) return null;

  return (
    <section
      className="relative w-full overflow-visible px-3 pt-3 pb-4 md:px-[1in] md:pt-4 md:pb-6"
      data-ob-pdp-cat-banners={String(slides.length)}
      data-ob-pdp-cat-transition={transition}
    >
      <div
        className="relative w-full overflow-hidden rounded-[18px] shadow-[0_16px_38px_-10px_rgba(12,4,22,0.40),0_6px_16px_-6px_rgba(75,0,75,0.22)] ring-1 ring-black/15 md:rounded-[24px]"
        style={useStacked ? { perspective: '1400px' } : undefined}
      >
        <div
          ref={trackRef}
          style={
            useStacked
              ? {
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '8 / 3',
                  maxHeight: '52vh',
                  overflow: 'hidden',
                  backgroundColor: '#FAF8F4',
                }
              : {
                  display: 'flex',
                  width: '100%',
                  overflowX: 'auto',
                  overflowY: 'hidden',
                  scrollSnapType: 'x mandatory',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  maxHeight: '52vh',
                }
          }
        >
          {slides.map((s, i) => {
            const isActive = i === current;
            const stackedStyle: CSSProperties | undefined = useStacked
              ? {
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  zIndex: isActive ? 2 : 1,
                  pointerEvents: isActive ? 'auto' : 'none',
                  opacity: isActive ? 1 : 0,
                  transition:
                    transition === 'zoom'
                      ? 'opacity 750ms ease, transform 850ms cubic-bezier(0.22,1,0.36,1)'
                      : transition === 'flip'
                        ? 'opacity 650ms ease, transform 750ms cubic-bezier(0.22,1,0.36,1)'
                        : transition === 'coverflow'
                          ? 'opacity 650ms ease, transform 700ms cubic-bezier(0.22,1,0.36,1)'
                          : 'opacity 700ms ease-in-out',
                  transform:
                    transition === 'zoom'
                      ? isActive ? 'scale(1)' : 'scale(1.08)'
                      : transition === 'flip'
                        ? isActive ? 'rotateY(0deg) scale(1)' : 'rotateY(-20deg) scale(0.95)'
                        : transition === 'coverflow'
                          ? isActive ? 'translateX(0) scale(1)' : i < current ? 'translateX(-12%) scale(0.92)' : 'translateX(12%) scale(0.92)'
                          : 'none',
                }
              : undefined;

            const media =
              s.mediaType === 'video' && s.videoUrl ? (
                <video
                  src={s.videoUrl}
                  poster={s.imageUrl || undefined}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cloudinaryUrl(s.imageUrl, { width: 1600 }) || s.imageUrl}
                  alt={s.alt || matchedGroup?.categoryName || 'Category Banner'}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              );

            const content = s.linkUrl ? (
              <Link href={s.linkUrl} className="block h-full w-full">
                {media}
              </Link>
            ) : (
              media
            );

            return (
              <div
                key={s.id || i}
                style={
                  stackedStyle || {
                    position: 'relative',
                    flex: '0 0 100%',
                    width: '100%',
                    aspectRatio: '8 / 3',
                    maxHeight: '52vh',
                    scrollSnapAlign: 'start',
                  }
                }
              >
                {content}
              </div>
            );
          })}
        </div>

        {slides.length > 1 && (
          <>
            <div className="absolute bottom-2.5 right-3 z-20 flex items-center gap-1.5 sm:bottom-3.5 sm:right-4">
              <button
                type="button"
                onClick={() => goTo(current - 1)}
                aria-label="Previous banner"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65 sm:h-9 sm:w-9"
              >
                <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <button
                type="button"
                onClick={() => goTo(current + 1)}
                aria-label="Next banner"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65 sm:h-9 sm:w-9"
              >
                <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>
            <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-1.5">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Banner ${i + 1}`}
                  className="h-2 rounded-full transition-all"
                  style={{
                    width: i === current ? 22 : 8,
                    background: i === current ? '#FFFFFF' : 'rgba(255,255,255,0.48)',
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
