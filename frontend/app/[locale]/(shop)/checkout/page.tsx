'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useShopRouter } from '@/lib/shopNavigation';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Flame,
  Loader2,
  Mail,
  MessageSquare,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useAuthHydrated } from '@/hooks/useAuthHydrated';
import { cartApi, deliveryApi, ordersApi, profileApi } from '@/lib/api';
import { normalizeCartSummary } from '@/lib/cart';
import { canRetryOnlinePayment, startOrderPayment } from '@/lib/orderPayment';
import PaymentMethodSelector from '@/components/checkout/PaymentMethodSelector';
import AddressCheckoutSection from '@/components/checkout/AddressCheckoutSection';
import CheckoutObPointsPanel from '@/components/checkout/CheckoutObPointsPanel';
import CheckoutCouponSlider from '@/components/checkout/CheckoutCouponSlider';
import CheckoutRecommendations from '@/components/checkout/CheckoutRecommendations';
import GuestCheckoutPanel from '@/components/checkout/GuestCheckoutPanel';
import SslCommerzPopup from '@/components/checkout/SslCommerzPopup';
import { previewOrderTotals, checkoutMeta } from '@/lib/checkoutTotals';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { isCodAllowed } from '@/lib/pricing';
import type { SavedAddress } from '@/types';
import { getMediaUrl } from '@/lib/mediaUrl';
import { AB_TESTS, trackAbOutcome, useAbVariant } from '@/lib/abTest';
import { cartItemsToGa4, trackGa4BeginCheckout, trackGa4Purchase } from '@/lib/ga4';
import { cartItemsToMeta, getMetaBrowserCookies, trackMetaInitiateCheckout, trackMetaPurchase } from '@/lib/metaPixel';

const PAY_RETRY_KEY = 'ob_pay_retry';

