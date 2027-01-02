'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useQuery, useMutation } from '@tanstack/react-query';
import { notFound } from 'next/navigation';
import { useShopRouter } from '@/lib/shopNavigation';
import Link from 'next/link';
import { AlertTriangle, Truck, Bell, Zap, Clock, Check } from 'lucide-react';
import TrustBadgeIcon from '@/components/shared/TrustBadgeIcon';
import { useToast } from '@/hooks/useToast';
import { productsApi, cartApi, stockNotifyApi, resolvePublicApiBase } from '@/lib/api';
import { useCartStore } from '@/stores/cartStore';
import { useNormalizedCart } from '@/hooks/useNormalizedCart';
import { useAuthStore } from '@/stores/authStore';
import { isIosWebKit } from '@/lib/iosSafari';
import { debugSessionLog } from '@/lib/debugSessionLog';
import { calculatePrice } from '@/lib/pricing';
import PricingBlock from '@/components/product/PricingBlock';
import ProductZoomGallery from '@/components/product/ProductZoomGallery';
import ProductVariantSelectors from '@/components/product/ProductVariantSelectors';
import ProductStarRating from '@/components/product/ProductStarRating';
import ProductDetailTabs from '@/components/product/ProductDetailTabs';
import ProductBannerCarousel from '@/components/product/ProductBannerCarousel';
import ProductRelatedSections from '@/components/product/ProductRelatedSections';
import CategoryProductBannerSlider from '@/components/product/CategoryProductBannerSlider';
import ProductBlogPosts from '@/components/product/ProductBlogPosts';
import ProductActionsBar from '@/components/product/ProductActionsBar';
import type { ProductDetail } from '@/types';
import {
  emptySelection,
  formatVariantChoice,
  imagesForSelection,
  isOptionValueAvailable,
  pickVariantBySelection,
  requiresVariantSelection,
  resolveProductOptions,
  type OptionSelection,
} from '@/lib/variants';
import { getMediaUrl } from '@/lib/mediaUrl';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { useTrackRecentlyViewed } from '@/hooks/useRecentlyViewed';
import RecentlyViewedProducts from '@/components/product/RecentlyViewedProducts';
import SizeGuideModal from '@/components/product/SizeGuideModal';

