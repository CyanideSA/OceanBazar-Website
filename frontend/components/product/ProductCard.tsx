'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, memo, type MouseEvent } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { ShoppingCart, Star, Heart, Clock, Zap, Loader2 } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import type { Product } from '@/types';
import { cartApi, wishlistApi, resolvePublicApiBase } from '@/lib/api';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useWishlistStore } from '@/stores/wishlistStore';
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

function CardFlashCountdown({ endsAt, isBn }: { endsAt?: string | null; isBn: boolean }) {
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
    <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E11D74] sm:text-xs">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span className="tabular-nums">{label}</span>
    </div>
  );
}

function ProductCard({ product, variant = 'vertical' }: Props) {
  const router = useRouter();
  const locale = useLocale();
  const isBn = locale === 'bn';
  const tc = useTranslations('common');
  const tp = useTranslations('product');
  const setCart = useCartStore((s) => s.setCart);
  const setOpen = useCartStore((s) => s.setOpen);
  const addLocalItem = useCartStore((s) => s.addLocalItem);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const toggleWish = useWishlistStore((s) => s.toggle);
  const wishHas = useWishlistStore((s) => s.has(product.id));
  const { success, error: toastError } = useToast();
  const { settings } = useStorefrontSettings();
  const showProductReviews = Boolean(settings?.showProductReviews) || settings?.useDisplayOrderBoost !== false;
  const [imgError, setImgError] = useState(false);
  const userType = user?.userType ?? 'retail';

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
          image: product.primaryImage ?? null,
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
        // Always slide open the Cart Drawer immediately on Add to Cart (all devices)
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
    addMutation.mutate();
  };

  const dealPill =
    isFlashLive && discountPct > 0 ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E11D74] to-[#D9266E] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
        <Zap className="h-3 w-3 fill-[#FDE047] text-[#FDE047]" />
        {isBn ? `ডিল -${discountPct}%` : `Deal -${discountPct}%`}
      </span>
    ) : isFlashLive ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E11D74] to-[#D9266E] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
        <Zap className="h-3 w-3 fill-[#FDE047] text-[#FDE047]" />
        {isBn ? 'ফ্ল্যাশ ডিল' : 'Flash Deal'}
      </span>
    ) : hasDiscount && discountPct > 0 ? (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E11D74] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
        -{discountPct}%
      </span>
    ) : null;

  const wishlistButton = (
    <button
      type="button"
      onClick={handleWishlistClick}
      aria-label={isBn ? 'উইশলিস্ট' : 'Add to wishlist'}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition-all active:scale-90',
        wishHas
          ? 'border-[#E11D74]/40 bg-[#FDF2F8] text-[#E11D74]'
          : 'border-[#EFE1C6] bg-white/95 text-[#6E5A7A] hover:border-[#E11D74]/40 hover:text-[#E11D74]',
      )}
    >
      <Heart className={cn('h-4 w-4', wishHas && 'fill-current')} />
    </button>
  );

  const addToCartBtn = (
    <button
      type="button"
      data-no-nav-loading="true"
      onClick={handleAddToCart}
      disabled={product.stock === 0 || addMutation.isPending}
      className={cn(
        'flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold text-white shadow-sm transition-all duration-200 sm:text-sm',
        'bg-[#2B0F3A] hover:bg-gradient-to-r hover:from-[#4B004B] hover:via-[#830283] hover:to-[#D9266E] hover:shadow-[0_8px_20px_-6px_rgba(131,2,131,0.50)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
      )}
    >
      {addMutation.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <>
          <span>{product.stock === 0 ? tc('outOfStock') : tp('addToCart')}</span>
          {product.stock !== 0 && <ShoppingCart className="h-4 w-4 shrink-0" />}
        </>
      )}
    </button>
  );

  /* ═══════════════════════════════════════════════════════════════
     TEMPLATE 2 — HORIZONTAL / LANDSCAPE CARD (KireiBD Ref #3)
     ═══════════════════════════════════════════════════════════════ */
  if (variant === 'horizontal') {
    return (
      <div
        className="group relative flex flex-row items-stretch gap-3 overflow-hidden rounded-[22px] border border-[#EFE1C6] bg-[#FAF8F4]/70 p-2.5 shadow-[0_8px_24px_-14px_rgba(75,0,75,0.16)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#C9A86A] hover:bg-white hover:shadow-[0_18px_36px_-14px_rgba(75,0,75,0.24)] sm:gap-4 sm:p-3.5"
        data-ob-card-variant="horizontal"
      >
        {/* Left White Product Stage */}
        <Link
          href={productHref}
          prefetch={false}
          data-no-nav-loading="true"
          onMouseEnter={() => { if (!isIosWebKit()) router.prefetch(productHref); }}
          onClick={goToProduct}
          className="relative flex aspect-square w-[124px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] bg-white p-2.5 ring-1 ring-[#F2E4C6]/60 sm:w-[154px] sm:p-3"
        >
          {product.primaryImage && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={getMediaUrl(product.primaryImage)}
              alt={product.title}
              className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
            />
          ) : (
            <ShoppingCart className="h-9 w-9 text-[#C9A86A]/40" />
          )}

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

        {/* Right Details Column */}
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
     TEMPLATE 1 — VERTICAL CARD (KireiBD Ref #2 · Blooming Buy Edition)
     ═══════════════════════════════════════════════════════════════ */
  return (
    <div
      className="group relative flex h-full flex-col overflow-hidden rounded-[22px] border border-[#EFE1C6] bg-[#FAF8F4]/70 p-2 shadow-[0_8px_24px_-14px_rgba(75,0,75,0.16)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C9A86A] hover:bg-white hover:shadow-[0_18px_38px_-14px_rgba(75,0,75,0.24)] sm:p-2.5"
      data-ob-card-variant="vertical"
    >
      {/* Pure White Rounded Product Stage — Zero Cluttering Badges */}
      <Link
        href={productHref}
        prefetch={false}
        className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[18px] bg-white p-2.5 ring-1 ring-[#F2E4C6]/60 sm:p-3.5"
        data-no-nav-loading="true"
        onMouseEnter={() => {
          if (!isIosWebKit()) router.prefetch(productHref);
        }}
        onClick={goToProduct}
      >
        {product.primaryImage && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getMediaUrl(product.primaryImage)}
            alt={product.title}
            className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#C9A86A]/40">
            <ShoppingCart className="h-10 w-10" />
          </div>
        )}

        {/* Single Clean Top-Left Deal / Discount Pill */}
        {dealPill && <div className="absolute left-2 top-2 z-10">{dealPill}</div>}

        {/* Clean Top-Right Wishlist Button */}
        <div className="absolute right-2 top-2 z-10">{wishlistButton}</div>

        {/* Out of stock overlay */}
        {product.stock === 0 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80">
            <span className="rounded-full bg-[#2B0F3A] px-3 py-1 text-xs font-bold text-white">
              {tc('outOfStock')}
            </span>
          </div>
        )}
      </Link>

      {/* Content */}
      <div className="flex flex-1 flex-col px-1 pt-2.5 pb-1 sm:px-1.5 sm:pt-3">
        {/* Product Name */}
        <Link
          href={productHref}
          prefetch={false}
          data-no-nav-loading="true"
          onMouseEnter={() => {
            if (!isIosWebKit()) router.prefetch(productHref);
          }}
          onClick={goToProduct}
        >
          <h3 className="line-clamp-2 min-h-[2.4rem] text-[13px] font-bold leading-snug text-[#1E1326] transition-colors group-hover:text-[#830283] sm:min-h-[2.6rem] sm:text-sm">
            {product.title}
          </h3>
        </Link>

        {/* Price + Previous Price & Star Rating Row */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-[15px] font-black tabular-nums text-[#E11D74] sm:text-base">
              {tc('taka')}{priceResult.unitPrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className="text-[11px] font-semibold tabular-nums text-[#8B7799] line-through sm:text-xs">
                {tc('taka')}{Number(compareAt).toLocaleString()}
              </span>
            )}
          </div>

          {showRating && (
            <div className="inline-flex items-center gap-0.5">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              <span className="text-xs font-extrabold text-[#1E1326]">{ratingVal.toFixed(1)}</span>
              <span className="text-[11px] font-medium text-[#7C688A]">({reviewCount})</span>
            </div>
          )}
        </div>

        {/* Live Flash Sale Countdown (shown site-wide whenever this product is in a running flash sale) */}
        {isFlashLive && product.flashEndsAt && (
          <div className="mt-1">
            <CardFlashCountdown endsAt={product.flashEndsAt} isBn={isBn} />
          </div>
        )}

        {/* Full-Width Add to Cart Button — pushed cleanly to bottom */}
        <div className="mt-auto pt-3">{addToCartBtn}</div>
      </div>
    </div>
  );
}

export default memo(ProductCard);