function persistPayRetry(value: { orderId: string; method: string; purpose?: 'order_total' | 'delivery_fee' } | null) {
  try {
    if (!value) sessionStorage.removeItem(PAY_RETRY_KEY);
    else sessionStorage.setItem(PAY_RETRY_KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export default function CheckoutPage() {
  const t = useTranslations('checkout');
  const tExtra = useTranslations('checkoutExtra');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const router = useShopRouter();
  const checkoutCtaVariant = useAbVariant(AB_TESTS.CHECKOUT_CTA);
  const { cart, appliedCoupon, appliedObPoints, setCart, clearCart, setAppliedCoupon } = useCartStore();
  const { isAuthenticated, user } = useAuthStore();
  const authHydrated = useAuthHydrated();
  const { settings } = useStorefrontSettings();
  const liveVatRate = settings.taxPolicy?.vatRate ?? checkoutMeta.gstRate;
  const livePriceInclusive = settings.taxPolicy?.priceInclusive ?? true;

  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [payRetry, setPayRetry] = useState<{ orderId: string; method: string; purpose?: 'order_total' | 'delivery_fee' } | null>(null);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [courierShippingFee, setCourierShippingFee] = useState<number | null>(null);
  const [courierLabel, setCourierLabel] = useState<string>('');
  const [courierEta, setCourierEta] = useState<string>('');
  const [courierQuoteLoading, setCourierQuoteLoading] = useState(false);
  const [courierQuoteError, setCourierQuoteError] = useState('');
  const [sslGatewayUrl, setSslGatewayUrl] = useState<string | null>(null);
  const [sslSessionKey, setSslSessionKey] = useState<string | null>(null);
  const [sslOrderId, setSslOrderId] = useState<string | null>(null);
  const placedRef = useRef(false);
  const abandonSentRef = useRef(false);
  const pendingGa4PurchaseRef = useRef<{
    transactionId: string;
    value: number;
    items: ReturnType<typeof cartItemsToGa4>;
    shipping?: number;
    tax?: number;
    coupon?: string;
    paymentType: string;
  } | null>(null);
  const checkoutIntentRef = useRef({
    selectedAddressId: null as number | null,
    paymentMethod: '',
    notes: '',
    couponId: undefined as number | undefined,
    obPoints: 0,
    itemCount: 0,
  });

  const { setOpen: setCartOpen } = useCartStore();
  const beginCheckoutSent = useRef(false);

  useEffect(() => {
    setCartOpen(false);
  }, [setCartOpen]);

  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [user?.email, contactEmail]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const orderId = params.get('orderId');
    const method = params.get('method') || 'sslcommerz';
    if (payment === 'success') {
      persistPayRetry(null);
      return;
    }
    const failedReturn = payment === 'failed' || payment === 'cancelled' || payment === 'error' || payment === 'invalid';
    if (failedReturn) {
      setError(t('paymentReturnedFailed'));
    }
    const retryMethod = method === 'cod' ? 'sslcommerz' : method;
    if (failedReturn && orderId && (canRetryOnlinePayment(retryMethod) || retryMethod === 'sslcommerz')) {
      const next: { orderId: string; method: string; purpose?: 'order_total' | 'delivery_fee' } = {
        orderId,
        method: String(retryMethod),
        purpose: 'order_total',
      };
      setPayRetry(next);
      persistPayRetry(next);
      setPaymentMethod(retryMethod);
      return;
    }
    persistPayRetry(null);
    setPayRetry(null);
  }, [t]);

  async function retryExistingPayment() {
    if (!payRetry || retryingPayment) return;
    setRetryingPayment(true);
    setError('');
    try {
      persistPayRetry({ ...payRetry, purpose: 'order_total' });
      const pay = await startOrderPayment(payRetry.orderId, payRetry.method, {
        purpose: 'order_total',
      });
      if (!pay.redirectUrl) throw new Error(t('paymentInitFailed'));
      setSslGatewayUrl(pay.redirectUrl);
      setSslSessionKey(pay.sessionkey || null);
      setSslOrderId(payRetry.orderId);
    } catch (retryError) {
      setError(retryError instanceof Error ? retryError.message : t('paymentInitFailed'));
      setRetryingPayment(false);
    }
  }

  const { data: cartData, isLoading: cartLoading, isError: cartError, error: cartQueryError } = useQuery({
    queryKey: ['cart'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const summary = await cartApi.get();
      return summary ?? normalizeCartSummary({ items: [] });
    },
    retry: (failureCount, err) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401) return false;
      return failureCount < 2;
    },
  });

  useEffect(() => {
    if (!cartData) return;
    setCart(cartData);
  }, [cartData, setCart]);

  const { data: addressData, isLoading: addrLoading } = useQuery({
    queryKey: ['addresses'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const r = await profileApi.addresses();
      const data = r.data as { addresses: SavedAddress[] };
      return data;
    },
  });

  const addresses = addressData?.addresses ?? [];
  const activeCart = cart ?? cartData;

  useEffect(() => {
    if (!addresses.length) {
      setSelectedAddressId(null);
      return;
    }
    setSelectedAddressId((prev) => {
      if (prev && addresses.some((a) => a.id === prev)) return prev;
      return addresses.find((a) => a.isDefault)?.id ?? addresses[0].id;
    });
  }, [addresses]);

  useEffect(() => {
    if (!selectedAddressId || !isAuthenticated) {
      setCourierShippingFee(null);
      setCourierQuoteError('');
      return;
    }
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (!addr) {
      setCourierShippingFee(null);
      setCourierQuoteError('');
      return;
    }
    let cancelled = false;
    setCourierQuoteLoading(true);
    setCourierQuoteError('');
    deliveryApi
      .pathaoQuote({
        shippingAddressId: selectedAddressId,
        itemCount: activeCart?.itemCount ?? activeCart?.items?.length ?? 1,
      })
      .then((r) => {
        if (cancelled) return;
        const q = r.data?.quote;
        const price = Number(q?.price);
        setCourierShippingFee(Number.isFinite(price) && price > 0 ? price : null);
        setCourierLabel(q?.providerLabel ? String(q.providerLabel) : '');
        setCourierEta(q?.estimatedDays ? String(q.estimatedDays) : '');
      })
      .catch(() => {
        if (cancelled) return;
        setCourierShippingFee(null);
        setCourierLabel('');
        setCourierEta('');
        setCourierQuoteError('');
      })
      .finally(() => {
        if (!cancelled) setCourierQuoteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAddressId, addresses, isAuthenticated, activeCart?.itemCount, activeCart?.items?.length]);

  const totalsPreview = useMemo(() => {
    if (!activeCart) return null;
    const ob = appliedObPoints?.bdtDiscount ?? 0;
    const base = previewOrderTotals(activeCart.subtotal, appliedCoupon, ob, {
      retailQuantityOrder: activeCart.retailQuantityOrder,
      vatRate: liveVatRate,
      priceInclusive: livePriceInclusive,
    });
    if (courierShippingFee == null || base.shippingFee === 0) return base;
    const delta = courierShippingFee - base.shippingFee;
    return {
      ...base,
      shippingFee: courierShippingFee,
      total: Math.max(0, base.total + delta),
    };
  }, [activeCart, appliedCoupon, appliedObPoints, courierShippingFee, liveVatRate, livePriceInclusive]);

  const orderTotal = totalsPreview?.total ?? 0;
  const displayShippingFee = totalsPreview?.shippingFee ?? 0;
  const codOk = isCodAllowed(orderTotal);

  checkoutIntentRef.current = {
    selectedAddressId,
    paymentMethod,
    notes,
    couponId: appliedCoupon?.id,
    obPoints: appliedObPoints?.points ?? 0,
    itemCount: activeCart?.items?.length ?? 0,
  };

  useEffect(() => {
    if (beginCheckoutSent.current) return;
    if (!activeCart?.items?.length) return;
    beginCheckoutSent.current = true;
    void trackAbOutcome('begin_checkout', { metadata: { locale } });
    const checkoutValue = Number(activeCart.total ?? orderTotal ?? 0);
    const ga4Items = cartItemsToGa4(activeCart.items);
    trackGa4BeginCheckout({
      value: checkoutValue,
      items: ga4Items,
      ...(appliedCoupon?.code ? { coupon: appliedCoupon.code } : {}),
    });
    trackMetaInitiateCheckout({
      value: checkoutValue,
      items: cartItemsToMeta(
        (activeCart.items || []).map((i: { productId: string; unitPrice?: number; quantity?: number }) => ({
          productId: i.productId,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
        })),
      ),
    });
  }, [activeCart, appliedCoupon?.code, locale, orderTotal]);

  const couponMutation = useMutation({
    mutationFn: (code: string) =>
      cartApi
        .applyCoupon(code)
        .then((r) => r.data as { coupon: { id: number; code: string; type: string; value: number; minOrder?: number } }),
    onSuccess: (data) => {
      setAppliedCoupon(data.coupon);
      setCouponInput('');
      setCouponError('');
      setError('');
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } }).response?.data?.error ?? tc('error');
      setCouponError(msg);
    },
  });

  const placeMutation = useMutation({
    mutationFn: () => {
      const trimmedEmail = contactEmail.trim();
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        throw new Error(
          isBn
            ? 'দয়া করে আপনার সঠিক ইমেইল ঠিকানা লিখুন।'
            : 'Please enter a valid email address for your order confirmation.',
        );
      }
      return ordersApi
        .place({
          shippingAddressId: selectedAddressId,
          paymentMethod,
          email: trimmedEmail,
          couponCode: appliedCoupon?.code,
          couponId: appliedCoupon?.id,
          obPointsToRedeem: appliedObPoints?.points ?? 0,
          notes,
          policiesAgreed: true,
          ...getMetaBrowserCookies(),
        })
        .then((r) => r.data as {
          order: { id: string };
          requiresPayment: boolean;
          paymentPurpose?: 'order_total' | 'delivery_fee';
          deliveryFee?: number;
        });
    },
    onSuccess: async (data) => {
      const { order, requiresPayment } = data;
      void trackAbOutcome('order_placed', {
        value: orderTotal,
        idempotencyKey: order.id,
        metadata: {
          paymentMethod,
          usedCoupon: Boolean(appliedCoupon),
          usedObPoints: Boolean(appliedObPoints),
          paymentPurpose: 'order_total',
        },
      });
      pendingGa4PurchaseRef.current = {
        transactionId: order.id,
        value: orderTotal,
        items: cartItemsToGa4(activeCart?.items || []),
        shipping: displayShippingFee,
        tax: Number(totalsPreview?.gst ?? 0),
        ...(appliedCoupon?.code ? { coupon: appliedCoupon.code } : {}),
        paymentType: paymentMethod || 'unknown',
      };
      const orderHref = `/${locale}/account/orders/${order.id}`;
      const settleAfterOrder = async () => {
        try {
          await ordersApi.get(order.id);
        } catch {
          /* ignore */
        }
      };

      const needsGateway = Boolean(requiresPayment) && paymentMethod !== 'cod';

      if (needsGateway && paymentMethod && paymentMethod !== 'installment') {
        try {
          placedRef.current = true;
          persistPayRetry(null);
          const purpose = 'order_total' as const;
          const pay = await startOrderPayment(order.id, paymentMethod, { purpose });
          if (pay.redirectUrl) {
            setSslGatewayUrl(pay.redirectUrl);
            setSslSessionKey(pay.sessionkey || null);
            setSslOrderId(order.id);
            return;
          }
          setError(t('paymentInitFailed'));
          return;
        } catch (err: any) {
          const retry = {
            orderId: order.id,
            method: paymentMethod,
            purpose: 'order_total' as const,
          };
          setPayRetry(retry);
          persistPayRetry(retry);
          setError(err?.message || t('paymentInitFailed'));
          return;
        }
      }

      if (pendingGa4PurchaseRef.current) {
        const purchase = pendingGa4PurchaseRef.current;
        trackGa4Purchase(purchase);
        trackMetaPurchase({
          orderId: purchase.transactionId,
          value: purchase.value,
          items: cartItemsToMeta(
            (purchase.items || []).map((it) => ({
              productId: it.item_id,
              unitPrice: it.price,
              quantity: it.quantity,
            })),
          ),
        });
        pendingGa4PurchaseRef.current = null;
      }
      placedRef.current = true;
      persistPayRetry(null);
      clearCart();
      router.push(orderHref, { settle: settleAfterOrder });
    },
    onError: (e: unknown) => {
      const ax = e as { response?: { status?: number; data?: { error?: string; errors?: string[] } }; message?: string };
      const fromList = ax.response?.data?.errors?.filter(Boolean).join(' ');
      setError(ax.response?.data?.error ?? fromList ?? ax.message ?? tc('error'));
    },
  });

  const cartStatus = (cartQueryError as { response?: { status?: number } } | undefined)?.response?.status;

  const handleSslComplete = useCallback(
    (result: 'success' | 'failed' | 'cancelled' | 'unknown', redirectUrl?: string) => {
      setSslGatewayUrl(null);
      setSslSessionKey(null);
      if (result === 'success') {
        placedRef.current = true;
        persistPayRetry(null);
        if (pendingGa4PurchaseRef.current) {
          const purchase = pendingGa4PurchaseRef.current;
          trackGa4Purchase(purchase);
          trackMetaPurchase({
            orderId: purchase.transactionId,
            value: purchase.value,
            items: cartItemsToMeta(
              (purchase.items || []).map((it) => ({
                productId: it.item_id,
                unitPrice: it.price,
                quantity: it.quantity,
              })),
            ),
          });
          pendingGa4PurchaseRef.current = null;
        } else if (sslOrderId) {
          trackGa4Purchase({
            transactionId: sslOrderId,
            value: orderTotal,
            paymentType: paymentMethod || 'sslcommerz',
          });
          trackMetaPurchase({ orderId: sslOrderId, value: orderTotal });
        }
        clearCart();
        const orderHref = sslOrderId
          ? `/${locale}/account/orders/${sslOrderId}`
          : `/${locale}/payment/complete?status=success`;
        router.push(redirectUrl || orderHref);
      } else {
        setError(t('paymentReturnedFailed'));
        if (sslOrderId) {
          const retry = { orderId: sslOrderId, method: 'sslcommerz', purpose: 'order_total' as const };
          setPayRetry(retry);
          persistPayRetry(retry);
          setPaymentMethod('sslcommerz');
        }
      }
      setSslOrderId(null);
    },
    [clearCart, locale, orderTotal, paymentMethod, router, sslOrderId, t],
  );

  const handleSslClose = useCallback(() => {
    setSslGatewayUrl(null);
    setSslSessionKey(null);
    setError(t('paymentReturnedFailed'));
    if (sslOrderId) {
      const retry = { orderId: sslOrderId, method: 'sslcommerz', purpose: 'order_total' as const };
      setPayRetry(retry);
      persistPayRetry(retry);
    }
    setSslOrderId(null);
  }, [sslOrderId, t]);

  if (!authHydrated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        {tc('loading')}
      </div>
    );
  }

  const renderEmptyCheckout = () => (
    <div
      className="relative overflow-hidden py-10 sm:py-14"
      style={{
        background:
          'radial-gradient(ellipse 75% 45% at 10% 0%, rgba(217,38,110,0.14) 0%, transparent 56%), ' +
          'radial-gradient(ellipse 70% 45% at 92% 6%, rgba(201,168,106,0.26) 0%, transparent 58%), ' +
          'linear-gradient(180deg, #FFF7FB 0%, #FAF8F4 55%, #F7F1E7 100%)',
      }}
    >
      <div className="container-tight relative z-10 max-w-3xl">
        <div className="relative overflow-hidden rounded-[30px] border-2 border-[#E8D5B7] bg-white/95 shadow-[0_28px_65px_-22px_rgba(75,0,75,0.24)]">
          <div
            className="h-1.5 w-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 40%, #D9266E 75%, #C9A86A 100%)' }}
          />
          <svg aria-hidden viewBox="0 0 120 90" fill="none" className="pointer-events-none absolute -left-3 top-6 h-16 w-20 -rotate-12 opacity-15">
            <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill="#D9266E" />
            <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill="#D9266E" />
            <ellipse cx="60" cy="48" rx="3.2" ry="17" fill="#D9266E" />
          </svg>
          <svg aria-hidden viewBox="0 0 120 90" fill="none" className="pointer-events-none absolute -right-2 bottom-6 h-16 w-20 rotate-12 opacity-20">
            <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill="#C9A86A" />
            <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill="#C9A86A" />
            <ellipse cx="60" cy="48" rx="3.2" ry="17" fill="#C9A86A" />
          </svg>

          <div className="relative z-10 px-6 py-10 text-center sm:px-10 sm:py-12">
            <div
              className="mx-auto flex h-20 w-20 items-center justify-center rounded-[24px] border-2 border-[#F2E4C6] text-white shadow-[0_18px_36px_-10px_rgba(131,2,131,0.5)]"
              style={{ background: 'linear-gradient(135deg, #4B004B 0%, #830283 52%, #D9266E 100%)' }}
            >
              <ShoppingBag className="h-9 w-9 text-[#FDE047]" />
            </div>

            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-[#FFFDF8] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#830283]">
              <Sparkles className="h-3.5 w-3.5 text-[#D9266E]" />
              {isBn ? 'ব্লুমিং বাই চেকআউট' : 'Blooming Buy Checkout'}
            </span>

            <h1 className="mt-3 font-serif text-2xl font-black text-[#4B004B] sm:text-3xl">
              {t('emptyCartTitle')}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm font-medium text-[#5E4863]">
              {isBn
                ? 'চেকআউট শুরু করতে পছন্দের পণ্য কার্টে যোগ করুন — ৳১,৫০০+ অর্ডারে সম্পূর্ণ ফ্রি ডেলিভারি!'
                : 'Add your favorite picks to checkout — enjoy Free Delivery on orders over ৳1,500 & Cash on Delivery nationwide!'}
            </p>

            {/* Visual Perk Pills */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                <Truck className="h-3.5 w-3.5 text-emerald-600" />
                {isBn ? '৳১,৫০০+ ফ্রি ডেলিভারি' : 'Free Delivery ৳1,500+'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD4F5] bg-[#FAF5FF] px-3 py-1.5 text-xs font-bold text-[#4B004B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#830283]" />
                {isBn ? 'দেখে তারপর ক্যাশ পেমেন্ট' : 'Inspect First · COD'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                <Coins className="h-3.5 w-3.5 text-amber-600" />
                {isBn ? 'ব্লুম পয়েন্টস রিওয়ার্ড' : 'Earn Bloom Points'}
              </span>
            </div>

            {/* Primary High-Conversion CTA */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={`/${locale}/products`}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[#F2E4C6]/70 px-8 py-3 text-sm font-black text-white shadow-[0_16px_34px_-10px_rgba(131,2,131,0.6)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)' }}
              >
                <ShoppingBag className="h-4 w-4 text-[#FDE047]" />
                <span>{t('browseProducts')}</span>
                <ArrowRight className="h-4 w-4 text-[#FDE047]" />
              </Link>
              <Link
                href={`/${locale}/flash-deals`}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-2 border-[#E5D3B3] bg-[#FFF8EC] px-6 py-3 text-sm font-extrabold text-[#4B004B] shadow-sm transition hover:border-[#D9266E] hover:bg-[#FFF1F7]"
              >
                <Flame className="h-4 w-4 text-[#D9266E]" />
                <span>{isBn ? 'লাইভ ফ্ল্যাশ ডিল' : 'Shop Flash Deals'}</span>
              </Link>
            </div>

            {/* Quick-Shop Discovery Cards */}
            <div className="mt-7 grid grid-cols-1 gap-2.5 border-t border-[#F0E4CE] pt-6 sm:grid-cols-3">
              <Link
                href={`/${locale}/flash-deals`}
                className="group flex items-center justify-center gap-2 rounded-2xl border border-[#FBCFE8] bg-gradient-to-r from-[#FFF1F7] to-[#FFF8EC] px-4 py-3 text-xs font-extrabold text-[#9D174D] transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <Flame className="h-4 w-4 text-[#D9266E]" />
                <span>{isBn ? 'ফ্ল্যাশ অফার' : 'Flash Deals'}</span>
              </Link>
              <Link
                href={`/${locale}/products/best-rated`}
                className="group flex items-center justify-center gap-2 rounded-2xl border border-[#FDE68A] bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7]/60 px-4 py-3 text-xs font-extrabold text-[#92400E] transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                <span>{isBn ? 'সেরা রেটেড' : 'Best Rated'}</span>
              </Link>
              <Link
                href={`/${locale}/products/top-trending`}
                className="group flex items-center justify-center gap-2 rounded-2xl border border-[#E9D5FF] bg-gradient-to-r from-[#FAF5FF] to-[#FCE7F3]/60 px-4 py-3 text-xs font-extrabold text-[#4B004B] transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <TrendingUp className="h-4 w-4 text-[#830283]" />
                <span>{isBn ? 'শীর্ষ ট্রেন্ডিং' : 'Top Trending'}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Live 1-Click Add Recommendations right below empty checkout */}
        <div className="mt-8">
          <CheckoutRecommendations />
        </div>
      </div>
    </div>
  );

  // Unauthenticated visitors go STRAIGHT to redesigned Guest Checkout (no login chooser wall!)
  if (!isAuthenticated || (cartError && cartStatus === 401)) {
    const guestCart = cart;
    if (!guestCart || guestCart.items.length === 0) {
      return renderEmptyCheckout();
    }
    return <GuestCheckoutPanel cart={guestCart} />;
  }

  if (cartLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        {tc('loading')}
      </div>
    );
  }

  if (cartError || !activeCart) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Package className="mx-auto mb-4 h-16 w-16 text-muted-foreground/40" />
        <h1 className="text-xl font-semibold text-foreground">{tc('error')}</h1>
        <p className="mt-2 text-muted-foreground">{t('cartLoadFailed')}</p>
        <Link href={`/${locale}/products`} className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">
          {t('browseProducts')}
        </Link>
      </div>
    );
  }

  if (!activeCart || activeCart.items.length === 0) {
    if (payRetry) {
      return (
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <CreditCard className="mx-auto mb-4 h-16 w-16 text-primary/70" />
          <h1 className="text-xl font-semibold text-foreground">{t('paymentRetryTitle')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t('paymentRecoveryHint')}</p>
          {error ? <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900">{error}</p> : null}
          <button
            type="button"
            disabled={retryingPayment}
            onClick={retryExistingPayment}
            className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground disabled:opacity-60"
          >
            {retryingPayment ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
            {retryingPayment ? t('paymentRetrying') : t('paymentRetryCta')}
          </button>
          <div className="mt-4">
            <Link href={`/${locale}/account/orders/${payRetry.orderId}`} className="text-sm font-medium text-primary hover:underline">
              {t('viewPendingOrder')}
            </Link>
          </div>
        </div>
      );
    }
    return renderEmptyCheckout();
  }

  const savingsLine =
    (appliedCoupon ? totalsPreview?.discount ?? 0 : 0) + (appliedObPoints?.bdtDiscount ?? 0);

  const fieldCls =
    'min-h-[50px] w-full rounded-xl border-2 border-[#E7DCC8] bg-white px-4 py-3 text-[15px] font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#4B004B] focus:outline-none focus:ring-2 focus:ring-[#4B004B]/15';
  const labelTitle = 'flex items-center gap-1.5 text-sm font-extrabold text-[#2D1F36] sm:text-[15px]';
  const helperLine = 'mb-1.5 mt-0.5 block text-xs leading-relaxed text-[#6E5A7A]';

  const canPlaceOrder = payRetry
    ? !retryingPayment
    : Boolean(
        paymentMethod &&
          selectedAddressId &&
          contactEmail.trim() &&
          !placeMutation.isPending &&
          !addrLoading &&
          (paymentMethod !== 'cod' || codOk),
      );

  /* High-Commercial Order Summary Card (NO Promo Code box inside Order Summary!) */
  function renderSummaryContent() {
    return (
      <div className="space-y-4 rounded-[28px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_24px_60px_-20px_rgba(75,0,75,0.20)] sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-[#F0E6D2] pb-3">
          <h2 className="flex items-center gap-2 text-lg font-black text-[#4B004B] sm:text-xl">
            <ShoppingBag className="h-5 w-5 text-[#D9266E]" />
            {t('orderSummary')}
          </h2>
          <span className="rounded-full bg-[#FAF5FF] px-3 py-1 text-xs font-extrabold text-[#4B004B] border border-[#E9D5FF]">
            {activeCart?.itemCount ?? activeCart?.items?.length ?? 0} {isBn ? 'টি পণ্য' : 'items'}
          </span>
        </div>

        <ul className="space-y-2.5">
          {activeCart?.items?.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-2xl border border-[#F3EAE0] bg-[#FAF8F4]/70 p-2.5 text-sm"
            >
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white border border-[#EFE3CE]">
                {item.image ? (
                  <Image
                    src={getMediaUrl(item.image)}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-bold text-[#1E1326]">{item.title}</p>
                {item.variantLabel ? (
                  <p className="text-xs font-medium text-[#6E5A7A]">{item.variantLabel}</p>
                ) : null}
                <p className="text-xs font-semibold text-[#6E5A7A]">
                  {tc('taka')}
                  {item.unitPrice.toLocaleString()} × {item.quantity}
                </p>
              </div>
              <p className="shrink-0 text-sm font-black text-[#4B004B]">
                {tc('taka')}
                {item.lineTotal.toLocaleString()}
              </p>
            </li>
          ))}
        </ul>

        <div className="space-y-2 border-t border-[#F0E6D2] pt-4 text-sm">
          <div className="flex items-center justify-between gap-3 px-3 py-1 text-[#5A4766]">
            <span className="font-semibold">{isBn ? 'পণ্যের মূল্য' : 'Product subtotal'}</span>
            <span className="font-bold tabular-nums text-[#1E1326]">
              {tc('taka')}
              {(activeCart?.subtotal ?? 0).toLocaleString()}
            </span>
          </div>
          {totalsPreview && totalsPreview.discount > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700">
              <span>
                {t('lineCoupon')} {appliedCoupon?.code ? `(${appliedCoupon.code})` : ''}
              </span>
              <span className="tabular-nums">
                −{tc('taka')}
                {totalsPreview.discount.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 px-3 py-1 text-[#5A4766]" data-ob-checkout-tax="included">
            <span className="font-semibold">{isBn ? 'ট্যাক্স' : 'Tax'}</span>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100/90 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
              {isBn ? 'অন্তর্ভুক্ত' : 'Included'}
            </span>
          </div>
          {appliedObPoints && (
            <div className="flex items-center justify-between gap-3 px-3 py-1 font-bold text-[#830283]">
              <span>{t('lineObPoints')}</span>
              <span className="tabular-nums">
                −{tc('taka')}
                {appliedObPoints.bdtDiscount.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 px-3 py-1 text-[#5A4766]">
            <span className="font-semibold">{t('lineShipping')}</span>
            <span className="font-bold tabular-nums text-[#1E1326]">
              {courierQuoteLoading && displayShippingFee > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {isBn ? 'যাচাই হচ্ছে…' : 'Calculating…'}
                </span>
              ) : displayShippingFee === 0 ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                  {t('freeShipping')}
                </span>
              ) : (
                `${tc('taka')}${displayShippingFee.toLocaleString()}`
              )}
            </span>
          </div>
          {courierLabel ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-bold text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 shrink-0 text-emerald-600" />
                {courierLabel}
              </span>
              {courierEta ? <span className="shrink-0">{isBn ? `সম্ভাব্য ${courierEta}` : `Est. ${courierEta}`}</span> : null}
            </div>
          ) : null}
          {(() => {
            const subtotal = Number(activeCart?.subtotal ?? 0);
            const threshold = checkoutMeta.freeFeesThreshold;
            const retailOk = activeCart?.retailQuantityOrder !== false;
            if (!retailOk || displayShippingFee === 0 || subtotal >= threshold) return null;
            const remaining = Math.max(0, threshold - subtotal);
            return (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] px-3 py-2 text-xs font-semibold text-[#4B004B]">
                <span>
                  {t('freeShipThresholdHint', {
                    amount: remaining.toLocaleString(),
                    threshold: threshold.toLocaleString(),
                  })}
                </span>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#830283] border border-[#E9D5FF]">
                  +{tc('taka')}{remaining.toLocaleString()}
                </span>
              </div>
            );
          })()}
          {courierQuoteError ? <p className="px-3 text-xs text-amber-700">{courierQuoteError}</p> : null}
          {savingsLine > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 px-3 py-2 font-bold text-emerald-800">
              <span>{t('lineSavings')}</span>
              <span className="tabular-nums">
                {tc('taka')}
                {savingsLine.toLocaleString()}
              </span>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[#EFE1C6] bg-gradient-to-r from-[#FAF5FF] via-[#FFF4F8] to-[#FFFBEB] px-3 py-3.5">
            <span className="text-base font-black text-[#4B004B]">{t('totalDue')}</span>
            <span className="text-2xl font-black tabular-nums text-[#D9266E]">
              {tc('taka')}
              {orderTotal.toLocaleString()}
            </span>
          </div>
        </div>

        {payRetry && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-50 p-3 text-sm">
            <p className="font-bold text-amber-900">{t('paymentRetryTitle')}</p>
            <button
              type="button"
              className="mt-2 font-bold text-[#4B004B] underline"
              disabled={retryingPayment}
              onClick={retryExistingPayment}
            >
              {retryingPayment ? t('paymentRetrying') : t('paymentRetryCta')}
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3 text-sm">
            <p className="font-bold text-rose-700">{error}</p>
            {(error.includes('not configured') || error.includes('COD')) && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setPaymentMethod('cod');
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Switch to Cash on Delivery instead
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={!canPlaceOrder}
          onClick={() => (payRetry ? void retryExistingPayment() : placeMutation.mutate())}
          className="mt-2 flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-4 text-base font-black text-white shadow-[0_14px_34px_-10px_rgba(217,38,110,0.65)] transition hover:scale-[1.01] hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg"
          style={{
            background: 'linear-gradient(90deg, #4B004B 0%, #830283 45%, #D9266E 100%)',
          }}
        >
          {placeMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Truck className="h-5 w-5" />}
          {placeMutation.isPending ? (
            tExtra('placingOrder')
          ) : (
            <>
              {checkoutCtaVariant === 'B'
                ? isBn ? 'অর্ডার কনফার্ম করুন' : 'Confirm Order'
                : isBn ? 'অর্ডার কনফার্ম করুন' : t('placeOrder')}
              <span className="mx-1">·</span>
              {tc('taka')}
              {orderTotal.toLocaleString()}
            </>
          )}
        </button>

        <p className="text-center text-xs font-semibold text-[#6E5A7A]">
          ✓ {isBn ? 'হাতে পণ্য পেয়ে দেখে তারপর ক্যাশ পেমেন্ট করুন' : 'Inspect your parcel first · Pay cash on delivery'}
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen overflow-hidden pb-36 pt-4 sm:pb-16 sm:pt-7"
      style={{
        background: 'linear-gradient(155deg, #FFFDF8 0%, #FFF1F7 38%, #FEF5E4 72%, #F7ECFF 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: 'url(/brand/butterfly-wallpaper-bg.png)',
          backgroundRepeat: 'repeat',
          backgroundSize: '420px auto',
        }}
      />

      {sslGatewayUrl && (
        <SslCommerzPopup
          gatewayUrl={sslGatewayUrl}
          sessionkey={sslSessionKey || undefined}
          onComplete={handleSslComplete}
          onClose={handleSslClose}
        />
      )}

      <div className="container-tight relative z-10">
        {/* Member Checkout Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#EFE1C6] bg-white/90 px-5 py-4 shadow-sm backdrop-blur-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9266E]">
              {isBn ? 'ব্লুমিং বাই মেম্বার চেকআউট · ব্লুম পয়েন্ট চালু' : 'Blooming Buy Member Checkout · Bloom Points Active'}
            </p>
            <h1 className="mt-0.5 text-2xl font-black tracking-tight text-[#4B004B] sm:text-3xl">
              {t('title')}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800">
              <Truck className="h-4 w-4 text-emerald-600" />
              {t('trustShipping')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-xs font-extrabold text-[#4B004B]">
              <ShieldCheck className="h-4 w-4 text-[#830283]" />
              {t('trustSecure')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-7">
          {/* LEFT COLUMN — STEPS */}
          <div className="space-y-5 lg:col-span-7">
            {/* STEP 1: MANDATORY CONTACT EMAIL (MEMBER) */}
            <section className="rounded-[26px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
                  1
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">
                    {isBn ? 'অর্ডার কনফার্মেশন ইমেইল' : 'Order Confirmation Email'}
                  </h2>
                  <p className="text-xs text-[#6E5A7A]">
                    {isBn ? 'মেম্বার অর্ডারে ইনভয়েস ও ট্র্যাকিং ইমেইল পাঠানো হয়' : 'Your invoice & tracking link will be sent here'}
                  </p>
                </div>
              </div>
              <label className="block">
                <span className={labelTitle}>
                  <Mail className="h-4 w-4 text-[#830283]" />
                  {isBn ? 'ইমেইল ঠিকানা' : 'Email Address'}
                  <span className="text-rose-600">*</span>
                </span>
                <span className={helperLine}>
                  {isBn
                    ? 'আপনার সচল ইমেইল দিন — অর্ডার ইনভয়েস এখানে যাবে (যেমন: nusrat@gmail.com)'
                    : 'Required for your member invoice & tracking updates (e.g. nusrat@gmail.com)'}
                </span>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="nusrat@gmail.com"
                  className={fieldCls}
                  autoComplete="email"
                />
              </label>
            </section>

            {/* STEP 2: SHIPPING ADDRESS */}
            <AddressCheckoutSection
              addresses={addresses}
              selectedId={selectedAddressId}
              onSelect={(id) => setSelectedAddressId(id)}
            />

            {/* STEP 3: PAYMENT, ORDER NOTES & PROMO CODE */}
            <section className="rounded-[26px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
                  3
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">
                    {isBn ? 'পেমেন্ট, অর্ডার নোট ও প্রোমো কোড' : 'Payment, Order Notes & Promo Code'}
                  </h2>
                  <p className="text-xs text-[#6E5A7A]">
                    {isBn ? 'পণ্য হাতে পেয়ে নিশ্চিন্তে ক্যাশ পেমেন্ট করুন' : 'Inspect your parcel and pay cash on delivery'}
                  </p>
                </div>
              </div>

              <PaymentMethodSelector orderTotal={orderTotal} selected={paymentMethod} onSelect={setPaymentMethod} />
              {!codOk && paymentMethod === 'cod' && (
                <p className="mt-2 text-xs font-semibold text-amber-700 sm:text-sm">{t('codBlockedHint')}</p>
              )}

              {/* Order Notes */}
              <label className="mt-5 block">
                <span className={labelTitle}>
                  <MessageSquare className="h-4 w-4 text-[#830283]" />
                  {isBn ? 'অর্ডার নোট' : t('notes')}
                  <span className="rounded-full bg-[#F5EEDF] px-2 py-0.5 text-[11px] font-bold text-[#7C5A1E]">
                    {isBn ? 'ঐচ্ছিক' : 'Optional'}
                  </span>
                </span>
                <span className={helperLine}>
                  {isBn
                    ? 'ডেলিভারির সময় বা বিশেষ নির্দেশনা থাকলে লিখুন (যেমন: বিকেল ৫টার পর কল করে ডেলিভারি দিন)'
                    : 'Delivery timing or gate instructions — optional (e.g. Call before arriving, deliver after 5 PM)'}
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className={`${fieldCls} min-h-[82px] resize-none`}
                  placeholder={isBn ? 'যেমন: বিকেল ৫টার পর ডেলিভারি দিন (ঐচ্ছিক)' : 'e.g. Call before arriving, deliver after 5 PM (Optional)'}
                />
              </label>

              {/* Promo Code — right below Order Notes (Optional) */}
              <div className="mt-5 rounded-2xl border-2 border-dashed border-[#DFC79E] bg-[#FFFDF8] p-4">
                <span className={labelTitle}>
                  <Tag className="h-4 w-4 text-[#D9266E]" />
                  {isBn ? 'প্রোমো কোড / কুপন' : 'Promo Code'}
                  <span className="rounded-full bg-[#F5EEDF] px-2 py-0.5 text-[11px] font-bold text-[#7C5A1E]">
                    {isBn ? 'ঐচ্ছিক' : 'Optional'}
                  </span>
                </span>
                <span className={helperLine}>
                  {isBn
                    ? 'ডিসকাউন্ট কোড থাকলে লিখে "প্রয়োগ করুন" বাটনে চাপুন (যেমন: WELCOME10)'
                    : 'Have a discount code? Type it and tap Apply (e.g. WELCOME10)'}
                </span>
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      if (couponError) setCouponError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && couponInput.trim() && !couponMutation.isPending) {
                        e.preventDefault();
                        couponMutation.mutate(couponInput.trim());
                      }
                    }}
                    placeholder={isBn ? 'যেমন: WELCOME10' : 'e.g. WELCOME10'}
                    className={`${fieldCls} min-w-0 flex-1 font-mono uppercase`}
                  />
                  <button
                    type="button"
                    disabled={!couponInput.trim() || couponMutation.isPending}
                    onClick={() => couponMutation.mutate(couponInput.trim())}
                    className="min-h-[50px] shrink-0 rounded-xl bg-[#4B004B] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#6A006A] disabled:opacity-50"
                  >
                    {couponMutation.isPending ? '…' : isBn ? 'প্রয়োগ করুন' : t('applyCoupon')}
                  </button>
                </div>
                {couponError ? (
                  <p className="mt-2 text-xs font-bold text-rose-600">{couponError}</p>
                ) : null}
                {appliedCoupon && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      {appliedCoupon.minOrder && (activeCart?.subtotal ?? 0) < appliedCoupon.minOrder
                        ? `${appliedCoupon.code} requires min order ${tc('taka')}${appliedCoupon.minOrder.toLocaleString()}`
                        : appliedCoupon.type === 'free_shipping'
                          ? `${appliedCoupon.code} (${isBn ? 'ফ্রি ডেলিভারি' : 'Free Shipping'})`
                          : appliedCoupon.type === 'free_fees'
                            ? `${appliedCoupon.code} (${isBn ? 'সব ফি মওকুফ' : 'All Fees Waived'})`
                            : appliedCoupon.type === 'free_vat'
                              ? `${appliedCoupon.code} (${isBn ? 'ভ্যাট মওকুফ' : 'VAT Waived'})`
                              : `${appliedCoupon.code}${totalsPreview && totalsPreview.discount > 0 ? ` (−${tc('taka')}${totalsPreview.discount.toLocaleString()})` : ''}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponError('');
                      }}
                      className="shrink-0 font-extrabold text-rose-600 hover:underline"
                    >
                      {t('removeCoupon')}
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* AVAILABLE OFFERS SLIDER (KEPT AS IS, SYNCED END TO END) */}
            <CheckoutCouponSlider
              appliedCode={appliedCoupon?.code}
              onPickCode={(code) => {
                setCouponInput(code);
                setCouponError('');
                setError('');
                couponMutation.mutate(code);
              }}
            />

            <CheckoutObPointsPanel />

            {/* Mobile Order Summary Card */}
            <div className="lg:hidden">{renderSummaryContent()}</div>

            <CheckoutRecommendations />
          </div>

          {/* DESKTOP ORDER SUMMARY SIDEBAR */}
          <div className="hidden lg:col-span-5 lg:block">
            <div className="lg:sticky lg:top-20">{renderSummaryContent()}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