function normalizeProductDetail(raw: Record<string, any>): ProductDetail {
  const d = (raw.product ?? raw) as Record<string, any>;
  return {
    ...d,
    title: d.title ?? d.name ?? '',
    description: d.description ?? null,
    categoryId: d.categoryId ?? d.category ?? '',
    status: d.status ?? 'active',
    moq: d.moq ?? 1,
    stock: d.stock ?? 0,
    tags: Array.isArray(d.tags) ? d.tags : [],
    trustBadges: Array.isArray(d.trustBadges) ? d.trustBadges : [],
    primaryImage: d.primaryImage ?? d.image ?? null,
    images: Array.isArray(d.richImages)
      ? d.richImages.map((img: any) => ({
          id: img.id,
          url: img.url,
          altEn: img.altEn ?? null,
          altBn: img.altBn ?? null,
          sortOrder: img.sortOrder ?? 0,
          mediaType: img.mediaType ?? 'image',
          isPrimary: img.isPrimary ?? false,
          colorKey: img.colorKey ?? null,
        }))
      : Array.isArray(d.images)
        ? d.images.map((item: any, i: number) => {
            if (typeof item === 'string') {
              return {
                id: i,
                url: item,
                altEn: null,
                altBn: null,
                sortOrder: i,
                mediaType: 'image' as const,
                isPrimary: i === 0,
                colorKey: null,
              };
            }
            return {
              id: item.id ?? i,
              url: item.url,
              altEn: item.altEn ?? null,
              altBn: item.altBn ?? null,
              sortOrder: item.sortOrder ?? i,
              mediaType: item.mediaType ?? 'image',
              isPrimary: item.isPrimary ?? i === 0,
              colorKey: item.colorKey ?? null,
            };
          })
        : [],
    richImages: undefined,
    retailPrice: d.retailPrice ?? null,
    wholesalePrice: d.wholesalePrice ?? null,
    pricing: d.pricing ?? { retail: null, wholesale: null },
    ratingAvg: d.rating ?? d.ratingAvg ?? null,
    ratingCount: d.ratingCount ?? d.reviewCount ?? 0,
    reviewCount: d.reviewCount ?? d.ratingCount ?? 0,
    reviews: Array.isArray(d.reviews) ? d.reviews : [],
    variants: Array.isArray(d.variants)
      ? d.variants.map((v: any) => ({
          id: String(v.id),
          name: v.name ?? v.nameEn ?? '',
          sku: v.sku ?? null,
          stock: Number(v.stock ?? 0),
          priceOverride: v.priceOverride != null && v.priceOverride !== '' ? Number(v.priceOverride) : null,
          compareAtPrice: v.compareAtPrice != null && v.compareAtPrice !== '' ? Number(v.compareAtPrice) : null,
          optionValueIds: Array.isArray(v.optionValueIds) ? v.optionValueIds.map(String) : [],
          assetIds: Array.isArray(v.assetIds) ? v.assetIds : [],
          isActive: v.isActive !== false,
          attributes:
            v.attributes && typeof v.attributes === 'object' && !Array.isArray(v.attributes)
              ? Object.fromEntries(Object.entries(v.attributes).map(([k, val]) => [k, String(val ?? '')]))
              : {},
        }))
      : [],
    options: Array.isArray(d.options) ? d.options : [],
    specifications: d.specifications ?? null,
    attributes: d.attributes ?? null,
    brandLogoUrl: d.brandLogoUrl ?? null,
    popularityRank: d.popularityRank ?? null,
    popularityLabel: d.popularityLabel ?? null,
    hasFreeShipping: Boolean(d.hasFreeShipping ?? d.freeShipping ?? false),
    banners: Array.isArray(d.banners) ? d.banners : [],
  } as ProductDetail;
}

interface Props {
  productId: string;
  locale: string;
  /** Server-fetched product so old phones can paint without waiting on a second client API round-trip. */
  initialProduct?: Record<string, unknown> | null;
}

