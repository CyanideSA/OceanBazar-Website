'use client';

import { Suspense, useState, useCallback, useEffect } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { SlidersHorizontal, Package, X, ChevronLeft, ChevronRight, Sparkles, Search } from 'lucide-react';
import { productsApi } from '@/lib/api';
import { logStorefrontSearch } from '@/lib/logSearch';
import ProductCard from '@/components/product/ProductCard';
import { ProductGridSkeleton } from '@/components/shared/Skeleton';
import ProductFilterSidebar, {
  type FiltersData,
  type ActiveFilters,
} from '@/components/product/ProductFilterSidebar';
import type { Product } from '@/types';

type ProductsListResponse = {
  products: Product[];
  pagination?: { total?: number; page?: number; limit?: number; pages?: number };
};

export type ProductsPageClientProps = {
  initialData?: ProductsListResponse | null;
  initialFiltersData?: FiltersData | null;
};

function ProductsPageInner({ initialData, initialFiltersData }: ProductsPageClientProps) {
  const t = useTranslations('product');
  const tc = useTranslations('common');
  const locale = useLocale();
  const searchParams = useSearchParams();

  // ─── Filter state ──────────────────────────────────────────────────────────
  const [page, setPage] = useState(1);
  const urlSearch = (searchParams.get('search') || searchParams.get('q') || '').trim();
  const trustBadge = (searchParams.get('trustBadge') || '').trim();
  const [search, setSearch] = useState(urlSearch);
  const [sort, setSort] = useState('createdAt_desc');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [trustBadgeMeta, setTrustBadgeMeta] = useState<{
    slug: string;
    nameEn?: string;
    nameBn?: string;
    descriptionEn?: string;
    descriptionBn?: string;
    iconUrl?: string;
    color?: string;
  } | null>(null);

  const [filters, setFilters] = useState<ActiveFilters>({
    category: searchParams.get('category') ?? '',
    brands: searchParams.get('brand') ? [searchParams.get('brand')!] : [],
    minPrice: null,
    maxPrice: null,
    rating: null,
    collection: '',
  });

  // Sync URL searchParams → filter state (header search, category links, etc.)
  useEffect(() => {
    const urlCategory = searchParams.get('category') ?? '';
    const urlBrand = searchParams.get('brand') ?? '';
    const nextSearch = (searchParams.get('search') || searchParams.get('q') || '').trim();
    setSearch(nextSearch);
    setFilters((prev) => ({
      ...prev,
      category: urlCategory,
      brands: urlBrand ? [urlBrand] : prev.brands.length > 0 && !urlBrand ? prev.brands : [],
    }));
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    if (!trustBadge) {
      setTrustBadgeMeta(null);
      return;
    }
    let cancelled = false;
    const base = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
    fetch(`${base}/api/trust-badges/${encodeURIComponent(trustBadge)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        const badge = json?.badge || json;
        if (badge?.slug) setTrustBadgeMeta(badge);
        else setTrustBadgeMeta({ slug: trustBadge });
      })
      .catch(() => {
        if (!cancelled) setTrustBadgeMeta({ slug: trustBadge });
      });
    return () => {
      cancelled = true;
    };
  }, [trustBadge]);

  // Fetch filter metadata from DB
  const { data: filtersData } = useQuery({
    queryKey: ['product-filters', locale],
    queryFn: () => productsApi.filters(locale).then((r) => r.data as FiltersData),
    staleTime: 5 * 60 * 1000,
    initialData: initialFiltersData ?? undefined,
  });

  // Handle filter changes — reset page to 1
  const handleFilterChange = useCallback((next: Partial<ActiveFilters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
    setPage(1);
  }, []);

  // Build API params from active filters
  const apiParams = {
    page,
    search: search || undefined,
    category: filters.category || undefined,
    brands: filters.brands.length > 0 ? filters.brands.join(',') : undefined,
    minPrice: filters.minPrice ?? undefined,
    maxPrice: filters.maxPrice ?? undefined,
    rating: filters.rating ?? undefined,
    collection: filters.collection || undefined,
    trustBadge: trustBadge || undefined,
    sort,
    lang: locale,
    limit: 24,
  };

  const seededFirstPage =
    Boolean(initialData) &&
    page === 1 &&
    search === urlSearch &&
    !trustBadge &&
    filters.category === (searchParams.get('category') ?? '') &&
    filters.brands.join(',') === (searchParams.get('brand') ?? '') &&
    filters.minPrice == null &&
    filters.maxPrice == null &&
    filters.rating == null &&
    !filters.collection &&
    sort === 'createdAt_desc';

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ['products', apiParams],
    queryFn: () =>
      productsApi.list(apiParams).then((r) => r.data as ProductsListResponse),
    placeholderData: keepPreviousData,
    initialData: seededFirstPage ? (initialData ?? undefined) : undefined,
    staleTime: (initialData?.products?.length ?? 0) > 0 ? 60_000 : 0,
    initialDataUpdatedAt: (initialData?.products?.length ?? 0) > 0 ? Date.now() : 0,
  });

  const products: Product[] = data?.products ?? (seededFirstPage ? initialData?.products : undefined) ?? [];
  const pagination = data?.pagination ?? (seededFirstPage ? initialData?.pagination : undefined);
  const pageCount = pagination?.pages ?? 0;

  useEffect(() => {
    const q = (searchParams.get('q') || searchParams.get('search') || '').trim();
    if (q.length < 2 || isLoading || isFetching) return;
    logStorefrontSearch(q, 'products', { locale, resultCount: pagination?.total });
  }, [searchParams, locale, isLoading, isFetching, pagination?.total]);


  // Count active filters for badge
  const activeCount =
    (filters.category ? 1 : 0) +
    filters.brands.length +
    (filters.minPrice !== null || filters.maxPrice !== null ? 1 : 0) +
    (filters.rating !== null ? 1 : 0) +
    (filters.collection ? 1 : 0);

  const clearAll = () => {
    setFilters({ category: '', brands: [], minPrice: null, maxPrice: null, rating: null, collection: '' });
    setSearch('');
    setPage(1);
  };

  // Close mobile drawer on ESC
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Bulletproof body scroll lock (desktop + iOS Safari + Android Chrome) so ONLY the filter drawer scrolls when open
  useEffect(() => {
    if (!mobileOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [mobileOpen]);

  // Pagination helpers
  const maxVisiblePages = 5;
  const paginationStart = Math.max(1, page - Math.floor(maxVisiblePages / 2));
  const paginationEnd = Math.min(pageCount, paginationStart + maxVisiblePages - 1);
  const visiblePages = Array.from({ length: paginationEnd - paginationStart + 1 }, (_, i) => paginationStart + i);

  return (
    <div
      className="container-tight relative py-5 sm:py-8"
      data-ob-ssr-products={String(products.length)}
    >
      {isFetching && !isLoading && (
        <div
          className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-0.5 rounded-full bg-primary/30 animate-pulse"
          aria-hidden
        />
      )}
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
        <h1 className="text-xl font-bold text-foreground sm:text-2xl">{t('pageTitle')}</h1>
        <p className="text-sm text-muted-foreground">
          {pagination?.total ?? (data as { total?: number } | undefined)?.total ?? products.length} {t('results')}
        </p>
      </div>

      {trustBadge ? (
        <div
          className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F2E4C6] bg-[#FAF8F4] p-4 sm:mb-6"
          data-ob-trust-filter={trustBadge}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C9A86A]">
              {locale === 'bn' ? 'ট্রাস্ট ব্যাজ' : 'Trust badge'}
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#4B004B]">
              {locale === 'bn'
                ? trustBadgeMeta?.nameBn || trustBadgeMeta?.nameEn || trustBadge
                : trustBadgeMeta?.nameEn || trustBadgeMeta?.nameBn || trustBadge}
            </h2>
            {(trustBadgeMeta?.descriptionEn || trustBadgeMeta?.descriptionBn) && (
              <p className="mt-1 max-w-2xl text-sm text-[#4B004B]/75">
                {locale === 'bn'
                  ? trustBadgeMeta?.descriptionBn || trustBadgeMeta?.descriptionEn
                  : trustBadgeMeta?.descriptionEn || trustBadgeMeta?.descriptionBn}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.delete('trustBadge');
                window.history.replaceState({}, '', url.toString());
                window.dispatchEvent(new Event('popstate'));
                // Force client navigation refresh via full path without trustBadge
                window.location.assign(`/${locale}/products${url.search}`);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#C9A86A]/50 bg-white px-3 py-1 text-xs font-semibold text-[#4B004B]"
            >
              <X className="h-3.5 w-3.5" />
              {trustBadgeMeta?.nameEn || trustBadge}
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex gap-6 lg:gap-8">
        {/* ─── Desktop Sticky Luxury Filter Sidebar ─────────────────────────── */}
        <aside className="hidden lg:block w-64 flex-shrink-0">
          <div className="sticky top-24 flex max-h-[calc(100vh-7rem)] flex-col overflow-hidden rounded-[24px] border-2 border-[#E8D8BC] bg-white/95 shadow-[0_18px_40px_-20px_rgba(75,0,75,0.18)]">
            <div
              className="flex shrink-0 items-center justify-between px-4 py-3 text-white"
              style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #C2185B 100%)' }}
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#FDE047]" />
                <span className="text-xs font-extrabold uppercase tracking-[0.14em]">
                  {locale === 'bn' ? 'অ্যাডভান্সড ফিল্টার' : 'Advanced Filters'}
                </span>
              </div>
              {activeCount > 0 ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FDE047] hover:bg-white/30"
                >
                  {locale === 'bn' ? 'মুছুন' : 'Reset'} ({activeCount})
                </button>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              <ProductFilterSidebar
                filters={filtersData ?? null}
                active={filters}
                onChange={handleFilterChange}
              />
            </div>
          </div>
        </aside>

        {/* ─── Main Content ──────────────────────────────────────────────────── */}
        <div className="min-w-0 flex-1">
          {/* Search + Sort + Mobile filter toggle */}
          <div className="mb-5 flex flex-col gap-2.5 sm:mb-6 sm:flex-row">
            {/* Mobile Advanced Filter button */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/70 px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(131,2,131,0.5)] transition hover:brightness-110 active:scale-[0.98] lg:hidden"
              style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
            >
              <SlidersHorizontal className="h-4 w-4 text-[#FDE047]" />
              <span>{locale === 'bn' ? 'অ্যাডভান্সড ফিল্টার' : 'Advanced Filters'}</span>
              {activeCount > 0 && (
                <span className="ml-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FDE047] px-1.5 text-[11px] font-black text-[#4B004B]">
                  {activeCount}
                </span>
              )}
            </button>

            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#830283]" />
              <input
                type="search"
                placeholder={locale === 'bn' ? 'পণ্য, ব্র্যান্ড বা বাংলিশে খুঁজুন…' : `${tc('search')} products, brands or Banglish…`}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="min-h-[46px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-white pl-10 pr-4 py-2.5 text-sm font-medium text-[#1E1326] placeholder:text-[#8E7B9C] focus:border-[#830283] focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="min-h-[46px] rounded-2xl border-2 border-[#E7DCC8] bg-white px-4 py-2.5 text-sm font-bold text-[#4B004B] focus:border-[#830283] focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
            >
              <option value="createdAt_desc">{t('sortNewest')}</option>
              <option value="price_asc">{t('sortPriceLow')}</option>
              <option value="price_desc">{t('sortPriceHigh')}</option>
            </select>
          </div>

          {/* Active filter chips */}
          {activeCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {filters.category && filtersData && (
                <FilterChip
                  label={findCategoryName(filtersData.categories, filters.category, locale)}
                  onRemove={() => handleFilterChange({ category: '' })}
                />
              )}
              {filters.brands.map((bId) => (
                <FilterChip
                  key={bId}
                  label={filtersData?.brands.find((b) => b.id === bId)?.[locale === 'bn' ? 'nameBn' : 'nameEn'] ?? bId}
                  onRemove={() => handleFilterChange({ brands: filters.brands.filter((b) => b !== bId) })}
                />
              ))}
              {(filters.minPrice !== null || filters.maxPrice !== null) && (
                <FilterChip
                  label={`৳${filters.minPrice ?? 0} – ৳${filters.maxPrice ?? '∞'}`}
                  onRemove={() => handleFilterChange({ minPrice: null, maxPrice: null })}
                />
              )}
              {filters.rating !== null && (
                <FilterChip
                  label={`${filters.rating}★ & Up`}
                  onRemove={() => handleFilterChange({ rating: null })}
                />
              )}
              {filters.collection && (
                <FilterChip
                  label={filtersData?.collections.find((c) => c.key === filters.collection)?.[locale === 'bn' ? 'labelBn' : 'labelEn'] ?? filters.collection}
                  onRemove={() => handleFilterChange({ collection: '' })}
                />
              )}
              <button
                onClick={clearAll}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {tc('clearFilters')}
              </button>
            </div>
          )}

          {/* Product grid */}
          {isLoading ? (
            <ProductGridSkeleton count={12} />
          ) : isError ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
              <Package className="h-10 w-10 text-muted-foreground/30" />
              <p className="font-semibold text-foreground">{tc('error')}</p>
              <p className="text-sm text-muted-foreground">{tc('retry')}</p>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
              <Package className="h-10 w-10 text-muted-foreground/30" />
              <p className="font-semibold text-foreground">{t('noResults')}</p>
              <button type="button" onClick={clearAll} className="mt-1 text-sm font-semibold text-primary hover:underline">
                {tc('clearFilters')}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {/* Pagination */}
              {pageCount > 1 && (
                <div className="flex items-center justify-center gap-1.5 mt-8">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {paginationStart > 1 && (
                    <>
                      <PageBtn n={1} current={page} onSelect={setPage} />
                      {paginationStart > 2 && <span className="px-1 text-muted-foreground">...</span>}
                    </>
                  )}
                  {visiblePages.map((p) => (
                    <PageBtn key={p} n={p} current={page} onSelect={setPage} />
                  ))}
                  {paginationEnd < pageCount && (
                    <>
                      {paginationEnd < pageCount - 1 && <span className="px-1 text-muted-foreground">...</span>}
                      <PageBtn n={pageCount} current={page} onSelect={setPage} />
                    </>
                  )}
                  <button
                    disabled={page >= pageCount}
                    onClick={() => setPage(page + 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ─── High-Conversion Mobile Advanced Filter Drawer (z-[85] above MobileBottomNav) ─── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[85] flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={locale === 'bn' ? 'অ্যাডভান্সড ফিল্টার' : 'Advanced Filters'}
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-[80] bg-[#1E0826]/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />

          {/* Drawer: Flex column locked to 100dvh so Header (with X) & Footer (with Clear/Show) NEVER scroll away */}
          <div
            className="relative z-[85] flex h-[100dvh] w-[320px] max-w-[88vw] flex-col overflow-hidden border-r-2 border-[#E5D3B3] bg-[#FAF8F4] shadow-[0_24px_64px_rgba(75,0,75,0.42)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Always-Visible Pinned Luxury Header with Prominent X Close Button */}
            <div
              className="flex shrink-0 items-center justify-between gap-2 px-4 py-3.5 text-white shadow-md"
              style={{
                background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
                paddingTop: 'max(14px, env(safe-area-inset-top, 14px))',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-[#F2E4C6]/40">
                  <Sparkles className="h-4 w-4 text-[#FDE047]" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-black uppercase tracking-wider text-white">
                    {locale === 'bn' ? 'অ্যাডভান্সড ফিল্টার' : 'Advanced Filters'}
                  </h2>
                  <p className="text-[11px] font-semibold text-[#FCE7F3]">
                    {pagination?.total ?? products.length} {t('results')}
                    {activeCount > 0 ? ` · ${activeCount} ${locale === 'bn' ? 'সক্রিয়' : 'active'}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={locale === 'bn' ? 'বন্ধ করুন' : 'Close filters'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F2E4C6] bg-white text-[#4B004B] shadow-md transition active:scale-95"
              >
                <X className="h-5 w-5" strokeWidth={2.6} />
              </button>
            </div>

            {/* Dedicated Scrollable Filter Body (scrolls ONLY this panel; never leaks to page behind) */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 py-4">
              <div className="rounded-2xl border border-[#EAE0CE] bg-white p-4 shadow-sm">
                <ProductFilterSidebar
                  filters={filtersData ?? null}
                  active={filters}
                  onChange={(next) => {
                    handleFilterChange(next);
                  }}
                />
              </div>
            </div>

            {/* Always-Reachable Pinned Bottom Action Bar (cleanly above safe area & MobileBottomNav) */}
            <div
              className="flex shrink-0 items-center gap-2.5 border-t-2 border-[#E5D3B3] bg-white px-4 pt-3 shadow-[0_-10px_28px_-10px_rgba(75,0,75,0.16)]"
              style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 14px))' }}
            >
              <button
                type="button"
                onClick={() => {
                  clearAll();
                  setMobileOpen(false);
                }}
                className="min-h-[46px] flex-1 rounded-2xl border-2 border-[#DFC79E] bg-[#FFFDF8] px-3 py-2.5 text-xs font-extrabold text-[#4B004B] transition hover:bg-[#FAF5FF] active:scale-[0.98]"
              >
                {locale === 'bn' ? 'সব মুছুন' : 'Clear All'}
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="min-h-[46px] flex-[1.5] rounded-2xl border border-[#F2E4C6]/65 px-4 py-2.5 text-xs font-black text-white shadow-[0_12px_24px_-8px_rgba(131,2,131,0.55)] transition hover:brightness-110 active:scale-[0.98]"
                style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 50%, #D9266E 100%)' }}
              >
                {locale === 'bn'
                  ? `পণ্য দেখুন (${pagination?.total ?? products.length})`
                  : `Show Results (${pagination?.total ?? products.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductsPageClient(props: ProductsPageClientProps) {
  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <ProductsPageInner {...props} />
    </Suspense>
  );
}

// ─── Small helper components ────────────────────────────────────────────────

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
      {label}
      <button onClick={onRemove} className="ml-0.5 hover:text-primary/70">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function PageBtn({ n, current, onSelect }: { n: number; current: number; onSelect: (p: number) => void }) {
  return (
    <button
      onClick={() => onSelect(n)}
      className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
        n === current
          ? 'bg-primary text-primary-foreground'
          : 'border border-border bg-background text-foreground hover:bg-accent'
      }`}
    >
      {n}
    </button>
  );
}

function findCategoryName(
  categories: Array<{ id: string; nameEn: string; nameBn: string; children?: Array<{ id: string; nameEn: string; nameBn: string }> }>,
  id: string,
  locale: string,
): string {
  for (const cat of categories) {
    if (cat.id === id) return locale === 'bn' ? cat.nameBn : cat.nameEn;
    if (cat.children) {
      for (const child of cat.children) {
        if (child.id === id) return locale === 'bn' ? child.nameBn : child.nameEn;
      }
    }
  }
  return id;
}
