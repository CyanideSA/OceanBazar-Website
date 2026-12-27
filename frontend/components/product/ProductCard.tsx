'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, memo, type MouseEvent } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { ShoppingCart, Star, Heart, Clock, Zap, Loader2, Check } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import type { Product } from '@/types';
import { cartApi, wishlistApi, resolvePublicApiBase } from '@/lib/api';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useWishlistStore } from '@/stores/wishlistStore';
import { useNormalizedCart } from '@/hooks/useNormalizedCart';
import { calculatePrice } from '@/lib/pricing';
import { getMediaUrl } from '@/lib/mediaUrl';
import { cn } from '@/lib/utils';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { useToast } from '@/hooks/useToast';
import { trackAbOutcome } from '@/lib/abTest';
import { isIosWebKit } from '@/lib/iosSafari';
import { isLegacyStorefrontDevice } from '@/lib/legacyDevice';

interface Props {
  product: Product;
  /**
   * Two Blooming Buy high-conversion card templates:
   * - 'vertical' (default): White product stage, clean deal pill + wishlist heart, title, price/compare, star rating, flash countdown, full-width Add to Cart button.
   * - 'horizontal': Landscape split card (product stage left, info + countdown + rating + full-width Add to Cart right).
   */
  variant?: 'vertical' | 'horizontal';
  /** Compact mode for dense grids (3-col mobile or 5–6-col desktop) so text & CTA stay crisp and unclipped. */
  compact?: boolean;
}

/**
 * Product cards show static raster photos ONLY (jpg, jpeg, png, webp) — never videos or animated gifs.
 */
function isStaticCardImage(url: string | null | undefined, mediaType?: string | null): boolean {
  if (!url) return false;
  if (mediaType === 'video') return false;
  const clean = String(url).split('?')[0].split('#')[0].toLowerCase().trim();
  if (!clean) return false;
  if (clean.includes('/video/upload/')) return false;
  if (/\.(mp4|webm|mov|m4v|avi|mkv|gif)$/.test(clean)) return false;
  return true;
}

function formatFlashCountdown(endsAt: string, isBn: boolean): string | null {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days >= 1) {
    return isBn ? `শেষ হবে ${days}দিন ${hours}ঘণ্টা` : `Ends in ${days}d ${hours}h`;
  }
  if (hours >= 1) {
    return isBn ? `শেষ হবে ${hours}ঘণ্টা ${mins}মি.` : `Ends in ${hours}h ${mins}m`;
  }
  return isBn ? `শেষ হবে ${mins}মি. ${secs}সে.` : `Ends in ${mins}m ${secs}s`;
}

function CardFlashCountdown({ endsAt, isBn, compact }: { endsAt?: string | null; isBn: boolean; compact?: boolean }) {
  const [label, setLabel] = useState<string | null>(() => (endsAt ? formatFlashCountdown(endsAt, isBn) : null));

  useEffect(() => {
    if (!endsAt) {
      setLabel(null);
      return;
    }
    const update = () => setLabel(formatFlashCountdown(endsAt, isBn));
    update();
    const diff = new Date(endsAt).getTime() - Date.now();
    const intervalMs = diff < 3600_000 ? 1000 : 30_000;
    const id = window.setInterval(update, intervalMs);
    return () => window.clearInterval(id);
  }, [endsAt, isBn]);

  if (!label) return null;

  return (
    <div className={cn('inline-flex items-center gap-1 font-bold text-[#E11D74]', compact ? 'text-[10px]' : 'text-[11px] sm:text-xs')}>
      <Clock className={cn('shrink-0', compact ? 'h-3 w-3' : 'h-3.5 w-3.5')} />
      <span className="tabular-nums truncate">{label}</span>
    </div>
  );
}

