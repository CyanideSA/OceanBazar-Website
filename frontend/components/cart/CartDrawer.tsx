'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import { X, ShoppingBag, Minus, Plus, Trash2, ArrowRight, Truck, Sparkles } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { cartApi } from '@/lib/api';
import { formatCartMoney } from '@/lib/cart';
import { formatApiErrorMessage } from '@/lib/formatApiError';
import { RETAIL_MAX_UNITS } from '@/lib/pricing';
import type { CartItem } from '@/types';
import { useNormalizedCart } from '@/hooks/useNormalizedCart';
import { getMediaUrl } from '@/lib/mediaUrl';
import { previewOrderTotals } from '@/lib/checkoutTotals';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/useToast';
import { isIosWebKit } from '@/lib/iosSafari';

const FREE_SHIPPING_THRESHOLD = 1500;

export default function CartDrawer() {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { isOpen, setOpen, setCart, appliedCoupon, appliedObPoints, updateLocalQty, removeLocalItem } = useCartStore();
  const [mounted, setMounted] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const { error: toastError } = useToast();

  const safeCart = useNormalizedCart();
  const { user, isAuthenticated } = useAuthStore();
  const isWholesaleUser = user?.userType === 'wholesale';

  // Keep mounted through close so the panel can slide back smoothly toward the right edge.
  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      setPanelOpen(false);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setPanelOpen(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setPanelOpen(false);
    const id = window.setTimeout(() => setMounted(false), 340);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  useEffect(() => {
    if (!mounted || !panelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mounted, panelOpen, setOpen]);

  useEffect(() => {
    if (!mounted || !panelOpen) return;
    if (isIosWebKit()) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mounted, panelOpen]);

  const maxQtyFor = (item: CartItem): number => {
    const stock = item.stock != null && item.stock > 0 ? item.stock : null;
    if (isWholesaleUser) return stock ?? Number.MAX_SAFE_INTEGER;
    const retailCap = item.retailMaxQty != null && item.retailMaxQty > 0 ? item.retailMaxQty : RETAIL_MAX_UNITS;
    return Math.max(1, stock != null ? Math.min(retailCap, stock) : retailCap);
  };

  const updateMutation = useMutation({
    mutationFn: async ({ productId, quantity, variantId }: { productId: string; quantity: number; variantId?: string | null }) => {
      if (!isAuthenticated) return updateLocalQty(productId, quantity, variantId);
      return cartApi.update(productId, quantity, variantId);
    },
    onSuccess: (data) => {
      setCart(data);
    },
    onError: (e: unknown) => {
      const ax = e as { response?: { data?: { error?: unknown; message?: unknown; detail?: unknown } } };
      const errVal = ax.response?.data?.error ?? ax.response?.data?.message ?? ax.response?.data?.detail ?? tc('error');
      toastError(formatApiErrorMessage(errVal, tc('error')));
    },
  });

  const removeMutation = useMutation({
    mutationFn: async ({ productId, variantId }: { productId: string; variantId?: string | null }) => {
      if (!isAuthenticated) return removeLocalItem(productId, variantId);
      return cartApi.remove(productId, variantId);
    },
    onSuccess: setCart,
    onError: (e: unknown) => {
      const ax = e as { response?: { data?: { error?: unknown; message?: unknown; detail?: unknown } } };
      toastError(formatApiErrorMessage(ax.response?.data?.error ?? ax.response?.data?.message ?? ax.response?.data?.detail ?? tc('error'), tc('error')));
    },
  });

  const changeQuantity = (item: CartItem, nextQty: number) => {
    if (nextQty <= 0) {
      removeMutation.mutate({ productId: item.productId, variantId: item.variantId });
      return;
    }
    const clamped = Math.min(nextQty, maxQtyFor(item));
    if (clamped === item.quantity) return;
    updateMutation.mutate({ productId: item.productId, quantity: clamped, variantId: item.variantId });
  };

  const preview = useMemo(() => {
    if (!safeCart) return null;
    const ob = appliedObPoints?.bdtDiscount ?? 0;
    return previewOrderTotals(safeCart.subtotal, appliedCoupon, ob, {
      retailQuantityOrder: safeCart.retailQuantityOrder,
    });
  }, [safeCart, appliedCoupon, appliedObPoints]);

  const drawerDiscount = preview?.discount ?? 0;
  const subtotal = safeCart?.subtotal ?? 0;
  const drawerTotal = Math.max(0, subtotal - drawerDiscount);
  const remainingForFreeShip = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const freeShipPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

  if (!mounted) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'ob-cart-backdrop fixed inset-0 z-[60] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          panelOpen ? 'is-open bg-[#1E001E]/50 backdrop-blur-[2px] pointer-events-auto' : 'bg-black/0 pointer-events-none',
        )}
        onClick={() => setOpen(false)}
        aria-hidden
        data-ob-cart-backdrop="1"
        data-ob-cart-open={panelOpen ? '1' : '0'}
      />

      {/* Blooming Buy Luxury Light Cart Panel (No coupon box inside cart — handled at Checkout) */}
      <div
        className={cn(
          'ob-cart-panel fixed inset-y-0 right-0 z-[70] flex w-[88%] max-w-[420px] flex-col border-l-2 border-[#E9D7B7] bg-[#FAF8F4] text-[#381538] shadow-[-20px_0_60px_-10px_rgba(75,0,75,0.32)] transform-gpu will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          panelOpen ? 'is-open translate-x-0' : 'translate-x-full',
        )}
        role="dialog"
        aria-modal
        aria-labelledby="cart-drawer-title"
        data-ob-cart-drawer="1"
        data-ob-cart-open={panelOpen ? '1' : '0'}
      >
        {/* Clean Luxury Deep Plum Header */}
        <div className="flex items-center justify-between border-b border-[#C9A86A]/35 bg-[#4B004B] px-4 py-3.5 text-white sm:px-5 sm:py-4">
          <h2 id="cart-drawer-title" className="flex items-center gap-2.5 text-base font-extrabold tracking-tight sm:text-lg">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F2E4C6]/40 bg-white/15">
              <ShoppingBag className="h-4.5 w-4.5 text-[#FDE047]" />
            </div>
            <span>{t('title')}</span>
            {safeCart && safeCart.itemCount > 0 && (
              <span className="rounded-full bg-[#FDE047] px-2.5 py-0.5 text-xs font-black text-[#4B004B] shadow-sm">
                {safeCart.itemCount}
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white transition-colors hover:bg-white/25 sm:h-10 sm:w-10"
            aria-label="Close cart"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Free Shipping Progress Strip (৳1,500) */}
        {safeCart && safeCart.items.length > 0 && (
          <div className="border-b border-[#EAD9BC] bg-gradient-to-r from-[#FFF6FA] via-[#FFFDF7] to-[#FFF6EC] px-4 py-2.5 sm:px-5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-[#4B004B]">
                <Truck className="h-3.5 w-3.5 shrink-0 text-[#D9266E]" />
                {remainingForFreeShip <= 0 ? (
                  <span className="text-emerald-700">
                    {isBn ? 'অভিনন্দন! ফ্রি ডেলিভারি আনলক হয়েছে' : 'Congrats! Free delivery unlocked'}
                  </span>
                ) : (
                  <span>
                    {isBn
                      ? `ফ্রি ডেলিভারির জন্য আরও ৳${formatCartMoney(remainingForFreeShip)} যোগ করুন`
                      : `Add ৳${formatCartMoney(remainingForFreeShip)} more for FREE shipping`}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-extrabold text-[#9A742A]">{freeShipPct}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFE3CE]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${freeShipPct}%`,
                  background: remainingForFreeShip <= 0
                    ? 'linear-gradient(90deg, #059669 0%, #10B981 100%)'
                    : 'linear-gradient(90deg, #4B004B 0%, #830283 50%, #D9266E 100%)',
                }}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          {!safeCart || safeCart.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="mb-4 flex h-18 w-18 items-center justify-center rounded-2xl border border-[#EAD9BC] bg-white shadow-sm">
                <ShoppingBag className="h-8 w-8 text-[#830283]/50" />
              </div>
              <p className="font-bold text-[#4B004B]">{t('empty')}</p>
              <p className="mt-1 text-xs text-[#6B546B]">
                {isBn ? 'আপনার পছন্দের পণ্য কার্টে যোগ করুন' : 'Explore Blooming Buy and add items you love'}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="mt-4 rounded-full px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition-all hover:brightness-110"
                style={{
                  background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
                }}
              >
                {t('continueShopping')}
              </button>
            </div>
          ) : (
            <ul className="space-y-3 sm:space-y-3.5">
              {safeCart.items.map((item) => (
                <li
                  key={`${item.productId}:${item.variantId ?? 'base'}`}
                  className="flex gap-3 rounded-2xl border border-[#EAD9BC] bg-white p-3 shadow-[0_6px_20px_-10px_rgba(75,0,75,0.14)] transition-all hover:border-[#C9A86A] sm:gap-3.5 sm:p-3.5"
                >
                  {/* Image */}
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#F2E6D0] bg-[#FAF8F4] sm:h-22 sm:w-22">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={getMediaUrl(item.image)} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#9A742A]/40">
                        <ShoppingBag className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-bold leading-snug text-[#2B0C2B]">{item.title}</p>
                    {item.variantLabel ? (
                      <p className="mt-0.5 text-xs font-medium text-[#7A5E7A]">{item.variantLabel}</p>
                    ) : null}
                    <div className="mt-1 flex items-center gap-2">
                      <p className="text-sm font-black text-[#4B004B]">
                        {tc('taka')}{formatCartMoney(item.unitPrice)}
                      </p>
                      {(item.discountPct ?? 0) > 0 && (
                        <span className="inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200">
                          -{item.discountPct}% {t('off')}
                        </span>
                      )}
                    </div>

                    {/* Quantity controls */}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => changeQuantity(item, item.quantity - 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFC79E] bg-[#FAF5FF] text-[#4B004B] transition-colors hover:bg-[#4B004B] hover:text-white active:scale-95"
                        aria-label={t('decreaseQty')}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[2rem] text-center text-sm font-black text-[#4B004B]">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={item.quantity >= maxQtyFor(item)}
                        onClick={() => changeQuantity(item, item.quantity + 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFC79E] bg-[#FAF5FF] text-[#4B004B] transition-colors hover:bg-[#4B004B] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={t('increaseQty')}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      {item.quantity >= maxQtyFor(item) && (
                        <span className="text-[10px] font-bold text-amber-700">{t('maxQtyReached')}</span>
                      )}
                    </div>
                  </div>

                  {/* Right side - remove + line total */}
                  <div className="flex flex-col items-end justify-between">
                    <button
                      type="button"
                      onClick={() => removeMutation.mutate({ productId: item.productId, variantId: item.variantId })}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[#9E7C9E] transition-colors hover:bg-rose-50 hover:text-rose-600"
                      aria-label={t('remove')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <p className="text-sm font-black text-[#4B004B]">
                      {tc('taka')}{formatCartMoney(item.lineTotal)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer — Clean Total + Checkout CTA (Coupon applied on Checkout page) */}
        {safeCart && safeCart.items.length > 0 && (
          <div
            className="space-y-3 border-t-2 border-[#EAD9BC] bg-white px-4 py-4 shadow-[0_-10px_28px_-14px_rgba(75,0,75,0.16)] sm:px-5 sm:py-5"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="space-y-1.5">
              {drawerDiscount > 0 && (
                <>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6B546B]">
                    <span>{isBn ? 'সাবটোটাল' : 'Subtotal'}</span>
                    <span>{tc('taka')}{formatCartMoney(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
                    <span>{isBn ? `কুপন (${appliedCoupon?.code})` : `Coupon (${appliedCoupon?.code})`}</span>
                    <span>−{tc('taka')}{formatCartMoney(drawerDiscount)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-base font-extrabold text-[#4B004B]">{t('total')}</span>
                  <p className="flex items-center gap-1 text-[11px] font-medium text-[#8C6D46]">
                    <Sparkles className="h-3 w-3 text-[#D9266E]" />
                    {isBn ? 'ডেলিভারি ও প্রোমো কোড চেকআউটে' : 'Delivery & promo codes at checkout'}
                  </p>
                </div>
                <span className="text-2xl font-black tracking-tight text-[#4B004B]">
                  {tc('taka')}{formatCartMoney(drawerTotal)}
                </span>
              </div>
            </div>

            <Link
              href={`/${locale}/checkout`}
              onClick={() => setOpen(false)}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6] py-3.5 text-base font-extrabold text-white shadow-[0_14px_32px_-8px_rgba(131,2,131,0.60)] transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                background: 'linear-gradient(100deg, #4B004B 0%, #830283 50%, #D9266E 100%)',
              }}
            >
              <span className="flex items-center gap-2">
                {t('checkout')}
                <ArrowRight className="h-4.5 w-4.5 text-[#FDE047]" />
              </span>
              <span className="mx-2 h-4 w-px bg-white/35" />
              <span className="text-[#FDE047]">{tc('taka')}{formatCartMoney(drawerTotal)}</span>
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