export default function ProductDetailClient({ productId, locale, initialProduct }: Props) {
  const t = useTranslations('product');
  const td = useTranslations('productDetail');
  const tc = useTranslations('common');
  const setCart = useCartStore((s) => s.setCart);
  const setOpen = useCartStore((s) => s.setOpen);
  const addLocalItem = useCartStore((s) => s.addLocalItem);
  const safeCart = useNormalizedCart();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const { success, error: toastError } = useToast();
  const { settings } = useStorefrontSettings();
  const showProductReviews = Boolean(settings?.showProductReviews) || settings?.useDisplayOrderBoost !== false;
  const router = useShopRouter();

  const [activeImage, setActiveImage] = useState(0);
  const [selection, setSelection] = useState<OptionSelection>({});
  const [detailTab, setDetailTab] = useState<'description' | 'specs' | 'attributes' | 'tags' | 'reviews' | 'qa'>('description');
  const [stickyQty, setStickyQty] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifySent, setNotifySent] = useState(false);

  const seededProduct = initialProduct
    ? normalizeProductDetail(initialProduct as Record<string, any>)
    : undefined;

  useEffect(() => {
    // #region agent log
    debugSessionLog({
      hypothesisId: 'H10',
      location: 'ProductDetailClient.tsx:mount',
      message: 'product detail client mounted',
      data: {
        productId,
        locale,
        ios: isIosWebKit(),
        hasInitial: Boolean(seededProduct),
      },
      runId: 'post-test-ssr-product',
    });
    // #endregion
  }, [productId, locale, seededProduct]);

  const { data: product, isLoading, error, isFetching, status } = useQuery({
    queryKey: ['product', productId, locale],
    queryFn: async () => {
      try {
        const r = await productsApi.get(productId, locale);
        // #region agent log
        debugSessionLog({
          hypothesisId: 'H10',
          location: 'ProductDetailClient.tsx:queryFn-ok',
          message: 'product API resolved',
          data: { productId, status: r.status, hasData: Boolean(r.data) },
          runId: 'post-test-ssr-product',
        });
        // #endregion
        const raw = r.data as Record<string, any>;
        return normalizeProductDetail(raw);
      } catch (err) {
        // #region agent log
        debugSessionLog({
          hypothesisId: 'H10',
          location: 'ProductDetailClient.tsx:queryFn-fail',
          message: 'product API failed',
          data: {
            productId,
            errMsg: err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160),
            status: (err as { response?: { status?: number } })?.response?.status ?? null,
          },
          runId: 'post-test-ssr-product',
        });
        // #endregion
        throw err;
      }
    },
    initialData: seededProduct,
    staleTime: 60_000,
  });

  const variants = product?.variants ?? [];
  const options = useMemo(
    () => resolveProductOptions(product, locale),
    [product, locale],
  );
  const optionKey = options.map((opt) => `${opt.id}:${opt.values.map((v) => v.id).join(',')}`).join('|');

  useEffect(() => {
    setSelection(emptySelection(options));
    // Reset only when the product or its option ids change, not on every selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, optionKey]);

  const matchedVariant = useMemo(
    () => pickVariantBySelection(variants, options, selection),
    [variants, options, selection],
  );

  const allImages = product?.images ?? [];

  const visibleImages = useMemo(
    () => imagesForSelection(allImages, options, selection, matchedVariant),
    [allImages, options, selection, matchedVariant],
  );

  const galleryKey = `${matchedVariant?.id || ''}:${(matchedVariant?.assetIds || []).join(',')}:${options.map((opt) => selection[opt.id] || '').join('|')}`;

  useEffect(() => {
    setActiveImage(0);
  }, [galleryKey]);

  const effectiveStock = useMemo(() => {
    if (!product) return 0;
    if (matchedVariant) return matchedVariant.stock;
    if (variants.length === 1) return variants[0].stock;
    if (variants.length > 1) return variants.reduce((s, v) => s + v.stock, 0) || product.stock;
    return product.stock;
  }, [product, matchedVariant, variants]);

  const variantPriceOverride = matchedVariant?.priceOverride ?? null;
  const needsVariantPick = requiresVariantSelection(variants) && !matchedVariant;
  const variantIdForCart = matchedVariant?.id ?? (variants.length === 1 ? variants[0].id : null);
  /** Stock for ATC limits — never force 0 while options are unselected. */
  const showOutOfStock = !needsVariantPick && effectiveStock === 0;

  // #endregion

  const addMutation = useMutation({
    mutationFn: async (args: { qty: number; variantId?: string | null }) => {
      const id = product?.id || productId;
      if (!isAuthenticated) {
        const userType = user?.userType ?? 'retail';
        const unit =
          variantPriceOverride ??
          (product?.pricing
            ? calculatePrice(userType, product.pricing, args.qty, product?.moq).unitPrice
            : null) ??
          product?.pricing?.retail?.price ??
          product?.retailPrice ??
          0;
        return addLocalItem({
          productId: id,
          title: product?.title || 'Product',
          image: visibleImages[0]?.url ?? product?.primaryImage ?? null,
          unitPrice: typeof unit === 'number' ? unit : 0,
          quantity: args.qty,
          variantId: args.variantId ?? null,
          variantLabel: formatVariantChoice(matchedVariant, options, matchedVariant?.name),
          stock: effectiveStock,
          moq: product?.moq,
          retailMaxQty: (product?.pricing?.retail as { maxQty?: number } | undefined)?.maxQty ?? null,
        });
      }
      return cartApi.add(id, args.qty, args.variantId ?? undefined);
    },
    onError: (err: any) => {
      const status = err?.response?.status;
      if (status === 401) toastError('Please sign in at checkout to complete your order');
      else if (status === 404) toastError('This product is currently unavailable');
      else toastError(tc('error'));
    },
  });

  // Track recently viewed + click metrics (for Top Brands & Top Trending ranking)
  const retailPrice = product?.pricing?.retail?.price ?? product?.retailPrice ?? null;
  useTrackRecentlyViewed(product?.id ?? '', product?.title, product?.primaryImage, typeof retailPrice === 'number' ? retailPrice : null);

  useEffect(() => {
    if (!product?.id) return;
    fetch(`${resolvePublicApiBase()}/api/products/${encodeURIComponent(product.id)}/track`, {
      method: 'POST',
      keepalive: true,
    }).catch(() => {});
  }, [product?.id]);

  useEffect(() => {
    // #region agent log
    debugSessionLog({
      hypothesisId: 'H2',
      location: 'ProductDetailClient.tsx:query-state',
      message: 'product query state',
      data: {
        productId,
        isLoading,
        isFetching,
        status,
        hasProduct: Boolean(product),
        errName: error instanceof Error ? error.name : null,
        errMsg: error instanceof Error ? error.message.slice(0, 160) : null,
      },
    });
    // #endregion
  }, [productId, isLoading, isFetching, status, product, error]);

  if (isLoading) {
    return (
      <div className="container-tight py-8" data-ob-debug="product-skeleton">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-2xl bg-muted" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-12 w-1/2 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    // #region agent log
    debugSessionLog({
      hypothesisId: 'H6',
      location: 'ProductDetailClient.tsx:notFound',
      message: 'product missing/error → notFound()',
      data: {
        productId,
        hasProduct: Boolean(product),
        errMsg: error instanceof Error ? error.message.slice(0, 160) : String(error ?? ''),
      },
    });
    // #endregion
    notFound();
  }

  const orderCount = product.orderCount ?? 0;
  const ratingAvg = product.ratingAvg ?? 0;
  const reviewCount = product.ratingCount ?? product.reviewCount ?? 0;
  const reviews = product.reviews ?? [];
  const tag = product.tags?.[0];
  const brandLogo = product.brandLogoUrl ? getMediaUrl(product.brandLogoUrl) : null;
  const catIcon = product.category?.icon ? getMediaUrl(product.category.icon) : null;

  // Discount % matching Product Card
  const baseUnitPrice = variantPriceOverride ?? product.pricing?.retail?.price ?? product.retailPrice ?? 0;
  const baseCompareAt =
    matchedVariant?.compareAtPrice ??
    product.pricing?.retail?.compareAt ??
    (product.pricing?.retail as any)?.compareAtPrice ??
    (product as any).compareAtPrice ??
    null;
  const pdpDiscountPct =
    baseCompareAt && baseCompareAt > baseUnitPrice && baseUnitPrice > 0
      ? Math.round(((baseCompareAt - baseUnitPrice) / baseCompareAt) * 100)
      : 0;

  return (
    <>
    <div className="container-tight pb-44 pt-4 sm:pb-6 sm:pt-6 lg:pb-10 lg:pt-8">
      {/* Clean Editorial Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#6B546B]">
        <Link href={`/${locale}`} className="inline-flex min-h-[28px] items-center py-1 transition-colors hover:text-[#4B004B]">
          {locale === 'bn' ? 'হোম' : 'Home'}
        </Link>
        <span aria-hidden className="text-[#82601C]">/</span>
        <Link href={`/${locale}/products`} className="inline-flex min-h-[28px] items-center py-1 transition-colors hover:text-[#4B004B]">
          {locale === 'bn' ? 'পণ্য' : 'Products'}
        </Link>
        {(product.category?.nameEn || product.category?.nameBn) && (
          <>
            <span aria-hidden className="text-[#82601C]">/</span>
            <Link
              href={`/${locale}/products?category=${encodeURIComponent(product.category.id || product.categoryId || '')}`}
              className="inline-flex min-h-[28px] items-center py-1 transition-colors hover:text-[#4B004B]"
            >
              {locale === 'bn' ? (product.category.nameBn || product.category.nameEn) : product.category.nameEn}
            </Link>
          </>
        )}
        <span aria-hidden className="text-[#82601C]">/</span>
        <span className="truncate max-w-[220px] sm:max-w-xs font-semibold text-[#4B004B]">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-12">
        <div className="relative">
          {pdpDiscountPct > 0 && (
            <span
              className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center rounded-md bg-[#4B004B] px-2.5 py-1 text-xs font-bold tracking-wide text-white shadow-sm"
            >
              −{pdpDiscountPct}%
            </span>
          )}
          <ProductZoomGallery
            images={visibleImages.length ? visibleImages : allImages}
            title={product.title}
            activeIndex={activeImage}
            onSelectIndex={setActiveImage}
          />
        </div>

        <div className="space-y-4">

          {/* ── Brand + Title + SKU ── */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              {brandLogo ? (
                <Image src={brandLogo} alt="" width={28} height={28} className="rounded object-contain" unoptimized />
              ) : null}
              {product.brand && <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#82601C]">{product.brand}</p>}
              {!product.brand && tag && (
                <span className="text-xs font-semibold uppercase tracking-wide text-[#830283]">
                  {tag.replace(/-/g, ' ')}
                </span>
              )}
            </div>
            <h1 className="font-serif text-2xl font-bold leading-tight text-[#4B004B] sm:text-3xl">{product.title}</h1>
            {(matchedVariant?.sku || product.sku) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t('sku')}: <span className="font-medium">{matchedVariant?.sku || product.sku}</span>
              </p>
            )}
            {Array.isArray(product.trustBadges) && product.trustBadges.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2" data-ob-product-trust={String(product.trustBadges.length)}>
                {product.trustBadges.map((badge) => {
                  const label = locale === 'bn' ? badge.nameBn || badge.nameEn : badge.nameEn;
                  return (
                    <Link
                      key={badge.id || badge.slug}
                      href={`/${locale}/products?trustBadge=${encodeURIComponent(badge.slug)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A86A]/60 bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#4B004B] transition-colors hover:border-[#C9A86A] hover:bg-[#F2E4C6]/40"
                    >
                      <TrustBadgeIcon iconKey={badge.iconKey || badge.icon} iconUrl={badge.iconUrl} className="h-3.5 w-3.5" />
                      {label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* ── Active Flash Sale Countdown Banner (stays live until sale finishes) ── */}
          {product.flashDeal && product.flashEndsAt && new Date(product.flashEndsAt).getTime() > Date.now() && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2E4C6] px-4 py-3 text-white shadow-md"
              style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #E11D74 100%)' }}
              data-ob-pdp-flash="1"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FDE047]">
                <Zap className="h-4 w-4 fill-[#FDE047]" />
                {product.flashSaleName || (locale === 'bn' ? 'লাইভ ফ্ল্যাশ ডিল' : 'LIVE FLASH DEAL')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-bold text-white tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#FDE047]" />
                {(() => {
                  const diff = Math.max(0, new Date(product.flashEndsAt).getTime() - Date.now());
                  const d = Math.floor(diff / 86400_000);
                  const h = Math.floor((diff % 86400_000) / 3600_000);
                  const m = Math.floor((diff % 3600_000) / 60_000);
                  return d >= 1
                    ? locale === 'bn' ? `শেষ হবে ${d}দিন ${h}ঘণ্টা` : `Ends in ${d}d ${h}h`
                    : locale === 'bn' ? `শেষ হবে ${h}ঘণ্টা ${m}মি.` : `Ends in ${h}h ${m}m`;
                })()}
              </span>
            </div>
          )}

          {/* ── Rating (automated social-proof or real) + Orders on one row ── */}
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            {showProductReviews && ratingAvg > 0 && reviewCount > 0 && (
              <>
                <ProductStarRating value={ratingAvg} count={reviewCount} />
                <span className="h-4 w-px bg-border" />
              </>
            )}
            <span>
              {td('sold')}: <strong className="text-foreground">{orderCount.toLocaleString()}</strong>
            </span>
            {matchedVariant?.name && (
              <>
                <span className="h-4 w-px bg-border" />
                <span>{td('variant')}: <strong className="text-foreground">{matchedVariant.name}</strong></span>
              </>
            )}
          </div>

          {/* ── Wishlist | Compare | Share | Free Shipping — one row ── */}
          <div className="flex flex-wrap items-center gap-2">
            <ProductActionsBar productId={product.id} title={product.title} />
            {product.hasFreeShipping && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                <Truck className="h-4 w-4" />
                {td('freeShippingQuota')}
              </span>
            )}
          </div>

          {/* ── Popularity badge ── */}
          {(product.popularityLabel || product.popularityRank) && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 dark:bg-amber-500/5">
              {catIcon && <Image src={catIcon} alt="" width={32} height={32} className="rounded object-contain" unoptimized />}
              <div>
                {product.popularityRank != null && (
                  <p className="text-xs font-semibold uppercase text-amber-800 dark:text-amber-200">
                    #{product.popularityRank} {td('inCategory')}
                  </p>
                )}
                {product.popularityLabel && (
                  <p className="text-sm font-medium text-foreground">{product.popularityLabel}</p>
                )}
              </div>
            </div>
          )}

          {/* ── Variant selectors ── */}
          <ProductVariantSelectors
            options={options}
            variants={variants}
            images={allImages}
            selection={selection}
            resetLabel={td('resetVariants')}
            onSelect={(optionId, valueId) => {
              setSelection((prev) => {
                const next: OptionSelection = { ...prev, [optionId]: valueId };
                for (const opt of options) {
                  if (opt.id === optionId) continue;
                  const sel = next[opt.id];
                  if (sel && !isOptionValueAvailable(variants, options, next, opt.id, sel)) {
                    next[opt.id] = null;
                  }
                }
                return next;
              });
            }}
            onReset={() => setSelection(emptySelection(options))}
          />
          {needsVariantPick && (
            <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
              {td('selectOption')}
            </p>
          )}

          {/* ── Stock warnings (never show OOS while options still unselected) ── */}
          {!needsVariantPick && effectiveStock > 0 && effectiveStock < 10 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">{td('onlyLeft', { n: effectiveStock })}</p>
            </div>
          )}
          {showOutOfStock && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
                <p className="text-sm font-semibold text-destructive">{tc('outOfStock')}</p>
              </div>
              {!notifySent ? (
                <div className="flex gap-2">
                  <input
                    type="email" placeholder="Enter email for restock alert"
                    value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)}
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <button type="button"
                    disabled={!notifyEmail}
                    onClick={async () => {
                      try {
                        await stockNotifyApi.subscribe(product!.id, notifyEmail);
                        setNotifySent(true);
                        success("We'll notify you when it's back in stock!");
                      } catch { toastError('Could not save. Try again.'); }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                    <Bell className="h-4 w-4" /> Notify Me
                  </button>
                </div>
              ) : (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">✅ You&apos;ll be notified when back in stock</p>
              )}
            </div>
          )}

          <PricingBlock
            product={product}
            variantPriceOverride={variantPriceOverride}
            compareAtFromVariant={Boolean(matchedVariant)}
            variantCompareAt={matchedVariant ? (matchedVariant.compareAtPrice ?? null) : null}
            effectiveStock={effectiveStock}
            selectionRequired={needsVariantPick}
            variantId={variantIdForCart}
            onAddToCart={(qty, vid) => {
              if (needsVariantPick) {
                toastError(td('selectOption'));
                return;
              }
              if (qty > effectiveStock) {
                toastError(tc('outOfStock'));
                return;
              }
              addMutation.mutate(
                { qty, variantId: vid },
                {
                  onSuccess: (data) => {
                    try {
                      setCart(data);
                      setOpen(true);
                    } catch {
                      toastError(tc('error'));
                    }
                  },
                }
              );
            }}
            onBuyNow={async (qty, vid) => {
              if (needsVariantPick) {
                toastError(td('selectOption'));
                return;
              }
              if (qty > effectiveStock) {
                toastError(tc('outOfStock'));
                return;
              }
              const data = await addMutation.mutateAsync({ qty, variantId: vid });
              setCart(data);
              router.push(`/${locale}/checkout`);
            }}
          />
        </div>
      </div>

      {product.banners && product.banners.length > 0 && (
        <div className="mt-8">
          <ProductBannerCarousel banners={product.banners} />
        </div>
      )}

      {/* Category / Subcategory Banner moved cleanly below the product buy-box so product stays above the fold */}
      <div className="mt-8">
        <CategoryProductBannerSlider product={product} />
      </div>

      <ProductDetailTabs
        product={product}
        tab={showProductReviews || detailTab !== 'reviews' ? detailTab : 'description'}
        onTab={setDetailTab as any}
        reviews={reviews}
        showReviews={showProductReviews}
      />

      <ProductBlogPosts
        productId={product.id}
        locale={locale}
        initialPosts={(product as any)?.blogPosts || []}
      />

      <RecentlyViewedProducts excludeId={product.id} />

      <ProductRelatedSections productId={product.id} categoryId={product.categoryId} />

      {sizeGuideOpen && <SizeGuideModal onClose={() => setSizeGuideOpen(false)} />}
    </div>

    {/* ── Sticky bottom bar — mobile only, positioned cleanly ABOVE MobileBottomNav so nothing overlaps ── */}
    <div
      className="fixed inset-x-0 z-[52] border-t border-[#E8D8BC] bg-white px-3.5 py-2.5 shadow-[0_-10px_26px_-10px_rgba(75,0,75,0.18)] transform-gpu sm:hidden"
      style={{
        backgroundColor: '#FFFFFF',
        bottom: 'calc(66px + env(safe-area-inset-bottom, 0px))',
        WebkitTransform: 'translate3d(0, 0, 0)',
      }}
    >
      <div className="flex items-center gap-3">
        <div className="flex items-center overflow-hidden rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setStickyQty((q) => Math.max(1, q - 1))}
            className="flex h-10 w-10 items-center justify-center text-lg font-medium text-foreground transition-colors hover:bg-muted"
          >−</button>
          <span className="flex h-10 w-10 items-center justify-center border-x border-border text-sm font-semibold">{stickyQty}</span>
          <button
            type="button"
            onClick={() => setStickyQty((q) => Math.min(q + 1, Math.max(1, effectiveStock)))}
            className="flex h-10 w-10 items-center justify-center text-lg font-medium text-foreground transition-colors hover:bg-muted"
          >+</button>
        </div>
        <button
          type="button"
          disabled={showOutOfStock || Boolean(safeCart?.items?.some((i) => i.productId === product.id))}
          onClick={() => {
            if (needsVariantPick) {
              toastError(td('selectOption'));
              return;
            }
            addMutation.mutate(
              { qty: stickyQty, variantId: variantIdForCart },
              {
                onSuccess: (data) => {
                  try {
                    setCart(data);
                    setOpen(true);
                  } catch {
                    toastError(tc('error'));
                  }
                },
              }
            );
          }}
          className={
            safeCart?.items?.some((i) => i.productId === product.id)
              ? 'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#4B004B] bg-[#FAF5FF] text-sm font-extrabold text-[#4B004B]'
              : 'flex h-11 flex-1 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-soft transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50'
          }
          style={
            safeCart?.items?.some((i) => i.productId === product.id)
              ? undefined
              : { background: 'linear-gradient(95deg, #4B004B 0%, #830283 52%, #D9266E 100%)' }
          }
        >
          {safeCart?.items?.some((i) => i.productId === product.id) ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" strokeWidth={3} />
              <span>{locale === 'bn' ? 'কার্টে যোগ হয়েছে' : 'Added to cart'}</span>
            </>
          ) : showOutOfStock ? tc('outOfStock') : t('addToCart')}
        </button>
        <button
          type="button"
          disabled={showOutOfStock}
          onClick={async () => {
            if (needsVariantPick) {
              toastError(td('selectOption'));
              return;
            }
            const data = await addMutation.mutateAsync({ qty: stickyQty, variantId: variantIdForCart });
            setCart(data);
            router.push(`/${locale}/checkout`);
          }}
          className="flex h-11 items-center justify-center rounded-lg border-2 border-primary px-4 text-sm font-bold text-primary transition-all hover:bg-primary/10 active:scale-[0.98] disabled:opacity-50"
        >
          {t('buyNow')}
        </button>
      </div>
    </div>
    </>
  );
}