function ProductCard({ product, variant = 'vertical', compact = false }: Props) {
  const router = useRouter();
  const locale = useLocale();
  const isBn = locale === 'bn';
  const tc = useTranslations('common');
  const tp = useTranslations('product');
  const setCart = useCartStore((s) => s.setCart);
  const setOpen = useCartStore((s) => s.setOpen);
  const addLocalItem = useCartStore((s) => s.addLocalItem);
  const safeCart = useNormalizedCart();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const toggleWish = useWishlistStore((s) => s.toggle);
  const wishHas = useWishlistStore((s) => s.has(product.id));
  const { success, error: toastError } = useToast();
  const { settings } = useStorefrontSettings();
  const showProductReviews = Boolean(settings?.showProductReviews) || settings?.useDisplayOrderBoost !== false;
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const userType = user?.userType ?? 'retail';

  // Live cart reflection — reverses colors & disables button once product is in cart
  const isInCart = useMemo(
    () => Boolean(safeCart?.items?.some((item) => item.productId === product.id)),
    [safeCart?.items, product.id],
  );

  // Build list of static raster images (jpg/jpeg/png/webp only — zero videos/gifs)
  const cardImages = useMemo(() => {
    const urls: string[] = [];
    const seen = new Set<string>();
    const pushIfValid = (u?: string | null, mediaType?: string | null) => {
      if (!isStaticCardImage(u, mediaType)) return;
      const resolved = getMediaUrl(u!);
      if (!resolved || seen.has(resolved) || failedSrcs[resolved]) return;
      seen.add(resolved);
      urls.push(resolved);
    };
    pushIfValid(product.primaryImage, 'image');
    if (Array.isArray(product.images)) {
      const sorted = [...product.images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      for (const img of sorted) {
        pushIfValid(img?.url, img?.mediaType);
      }
    }
    return urls;
  }, [product.primaryImage, product.images, failedSrcs]);

  // 7-second repeating crossfade between product images
  useEffect(() => {
    setActiveImgIdx(0);
  }, [product.id]);

  useEffect(() => {
    if (cardImages.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveImgIdx((prev) => (prev + 1) % cardImages.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [cardImages.length]);

  const priceResult = calculatePrice(userType, product.pricing, 1, product.moq);
  const retailPrice = product.pricing?.retail?.price ?? product.retailPrice ?? priceResult.unitPrice;
  const compareAt = product.pricing?.retail?.compareAt ?? product.comparePrice ?? null;
  const hasDiscount = compareAt != null && Number(compareAt) > Number(retailPrice);
  const discountPct = hasDiscount
    ? Math.round((1 - Number(retailPrice) / Number(compareAt)) * 100)
    : 0;

  const isFlashLive = Boolean(
    product.flashDeal &&
      (!product.flashEndsAt || new Date(product.flashEndsAt).getTime() > Date.now()),
  );

  const ratingVal = product.ratingAvg != null ? Number(product.ratingAvg) : 0;
  const reviewCount = Number(product.reviewCount ?? 0);
  const showRating = showProductReviews && ratingVal > 0 && reviewCount > 0;

  const productHref = `/${locale}/product/${product.id}`;

  const trackClick = () => {
    try {
      fetch(`${resolvePublicApiBase()}/api/products/${encodeURIComponent(product.id)}/track`, {
        method: 'POST',
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  };

  const goToProduct = (e: MouseEvent) => {
    trackClick();
    const hardNav = isIosWebKit() || isLegacyStorefrontDevice();
    if (!hardNav) return;
    e.preventDefault();
    window.location.assign(productHref);
  };

  const handleWishlistClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWish(product.id);
    if (isAuthenticated) {
      wishlistApi.toggle(product.id).catch(() => {});
    }
  };

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated) {
        return addLocalItem({
          productId: product.id,
          title: product.title,
          image: cardImages[0] ?? product.primaryImage ?? null,
          unitPrice: priceResult.unitPrice,
          quantity: 1,
          stock: typeof product.stock === 'number' ? product.stock : null,
          moq: product.moq,
          retailMaxQty: (product as { retailMaxQty?: number }).retailMaxQty ?? null,
        });
      }
      return cartApi.add(product.id, 1);
    },
    onSuccess: (data) => {
      try {
        setCart(data);
        // Always open the Cart Drawer so customer can immediately view/edit quantity
        setOpen(true);
        success(tp('addedToCart'));
      } catch {
        toastError(tc('error'));
        return;
      }
      void trackAbOutcome('add_to_cart', {
        value: priceResult.unitPrice,
        metadata: { productId: product.id, source: isFlashLive ? 'flash_sale' : 'product_card', guest: !isAuthenticated },
      });
    },
    onError: (err: any) => {
      const status = err?.response?.status;
      if (status === 401) toastError('Please log in to add items to cart');
      else if (status === 404) toastError('This product is currently unavailable');
      else toastError(tc('error'));
    },
  });

  const handleAddToCart = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInCart || addMutation.isPending || product.stock === 0) return;
    addMutation.mutate();
  };

  const dealPill =
    isFlashLive && discountPct > 0 ? (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-[#E11D74] to-[#D9266E] font-extrabold text-white shadow-sm',
          compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]',
        )}
      >
        <Zap className={cn('fill-[#FDE047] text-[#FDE047]', compact ? 'h-2.5 w-2.5' : 'h-3 w-3')} />
        {isBn ? `-${discountPct}%` : `Deal -${discountPct}%`}
      </span>
    ) : isFlashLive ? (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-[#E11D74] to-[#D9266E] font-extrabold text-white shadow-sm',
          compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]',
        )}
      >
        <Zap className={cn('fill-[#FDE047] text-[#FDE047]', compact ? 'h-2.5 w-2.5' : 'h-3 w-3')} />
        {isBn ? 'ফ্ল্যাশ' : 'Flash'}
      </span>
    ) : hasDiscount && discountPct > 0 ? (
      <span
        className={cn(
          'inline-flex items-center rounded-full bg-[#E11D74] font-extrabold text-white shadow-sm',
          compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]',
        )}
      >
        -{discountPct}%
      </span>
    ) : null;

  const wishlistButton = (
    <button
      type="button"
      onClick={handleWishlistClick}
      aria-label={isBn ? 'উইশলিস্ট' : 'Add to wishlist'}
      className={cn(
        'flex items-center justify-center rounded-full border shadow-sm transition-all active:scale-90',
        compact ? 'h-6 w-6' : 'h-8 w-8',
        wishHas
          ? 'border-[#E11D74]/40 bg-[#FDF2F8] text-[#E11D74]'
          : 'border-[#EFE1C6] bg-white/95 text-[#6E5A7A] hover:border-[#E11D74]/40 hover:text-[#E11D74]',
      )}
    >
      <Heart className={cn(compact ? 'h-3 w-3' : 'h-4 w-4', wishHas && 'fill-current')} />
    </button>
  );

  const addedLabel = isBn ? 'কার্টে যোগ হয়েছে' : 'Added to cart';

  const addToCartBtn = (
    <button
      type="button"
      data-no-nav-loading="true"
      onClick={handleAddToCart}
      disabled={product.stock === 0 || addMutation.isPending || isInCart}
      aria-pressed={isInCart}
      data-ob-in-cart={isInCart ? '1' : '0'}
      className={cn(
        'flex w-full items-center justify-center gap-1.5 rounded-xl font-extrabold transition-all duration-200',
        compact ? 'min-h-[34px] px-2 py-1.5 text-[11px]' : 'min-h-[42px] px-3 py-2 text-xs sm:text-sm',
        isInCart
          ? 'cursor-not-allowed border-2 border-[#4B004B] bg-[#FAF5FF] text-[#4B004B] shadow-inner'
          : 'bg-[#2B0F3A] text-white shadow-sm hover:bg-gradient-to-r hover:from-[#4B004B] hover:via-[#830283] hover:to-[#D9266E] hover:shadow-[0_8px_20px_-6px_rgba(131,2,131,0.50)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
      )}
    >
      {addMutation.isPending ? (
        <Loader2 className={cn('animate-spin', compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
      ) : isInCart ? (
        <>
          <Check className={cn('shrink-0 text-emerald-600', compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} strokeWidth={3} />
          <span className="truncate">{addedLabel}</span>
        </>
      ) : (
        <>
          <span className="truncate">{product.stock === 0 ? tc('outOfStock') : tp('addToCart')}</span>
          {product.stock !== 0 && <ShoppingCart className={cn('shrink-0', compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} />}
        </>
      )}
    </button>
  );

  const renderCrossfadeImages = () => {
    if (cardImages.length === 0) {
      return (
        <div className="flex h-full w-full items-center justify-center text-[#C9A86A]/40">
          <ShoppingCart className="h-9 w-9" />
        </div>
      );
    }
    return cardImages.map((srcUrl, idx) => {
      const isActive = idx === activeImgIdx % cardImages.length;
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={srcUrl}
          src={srcUrl}
          alt={idx === 0 ? product.title : ''}
          className={cn(
            'absolute inset-0 h-full w-full object-contain p-2 transition-opacity duration-700 ease-in-out sm:p-2.5',
            isActive ? 'z-[2] opacity-100 group-hover:scale-105 transition-all' : 'z-[1] opacity-0 pointer-events-none',
          )}
          loading={idx === 0 ? 'lazy' : 'lazy'}
          decoding="async"
          onError={() => setFailedSrcs((prev) => ({ ...prev, [srcUrl]: true }))}
        />
      );
    });
  };

  /* ═══════════════════════════════════════════════════════════════
     TEMPLATE 2 — HORIZONTAL / LANDSCAPE CARD
     ═══════════════════════════════════════════════════════════════ */
  if (variant === 'horizontal') {
    return (
      <div
        className={cn(
          'group relative flex flex-row items-stretch gap-3 overflow-hidden rounded-[22px] border bg-[#FAF8F4]/70 p-2.5 shadow-[0_8px_24px_-14px_rgba(75,0,75,0.16)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_18px_36px_-14px_rgba(75,0,75,0.24)] sm:gap-4 sm:p-3.5',
          isInCart ? 'border-[#830283]/60 ring-2 ring-[#830283]/20 bg-white' : 'border-[#EFE1C6] hover:border-[#C9A86A]',
        )}
        data-ob-card-variant="horizontal"
      >
        <Link
          href={productHref}
          prefetch={false}
          data-no-nav-loading="true"
          onMouseEnter={() => { if (!isIosWebKit()) router.prefetch(productHref); }}
          onClick={goToProduct}
          className="relative flex aspect-square w-[124px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] bg-white ring-1 ring-[#F2E4C6]/60 sm:w-[154px]"
        >
          {renderCrossfadeImages()}

          {dealPill && <div className="absolute left-2 top-2 z-10">{dealPill}</div>}
          <div className="absolute right-2 top-2 z-10">{wishlistButton}</div>

          {product.stock === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80">
              <span className="rounded-full bg-[#2B0F3A] px-2.5 py-1 text-[11px] font-bold text-white">
                {tc('outOfStock')}
              </span>
            </div>
          )}
        </Link>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div>
            <Link
              href={productHref}
              prefetch={false}
              data-no-nav-loading="true"
              onMouseEnter={() => { if (!isIosWebKit()) router.prefetch(productHref); }}
              onClick={goToProduct}
            >
              <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[#1E1326] transition-colors group-hover:text-[#830283] sm:text-base">
                {product.title}
              </h3>
            </Link>

            <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
              <span className="text-base font-black tabular-nums text-[#E11D74] sm:text-lg">
                {tc('taka')}{priceResult.unitPrice.toLocaleString()}
              </span>
              {hasDiscount && (
                <span className="text-xs font-semibold tabular-nums text-[#8B7799] line-through sm:text-sm">
                  {tc('taka')}{Number(compareAt).toLocaleString()}
                </span>
              )}
            </div>

            {isFlashLive && product.flashEndsAt && (
              <div className="mt-1">
                <CardFlashCountdown endsAt={product.flashEndsAt} isBn={isBn} />
              </div>
            )}

            {showRating && (
              <div className="mt-1.5 flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                <span className="text-xs font-extrabold text-[#1E1326] sm:text-sm">{ratingVal.toFixed(1)}</span>
                <span className="text-xs font-medium text-[#7C688A]">({reviewCount})</span>
              </div>
            )}
          </div>

          <div className="mt-2.5">{addToCartBtn}</div>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     TEMPLATE 1 — VERTICAL CARD (supports standard & compact dense grids)
     ═══════════════════════════════════════════════════════════════ */
  return (
    <div
      className={cn(
        'group relative flex h-full flex-col overflow-hidden border bg-[#FAF8F4]/70 shadow-[0_8px_24px_-14px_rgba(75,0,75,0.16)] transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-[0_18px_38px_-14px_rgba(75,0,75,0.24)]',
        compact ? 'rounded-[16px] p-1.5 sm:rounded-[20px] sm:p-2' : 'rounded-[22px] p-2 sm:p-2.5',
        isInCart ? 'border-[#830283]/60 ring-2 ring-[#830283]/20 bg-white' : 'border-[#EFE1C6] hover:border-[#C9A86A]',
      )}
      data-ob-card-variant="vertical"
    >
      {/* Pure White Rounded Product Stage — 7s Fade-In/Out Raster Photos Only */}
      <Link
        href={productHref}
        prefetch={false}
        className={cn(
          'relative flex aspect-square items-center justify-center overflow-hidden bg-white ring-1 ring-[#F2E4C6]/60',
          compact ? 'rounded-[12px] sm:rounded-[16px]' : 'rounded-[18px]',
        )}
        data-no-nav-loading="true"
        onMouseEnter={() => {
          if (!isIosWebKit()) router.prefetch(productHref);
        }}
        onClick={goToProduct}
      >
        {renderCrossfadeImages()}

        {dealPill && (
          <div className={cn('absolute z-10', compact ? 'left-1.5 top-1.5' : 'left-2 top-2')}>
            {dealPill}
          </div>
        )}

        <div className={cn('absolute z-10', compact ? 'right-1.5 top-1.5' : 'right-2 top-2')}>
          {wishlistButton}
        </div>

        {product.stock === 0 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80">
            <span className="rounded-full bg-[#2B0F3A] px-2.5 py-1 text-[10px] font-bold text-white sm:text-xs">
              {tc('outOfStock')}
            </span>
          </div>
        )}
      </Link>

      {/* Content */}
      <div className={cn('flex flex-1 flex-col', compact ? 'px-0.5 pt-1.5 pb-0.5 sm:px-1 sm:pt-2' : 'px-1 pt-2.5 pb-1 sm:px-1.5 sm:pt-3')}>
        <Link
          href={productHref}
          prefetch={false}
          data-no-nav-loading="true"
          onMouseEnter={() => {
            if (!isIosWebKit()) router.prefetch(productHref);
          }}
          onClick={goToProduct}
        >
          <h3
            className={cn(
              'line-clamp-2 font-bold leading-snug text-[#1E1326] transition-colors group-hover:text-[#830283]',
              compact ? 'min-h-[2rem] text-[11px] sm:min-h-[2.3rem] sm:text-xs' : 'min-h-[2.4rem] text-[13px] sm:min-h-[2.6rem] sm:text-sm',
            )}
          >
            {product.title}
          </h3>
        </Link>

        <div className={cn('flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5', compact ? 'mt-1' : 'mt-2')}>
          <div className="flex flex-wrap items-baseline gap-1">
            <span className={cn('font-black tabular-nums text-[#E11D74]', compact ? 'text-xs sm:text-sm' : 'text-[15px] sm:text-base')}>
              {tc('taka')}{priceResult.unitPrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className={cn('font-semibold tabular-nums text-[#8B7799] line-through', compact ? 'text-[10px]' : 'text-[11px] sm:text-xs')}>
                {tc('taka')}{Number(compareAt).toLocaleString()}
              </span>
            )}
          </div>

          {showRating && (
            <div className="inline-flex items-center gap-0.5">
              <Star className={cn('fill-[#F59E0B] text-[#F59E0B]', compact ? 'h-3 w-3' : 'h-3.5 w-3.5')} />
              <span className={cn('font-extrabold text-[#1E1326]', compact ? 'text-[10px] sm:text-xs' : 'text-xs')}>
                {ratingVal.toFixed(1)}
              </span>
              <span className={cn('font-medium text-[#7C688A]', compact ? 'text-[9px] sm:text-[10px]' : 'text-[11px]')}>
                ({reviewCount})
              </span>
            </div>
          )}
        </div>

        {isFlashLive && product.flashEndsAt && (
          <div className="mt-1">
            <CardFlashCountdown endsAt={product.flashEndsAt} isBn={isBn} compact={compact} />
          </div>
        )}

        <div className={cn('mt-auto', compact ? 'pt-2' : 'pt-3')}>{addToCartBtn}</div>
      </div>
    </div>
  );
}

export default memo(ProductCard);
