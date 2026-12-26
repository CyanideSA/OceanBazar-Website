'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useShopRouter } from '@/lib/shopNavigation';
import { ArrowRight, Check, ChevronDown, Clock, Gift, Heart, Loader2, MapPin, Package, CreditCard, ShieldCheck, ShoppingBag, Sparkles, Truck, UserCheck } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useAuthHydrated } from '@/hooks/useAuthHydrated';
import { useUIStore } from '@/stores/uiStore';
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
import { previewOrderTotals, checkoutMeta, formatVatPercent } from '@/lib/checkoutTotals';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { isCodAllowed } from '@/lib/pricing';
import type { SavedAddress, CartSummary } from '@/types';
import { getMediaUrl } from '@/lib/mediaUrl';
import { cn } from '@/lib/utils';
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

function readStoredPayRetry(): { orderId: string; method: string; purpose?: 'order_total' | 'delivery_fee' } | null {
  try {
    const raw = sessionStorage.getItem(PAY_RETRY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { orderId?: string; method?: string; purpose?: string };
    if (!parsed?.orderId || !parsed?.method) return null;
    const purpose =
      parsed.purpose === 'delivery_fee' || parsed.purpose === 'order_total' ? parsed.purpose : undefined;
    return { orderId: parsed.orderId, method: parsed.method, purpose };
  } catch {
    return null;
  }
}

function CheckoutLoginRequired({
  locale,
  onGuestCheckout,
}: {
  locale: string;
  onGuestCheckout: () => void;
}) {
  const t = useTranslations('checkout');
  const loginVariant = useAbVariant(AB_TESTS.CHECKOUT_LOGIN);
  const setLoginDialogOpen = useUIStore((s) => s.setLoginDialogOpen);
  const cart = useCartStore((s) => s.cart);
  const itemCount = cart?.itemCount ?? 0;
  const subtotal = Number(cart?.subtotal ?? 0);
  const isBn = locale === 'bn';

  const memberBenefits = isBn
    ? [
        { icon: Gift, text: 'প্রতি অর্ডারে ব্লুম পয়েন্ট (Bloom Points) অর্জন ও ডিসকাউন্ট হিসেবে ব্যবহার করুন' },
        { icon: MapPin, text: 'ঠিকানা সেভ করে রাখুন — ভবিষ্যতে ১ ক্লিকে দ্রুত অর্ডার করুন' },
        { icon: Package, text: 'সব অর্ডার হিস্ট্রি, লাইভ ট্র্যাকিং ও ইনভয়েস এক জায়গায় দেখুন' },
        { icon: Heart, text: 'উইশলিস্ট, রিটার্ন ম্যানেজমেন্ট ও মেম্বার-এক্সক্লুসিভ ফ্ল্যাশ অফার পান' },
      ]
    : [
        { icon: Gift, text: 'Earn & redeem Bloom Points for instant discounts on future orders' },
        { icon: MapPin, text: 'Save delivery addresses for fast 1-click repeat checkout' },
        { icon: Package, text: 'Access complete order history, live tracking & printable invoices' },
        { icon: Heart, text: 'Unlock saved wishlists, easy returns & exclusive flash deal alerts' },
      ];

  const guestNotes = isBn
    ? [
        'অ্যাকাউন্ট ছাড়াই ১ মিনিটে দ্রুত ক্যাশ অন ডেলিভারি (COD) অর্ডার',
        'ইমেইলে সম্পূর্ণ অর্ডার সামারি ও ট্র্যাকিং লিংক পাবেন',
        'পরবর্তীতে একই ইমেইল দিয়ে অ্যাকাউন্ট খুললে সব অর্ডার স্বয়ংক্রিয়ভাবে যুক্ত হবে',
      ]
    : [
        'Fast 1-minute Cash on Delivery checkout without creating a password',
        'Complete order summary & live tracking link sent straight to your email',
        'Sign up later with the same email and your past orders link automatically',
      ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Header Banner */}
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A86A]/50 bg-[#FAF8F4] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#4B004B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C9A86A]" />
          {isBn ? 'নিরাপদ ও ঝামেলামুক্ত চেকআউট' : 'Secure Blooming Buy Checkout'}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#4B004B] sm:text-3xl">
          {isBn ? 'কীভাবে চেকআউট করতে চান?' : 'How would you like to check out?'}
        </h1>
        {itemCount > 0 && (
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#FAF8F4] px-4 py-1.5 text-sm font-medium text-[#2D1F36] border border-[#E6DDD0]">
            <ShoppingBag className="h-4 w-4 text-[#4B004B]" />
            {isBn
              ? `আপনার ব্যাগে ${itemCount}টি পণ্য রয়েছে${subtotal > 0 ? ` · ৳${subtotal.toLocaleString()}` : ''}`
              : `${itemCount} ${itemCount === 1 ? 'item' : 'items'} ready in your bag${subtotal > 0 ? ` · ৳${subtotal.toLocaleString()}` : ''}`}
          </p>
        )}
      </div>

      {/* 2-Column High-Conversion Comparison */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Member Checkout (Recommended) */}
        <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#4B004B] bg-white p-6 shadow-[0_18px_45px_rgba(75,0,75,0.10)] sm:p-8 lg:col-span-7">
          <div
            className="absolute inset-x-0 top-0 h-1.5"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 55%, #C9A86A 100%)' }}
          />
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4B004B] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F2E4C6]">
                <Sparkles className="h-3 w-3" />
                {isBn ? 'সবচেয়ে জনপ্রিয় · মেম্বার সুবিধা' : 'Recommended · Member Benefits'}
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {isBn ? 'ব্লুম পয়েন্টস ফ্রি' : 'Free to join'}
              </span>
            </div>

            <h2 className="mt-4 text-xl font-bold text-[#2D1F36] sm:text-2xl">
              {isBn ? 'সাইন ইন করে চেকআউট করুন' : 'Sign in or create a Blooming Buy account'}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {isBn
                ? 'মেম্বার হিসেবে অর্ডার করলে প্রতিটি কেনাকাটায় বাড়তি সুবিধা ও রিওয়ার্ড পাবেন।'
                : 'Unlock loyalty rewards, saved addresses, and instant order management every time you shop.'}
            </p>

            <ul className="mt-5 space-y-3">
              {memberBenefits.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li key={idx} className="flex items-start gap-3 text-sm text-[#2D1F36]">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FAF8F4] text-[#4B004B] ring-1 ring-[#C9A86A]/50">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="leading-relaxed">{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => setLoginDialogOpen(true)}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#4B004B] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#3A003A]"
            >
              <UserCheck className="h-4 w-4" />
              {loginVariant === 'B'
                ? isBn ? 'সাইন ইন করুন ও সুবিধা নিন' : 'Sign in & keep my benefits'
                : t('loginToCheckout')}
            </button>
            <Link
              href={`/${locale}/auth/register?next=/${locale}/checkout`}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#4B004B]/30 bg-[#FAF8F4] px-6 py-3 text-sm font-bold text-[#4B004B] transition-colors hover:border-[#4B004B] hover:bg-white"
            >
              {t('createAccountToCheckout')}
            </Link>
          </div>
        </section>

        {/* Guest Checkout */}
        <section className="flex flex-col justify-between rounded-3xl border border-[#E6DDD0] bg-[#FAF8F4] p-6 sm:p-8 lg:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CBB8] bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#6B5B73]">
              <Clock className="h-3 w-3 text-[#C9A86A]" />
              {isBn ? 'দ্রুত অর্ডার' : 'Express Option'}
            </span>
            <h2 className="mt-4 text-xl font-bold text-[#2D1F36]">
              {isBn ? 'গেস্ট হিসেবে চালিয়ে যান' : 'Continue as Guest'}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {isBn
                ? 'অ্যাকাউন্ট তৈরি না করেই সরাসরি অর্ডার সম্পন্ন করতে চান? এখান থেকে এগিয়ে যান।'
                : 'In a hurry? Place your order directly with just your name, email, phone & delivery address.'}
            </p>

            <ul className="mt-5 space-y-2.5">
              {guestNotes.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-[#4A3B54] sm:text-sm">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span className="leading-relaxed">{line}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 rounded-xl border border-[#E6DDD0] bg-white/80 px-3.5 py-2.5 text-xs text-muted-foreground">
              {isBn
                ? 'নোট: গেস্ট অর্ডারে ব্লুম পয়েন্ট (Bloom Points) যোগ বা ব্যবহার করা যায় না।'
                : 'Note: Guest orders do not earn or redeem Bloom Points.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onGuestCheckout}
            className="mt-7 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#4B004B] bg-white px-6 py-3 text-sm font-bold text-[#4B004B] transition-all hover:bg-[#4B004B] hover:text-white"
          >
            {isBn ? 'গেস্ট হিসেবে চেকআউট করুন' : 'Continue as Guest'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  const t = useTranslations('checkout');
  const tExtra = useTranslations('checkoutExtra');
  const tPolicy = useTranslations('policies');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useShopRouter();
  const checkoutCtaVariant = useAbVariant(AB_TESTS.CHECKOUT_CTA);
  const { cart, appliedCoupon, appliedObPoints, setCart, clearCart, setAppliedCoupon } = useCartStore();
  const { isAuthenticated } = useAuthStore();
  const authHydrated = useAuthHydrated();
  const { settings } = useStorefrontSettings();
  const liveVatRate = settings.taxPolicy?.vatRate ?? checkoutMeta.gstRate;
  const livePriceInclusive = settings.taxPolicy?.priceInclusive ?? true;
  const showVatOnCheckout = Boolean(settings.taxPolicy?.showVatOnCheckout);

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [payRetry, setPayRetry] = useState<{ orderId: string; method: string; purpose?: 'order_total' | 'delivery_fee' } | null>(null);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [policiesAgreed, setPoliciesAgreed] = useState(false);
  const [courierShippingFee, setCourierShippingFee] = useState<number | null>(null);
  const [courierLabel, setCourierLabel] = useState<string>('');
  const [courierEta, setCourierEta] = useState<string>('');
  const [courierQuoteLoading, setCourierQuoteLoading] = useState(false);
  const [courierQuoteError, setCourierQuoteError] = useState('');
  const [sslGatewayUrl, setSslGatewayUrl] = useState<string | null>(null);
  const [sslSessionKey, setSslSessionKey] = useState<string | null>(null);
  const [sslOrderId, setSslOrderId] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  /* Mobile step expansion state */
  const [openSteps, setOpenSteps] = useState<Set<string>>(new Set(['address', 'payment', 'summary']));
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
    policiesAgreed: false,
    notes: '',
    couponId: undefined as number | undefined,
    obPoints: 0,
    itemCount: 0,
  });

  const { setOpen: setCartOpen } = useCartStore();
  const beginCheckoutSent = useRef(false);

  // Close cart drawer on checkout mount
  useEffect(() => {
    setCartOpen(false);
  }, [setCartOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('guest') === '1') setGuestMode(true);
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
    const localIds = (cart?.items || []).map((i) => i.productId);
    const queryIds = (cartData.items || []).map((i) => i.productId);
    setCart(cartData);
  }, [cartData, setCart]);

  const { data: addressData, isLoading: addrLoading } = useQuery({
    queryKey: ['addresses'],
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
  /** Required for Pay Now (SSLCommerz) and Pay Later (COD). */
  const needsPolicyAgreement = Boolean(paymentMethod);

  checkoutIntentRef.current = {
    selectedAddressId,
    paymentMethod,
    policiesAgreed,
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

  useEffect(() => {
    const saveAbandoned = () => {
      const intent = checkoutIntentRef.current;
      if (placedRef.current || abandonSentRef.current) return;
      if (!intent.selectedAddressId || !intent.paymentMethod || !intent.itemCount) return;
      if (!intent.policiesAgreed) return;
      abandonSentRef.current = true;
      void ordersApi
        .place({
          shippingAddressId: intent.selectedAddressId,
          paymentMethod: intent.paymentMethod,
          couponId: intent.couponId,
          obPointsToRedeem: intent.obPoints,
          notes: intent.notes,
          policiesAgreed: true,
          abandonedCheckout: true,
        })
        .then(() => {
          useCartStore.getState().clearCart();
        })
        .catch(() => {
          abandonSentRef.current = false;
        });
    };
    const onPageHide = () => saveAbandoned();
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, []);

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
      if (!policiesAgreed) {
        throw new Error(tExtra('agreePoliciesRequired'));
      }
      return ordersApi
        .place({
          shippingAddressId: selectedAddressId,
          paymentMethod,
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
          /* Route still shows skeleton/error UI; don't block overlay forever */
        }
      };

      const needsGateway = Boolean(requiresPayment) && paymentMethod !== 'cod';

      if (needsGateway && paymentMethod && paymentMethod !== 'installment') {
        try {
          placedRef.current = true;
          persistPayRetry(null);
          const purpose = 'order_total' as const;
          const payMethod = paymentMethod;
          const pay = await startOrderPayment(order.id, payMethod, { purpose });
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

      // COD / no gateway — count as purchase now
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
      const ax = e as { response?: { status?: number; data?: { error?: string; errors?: string[] } } };
      const fromList = ax.response?.data?.errors?.filter(Boolean).join(' ');
      setError(ax.response?.data?.error ?? fromList ?? tc('error'));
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

  if (!isAuthenticated && guestMode) {
    const guestCart = cart;
    if (!guestCart || guestCart.items.length === 0) {
      return (
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <Package className="mx-auto mb-4 h-16 w-16 text-muted-foreground/40" />
          <h1 className="text-xl font-semibold text-foreground">{t('emptyCartTitle')}</h1>
          <p className="mt-2 text-muted-foreground">{t('emptyCartHint')}</p>
          <Link href={`/${locale}/products`} className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">
            {t('browseProducts')}
          </Link>
        </div>
      );
    }
    return (
      <GuestCheckoutPanel
        cart={guestCart}
        onBackToLogin={() => {
          setGuestMode(false);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('guest');
            window.history.replaceState({}, '', url.pathname + url.search);
          } catch { /* ignore */ }
        }}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <CheckoutLoginRequired
        locale={locale}
        onGuestCheckout={() => {
          setGuestMode(true);
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('guest', '1');
            window.history.replaceState({}, '', url.pathname + url.search);
          } catch { /* ignore */ }
        }}
      />
    );
  }

  if (cartLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        {tc('loading')}
      </div>
    );
  }

  if (cartError && cartStatus === 401) {
    return (
      <CheckoutLoginRequired
        locale={locale}
        onGuestCheckout={() => setGuestMode(true)}
      />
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
          {error ? <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-100">{error}</p> : null}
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
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Package className="mx-auto mb-4 h-16 w-16 text-muted-foreground/40" />
        <h1 className="text-xl font-semibold text-foreground">{t('emptyCartTitle')}</h1>
        <p className="mt-2 text-muted-foreground">{t('emptyCartHint')}</p>
        <Link href={`/${locale}/products`} className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">
          {t('browseProducts')}
        </Link>
      </div>
    );
  }

  const savingsLine =
    (appliedCoupon ? totalsPreview?.discount ?? 0 : 0) + (appliedObPoints?.bdtDiscount ?? 0);

  const policyLinkClass = 'font-medium text-foreground hover:text-primary hover:underline';
  const renderPolicyAgreement = (compact = false) => {
    if (!needsPolicyAgreement) return null;
    return (
      <div
        className={
          compact
            ? 'mb-2 text-[11px] leading-snug text-muted-foreground'
            : 'rounded-xl border border-border/60 bg-background p-2.5 text-xs text-muted-foreground sm:p-3'
        }
      >
        <label className="flex cursor-pointer items-start gap-2.5">
          <input
            type="checkbox"
            required
            aria-required="true"
            checked={policiesAgreed}
            onChange={(e) => setPoliciesAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
          />
          <span>
            I have read and agree to the{' '}
            <Link href={`/${locale}/policies/terms`} target="_blank" rel="noopener noreferrer" className={policyLinkClass}>
              {tPolicy('termsConditions')}
            </Link>
            {', '}
            <Link href={`/${locale}/policies/privacy`} target="_blank" rel="noopener noreferrer" className={policyLinkClass}>
              {tPolicy('privacyPolicy')}
            </Link>
            {', '}
            <Link href={`/${locale}/policies/returns`} target="_blank" rel="noopener noreferrer" className={policyLinkClass}>
              {tPolicy('returnPolicy')}
            </Link>
            {', '}
            <Link href={`/${locale}/policies/refunds`} target="_blank" rel="noopener noreferrer" className={policyLinkClass}>
              {tPolicy('refundPolicy')}
            </Link>
            {' & '}
            <Link href={`/${locale}/policies/shipping`} target="_blank" rel="noopener noreferrer" className={policyLinkClass}>
              {tPolicy('shippingPolicy')}
            </Link>
            .
          </span>
        </label>
        {!policiesAgreed && !compact && (
          <p className="mt-1.5 pl-6 text-[11px] font-medium text-amber-700">
            Required before placing your order.
          </p>
        )}
      </div>
    );
  };

  /* Order summary content - shared between mobile accordion and desktop sidebar */
  function renderSummaryContent() {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-lg sm:p-5">
        <h2 className="text-base font-semibold text-foreground sm:text-lg">{t('orderSummary')}</h2>

        <ul className="max-h-48 space-y-2 overflow-y-auto sm:max-h-64 sm:space-y-3">
          {activeCart?.items?.map((item) => (
            <li key={item.id} className="flex gap-3 text-sm">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted sm:h-14 sm:w-14">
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
                <p className="line-clamp-2 font-medium text-foreground">{item.title}</p>
                {item.variantLabel ? (
                  <p className="text-xs text-muted-foreground">{item.variantLabel}</p>
                ) : null}
                <p className="text-muted-foreground">
                  {tc('taka')}
                  {item.unitPrice.toLocaleString()} × {item.quantity}
                </p>
              </div>
              <p className="shrink-0 font-semibold text-foreground">
                {tc('taka')}
                {item.lineTotal.toLocaleString()}
              </p>
            </li>
          ))}
        </ul>

        <div className="space-y-1.5 border-t border-border pt-3 text-xs sm:space-y-2 sm:pt-4 sm:text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>{locale === 'bn' ? 'পণ্যের মূল্য' : 'Product subtotal'}</span>
            <span className="font-medium text-foreground">
              {tc('taka')}
              {(activeCart?.subtotal ?? 0).toLocaleString()}
            </span>
          </div>
          {totalsPreview && totalsPreview.discount > 0 && (
            <div className="flex justify-between text-emerald-600">
              <span>{t('lineCoupon')}</span>
              <span>
                −{tc('taka')}
                {totalsPreview.discount.toLocaleString()}
              </span>
            </div>
          )}
          {showVatOnCheckout && (totalsPreview?.gst ?? 0) > 0 && totalsPreview?.vatInclusive && (
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                {locale === 'bn'
                  ? `মূল্যের মধ্যে ভ্যাট অন্তর্ভুক্ত (${formatVatPercent(totalsPreview.vatRate)}%)`
                  : `Includes VAT (${formatVatPercent(totalsPreview.vatRate)}%)`}
              </span>
              <span>
                {tc('taka')}
                {(totalsPreview?.gst ?? 0).toLocaleString()}
              </span>
            </div>
          )}
          {(totalsPreview?.gst ?? 0) > 0 && !totalsPreview?.vatInclusive && (
            <div className="flex justify-between text-muted-foreground">
              <span>
                {t('lineVat')} ({formatVatPercent(totalsPreview?.vatRate ?? liveVatRate)}%)
              </span>
              <span className="font-medium text-foreground">
                +{tc('taka')}
                {(totalsPreview?.gst ?? 0).toLocaleString()}
              </span>
            </div>
          )}
          {showVatOnCheckout && (totalsPreview?.gst ?? 0) === 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>{t('lineVat')}</span>
              <span className="font-medium text-emerald-600">{t('vatWaived')}</span>
            </div>
          )}
          {appliedObPoints && (
            <div className="flex justify-between text-primary">
              <span>{t('lineObPoints')}</span>
              <span>
                −{tc('taka')}
                {appliedObPoints.bdtDiscount.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between text-muted-foreground">
            <span>{t('lineShipping')}</span>
            <span className="font-medium text-foreground">
              {courierQuoteLoading && displayShippingFee > 0 ? (
                <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Verifying delivery…</span>
              ) : displayShippingFee === 0 ? (
                <span className="text-emerald-600">{t('freeShipping')}</span>
              ) : (
                `${tc('taka')}${displayShippingFee.toLocaleString()}`
              )}
            </span>
          </div>
          {courierLabel ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                {courierLabel}
              </span>
              {courierEta ? <span>Est. {courierEta}</span> : null}
            </div>
          ) : null}
          {(() => {
            const subtotal = Number(activeCart?.subtotal ?? 0);
            const threshold = checkoutMeta.freeFeesThreshold;
            const retailOk = activeCart?.retailQuantityOrder !== false;
            if (!retailOk || displayShippingFee === 0 || subtotal >= threshold) return null;
            const remaining = Math.max(0, threshold - subtotal);
            return (
              <p className="rounded-lg bg-primary/5 px-2 py-1.5 text-xs text-foreground">
                {t('freeShipThresholdHint', {
                  amount: remaining.toLocaleString(),
                  threshold: threshold.toLocaleString(),
                })}
              </p>
            );
          })()}
          {courierQuoteError ? (
            <p className="text-xs text-amber-600">{courierQuoteError}</p>
          ) : null}
          {paymentMethod === 'cod' ? (
            <p className="rounded-lg bg-emerald-500/10 px-2 py-1.5 text-xs text-foreground">
              {t('payLaterSub')}
            </p>
          ) : null}
          {savingsLine > 0 && (
            <div className="flex justify-between rounded-lg bg-emerald-500/10 px-2 py-1.5 text-emerald-800">
              <span className="font-medium">{t('lineSavings')}</span>
              <span className="font-bold">
                {tc('taka')}
                {savingsLine.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-foreground sm:pt-3 sm:text-base">
            <span>{t('totalDue')}</span>
            <span className="text-primary">
              {tc('taka')}
              {orderTotal.toLocaleString()}
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">{t('deliveryEstimate')}</p>
        <div className="rounded-xl border border-border bg-muted/30 p-2.5 text-xs text-muted-foreground sm:p-3 sm:text-sm">
          <p>{tExtra('orderProtectionNote')}</p>
          <p className="mt-1 sm:mt-2">{tExtra('deliveryInstruction')}</p>
        </div>

        <div className="border-t border-border pt-3 sm:pt-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:mb-2">{t('couponBox')}</p>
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
              placeholder={t('couponPlaceholder')}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm uppercase"
            />
            <button
              type="button"
              disabled={!couponInput.trim() || couponMutation.isPending}
              onClick={() => couponMutation.mutate(couponInput.trim())}
              className="shrink-0 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50 sm:px-4"
            >
              {couponMutation.isPending ? '…' : t('applyCoupon')}
            </button>
          </div>
          {couponError ? (
            <p className="mt-1.5 text-xs font-medium text-destructive">{couponError}</p>
          ) : null}
          {appliedCoupon && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs">
              <span className="font-semibold text-emerald-800">
                {appliedCoupon.minOrder && (activeCart?.subtotal ?? 0) < appliedCoupon.minOrder
                  ? `${appliedCoupon.code} requires min order ${tc('taka')}${appliedCoupon.minOrder.toLocaleString()}`
                  : appliedCoupon.type === 'free_shipping'
                    ? `✓ ${appliedCoupon.code} applied (Free Shipping)`
                    : appliedCoupon.type === 'free_fees'
                      ? `✓ ${appliedCoupon.code} applied (All Fees Waived)`
                      : appliedCoupon.type === 'free_vat'
                        ? `✓ ${appliedCoupon.code} applied (VAT Waived)`
                        : `✓ ${appliedCoupon.code} applied${totalsPreview && totalsPreview.discount > 0 ? ` (−${tc('taka')}${totalsPreview.discount.toLocaleString()})` : ''}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponError('');
                }}
                className="shrink-0 font-medium text-destructive hover:underline"
              >
                {t('removeCoupon')}
              </button>
            </div>
          )}
        </div>

        {payRetry && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="font-medium text-amber-900 dark:text-amber-100">{t('paymentRetryTitle')}</p>
            <button
              type="button"
              className="mt-2 text-primary underline"
              disabled={retryingPayment}
              onClick={retryExistingPayment}
            >
              {retryingPayment ? t('paymentRetrying') : t('paymentRetryCta')}
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <p className="font-medium text-destructive">{error}</p>
            {(error.includes('not configured') || error.includes('COD')) && (
              <button
                type="button"
                onClick={() => { setError(''); setPaymentMethod('cod'); }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Switch to Cash on Delivery instead
              </button>
            )}
          </div>
        )}

        {renderPolicyAgreement()}

        {/* Desktop place order button */}
        <button
          type="button"
          disabled={
            payRetry
              ? retryingPayment
              : (
            !paymentMethod ||
            !selectedAddressId ||
            !policiesAgreed ||
            placeMutation.isPending ||
            addrLoading ||
            (paymentMethod === 'cod' && !codOk)
              )
          }
          onClick={() => (payRetry ? void retryExistingPayment() : placeMutation.mutate())}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-bold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50 min-h-[52px] sm:mt-4 sm:py-4 sm:text-lg ob-btn-brand-orange"
        >
          {placeMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
          {placeMutation.isPending ? tExtra('placingOrder') : (
            <>
              {checkoutCtaVariant === 'B' ? 'Pay securely' : t('placeOrder')}
              <span className="mx-1">·</span>
              {tc('taka')}{orderTotal.toLocaleString()}
            </>
          )}
        </button>
      </div>
    );
  }

  const toggleStep = (step: string) => {
    setOpenSteps((prev) => {
      const next = new Set(prev);
      next.has(step) ? next.delete(step) : next.add(step);
      return next;
    });
  };

  /* Step header component for mobile */
  function StepHeader({ step, icon: Icon, title, isOpen, onClick, isComplete }: { step: string; icon: any; title: string; isOpen: boolean; onClick: () => void; isComplete?: boolean }) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors sm:hidden',
          isOpen ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'
        )}
      >
        <div className="flex items-center gap-3">
          <div className={cn('flex h-8 w-8 items-center justify-center rounded-lg', isComplete ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
            <Icon className="h-4 w-4" />
          </div>
          <span className={cn('font-semibold', isComplete && 'text-primary')}>{title}</span>
        </div>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
      </button>
    );
  }

  return (
    <>
    {sslGatewayUrl && (
      <SslCommerzPopup
        gatewayUrl={sslGatewayUrl}
        sessionkey={sslSessionKey || undefined}
        onComplete={handleSslComplete}
        onClose={handleSslClose}
      />
    )}
    <div className="container-tight pb-44 pt-3 sm:py-6 lg:py-10">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-3 sm:mb-5 sm:gap-3 sm:pb-4">
        <div>
          <p className="text-xs font-medium text-primary sm:text-sm">{t('checkoutBadge')}</p>
          <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl md:text-2xl">{t('title')}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground sm:gap-4">
          <span className="inline-flex items-center gap-1">
            <Truck className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> {t('trustShipping')}
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> {t('trustSecure')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Main content - steps on mobile */}
        <div className="space-y-3 lg:col-span-7 lg:space-y-5">

          {/* STEP 1: Address */}
          <StepHeader step="address" icon={MapPin} title={t('shippingAddress')} isOpen={openSteps.has('address')} onClick={() => toggleStep('address')} isComplete={!!selectedAddressId} />
          <div className={cn('overflow-hidden transition-all', openSteps.has('address') ? 'block' : 'hidden sm:block')}>
            <AddressCheckoutSection
              addresses={addresses}
              selectedId={selectedAddressId}
              onSelect={(id) => { setSelectedAddressId(id); setOpenSteps((s) => { const n = new Set(s); n.add('payment'); return n; }); }}
            />
          </div>

          {/* STEP 2: Payment */}
          <StepHeader step="payment" icon={CreditCard} title={t('paymentMethod')} isOpen={openSteps.has('payment')} onClick={() => toggleStep('payment')} isComplete={!!paymentMethod} />
          <div className={cn('overflow-hidden transition-all', openSteps.has('payment') ? 'block' : 'hidden sm:block')}>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-base font-semibold text-foreground sm:text-lg">{t('paymentMethod')}</h2>
              <p className="mb-3 text-xs text-muted-foreground sm:mb-4 sm:text-sm">{tExtra('paymentInstruction')}</p>
              <PaymentMethodSelector orderTotal={orderTotal} selected={paymentMethod} onSelect={setPaymentMethod} />
              {!codOk && paymentMethod === 'cod' && (
                <p className="mt-2 text-xs text-amber-600 dark:text-amber-400 sm:text-sm">{t('codBlockedHint')}</p>
              )}
            </div>
          </div>

          {/* STEP 3: Summary (mobile accordion) */}
          <StepHeader step="summary" icon={ShoppingBag} title={t('orderSummary')} isOpen={openSteps.has('summary')} onClick={() => toggleStep('summary')} />
          <div className={cn('lg:hidden', openSteps.has('summary') ? 'block' : 'hidden')}>
            {renderSummaryContent()}
          </div>

          <CheckoutObPointsPanel />

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="mb-2 text-base font-semibold text-foreground sm:mb-3 sm:text-lg">{t('notes')}</h2>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 sm:px-4 sm:py-3"
              placeholder={t('notesPlaceholder')}
            />
          </div>

          <CheckoutCouponSlider
            appliedCode={appliedCoupon?.code}
            onPickCode={(code) => {
              setCouponInput(code);
              setCouponError('');
              setError('');
              couponMutation.mutate(code);
            }}
          />

          <CheckoutRecommendations />
        </div>

        {/* Desktop Summary sidebar */}
        <div className="hidden lg:col-span-5 lg:block">
          <div className="lg:sticky lg:top-20">
            {renderSummaryContent()}
          </div>
        </div>
      </div>
    </div>

    {/* ── Sticky mobile place order bar ── */}
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/95 px-4 pb-[env(safe-area-inset-bottom,0px)] pt-2 backdrop-blur-sm sm:hidden">
      {renderPolicyAgreement(true)}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">{t('totalDue')}</span>
          <span className="text-lg font-bold text-primary">
            {tc('taka')}{orderTotal.toLocaleString()}
          </span>
        </div>
        <button
          type="button"
          disabled={
            payRetry
              ? retryingPayment
              : (
            !paymentMethod ||
            !selectedAddressId ||
            !policiesAgreed ||
            placeMutation.isPending ||
            addrLoading ||
            (paymentMethod === 'cod' && !codOk)
              )
          }
          onClick={() => (payRetry ? void retryExistingPayment() : placeMutation.mutate())}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-soft transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 min-h-[52px] ob-btn-brand-orange"
        >
          {placeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {placeMutation.isPending
            ? tExtra('placingOrder')
            : checkoutCtaVariant === 'B'
              ? 'Pay securely'
              : t('placeOrder')}
        </button>
      </div>
    </div>
    </>
  );
}
