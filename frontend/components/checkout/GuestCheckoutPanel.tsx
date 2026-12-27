'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import {
  CheckCircle2,
  Gift,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  User,
} from 'lucide-react';
import PathaoVerifiedAddressForm, { type PathaoAddressValue } from '@/components/address/PathaoVerifiedAddressForm';
import PaymentMethodSelector from '@/components/checkout/PaymentMethodSelector';
import CheckoutCouponSlider from '@/components/checkout/CheckoutCouponSlider';
import SslCommerzPopup from '@/components/checkout/SslCommerzPopup';
import { deliveryApi, ordersApi, storefrontApi } from '@/lib/api';
import { normalizeSslGatewayUrl } from '@/lib/sslGatewayUrl';
import { previewOrderTotals, checkoutMeta, formatVatPercent } from '@/lib/checkoutTotals';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { COD_LIMIT, isCodAllowed } from '@/lib/pricing';
import { getMediaUrl } from '@/lib/mediaUrl';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import { useShopRouter } from '@/lib/shopNavigation';
import { rememberGuestOrderAccess } from '@/lib/guestOrder';
import { cartItemsToGa4, trackGa4BeginCheckout, trackGa4Purchase } from '@/lib/ga4';
import { cartItemsToMeta, getMetaBrowserCookies, trackMetaInitiateCheckout, trackMetaPurchase } from '@/lib/metaPixel';
import type { CartSummary } from '@/types';

const emptyAddress: PathaoAddressValue = {
  label: 'Guest',
  line1: '',
  line2: '',
  city: '',
  district: '',
  area: '',
  postalCode: '',
  isDefault: false,
  pathaoCityId: null,
  pathaoZoneId: null,
  pathaoAreaId: null,
};

type Props = {
  cart: CartSummary;
  onBackToLogin?: () => void;
};

export default function GuestCheckoutPanel({ cart }: Props) {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const router = useShopRouter();
  const clearCart = useCartStore((s) => s.clearCart);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const setAppliedCoupon = useCartStore((s) => s.setAppliedCoupon);
  const setLoginDialogOpen = useUIStore((s) => s.setLoginDialogOpen);
  const { settings } = useStorefrontSettings();
  const liveVatRate = settings.taxPolicy?.vatRate ?? checkoutMeta.gstRate;
  const livePriceInclusive = settings.taxPolicy?.priceInclusive ?? true;
  const showVatOnCheckout = Boolean(settings.taxPolicy?.showVatOnCheckout);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState<PathaoAddressValue>(emptyAddress);
  const [pathaoNames, setPathaoNames] = useState({ city: '', zone: '', area: '' });
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [courierShippingFee, setCourierShippingFee] = useState<number | null>(null);
  const [courierLabel, setCourierLabel] = useState<string>('');
  const [courierEta, setCourierEta] = useState<string>('');
  const [courierQuoteLoading, setCourierQuoteLoading] = useState(false);
  const [sslGatewayUrl, setSslGatewayUrl] = useState<string | null>(null);
  const [sslOrderId, setSslOrderId] = useState<string | null>(null);
  const [sslGuestToken, setSslGuestToken] = useState<string | null>(null);

  const couponMutation = useMutation({
    mutationFn: (code: string) =>
      storefrontApi
        .validateCoupon(code, cart.subtotal, { email: email.trim() || undefined, phone: phone.trim() || undefined })
        .then((r) => r.data as { coupon: { id: number; code: string; type: string; value: number; minOrder?: number } }),
    onSuccess: (data) => {
      setAppliedCoupon(data.coupon);
      setCouponInput('');
      setCouponError('');
      setError('');
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setCouponError(msg || (isBn ? 'প্রোমো কোডটি সঠিক নয়।' : 'Invalid promo code.'));
    },
  });

  const totalsPreview = useMemo(() => {
    const base = previewOrderTotals(cart.subtotal, appliedCoupon, 0, {
      retailQuantityOrder: cart.retailQuantityOrder,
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
  }, [cart.subtotal, cart.retailQuantityOrder, appliedCoupon, courierShippingFee, liveVatRate, livePriceInclusive]);

  const orderTotal = totalsPreview.total;
  const codOk = isCodAllowed(orderTotal);

  // Automatic Incomplete Order Capture as soon as visitor enters a valid 11-digit BD phone
  useEffect(() => {
    const digits = phone.replace(/\D/g, '');
    const norm = digits.startsWith('8801') ? digits.slice(2) : digits;
    if (!/^01\d{9}$/.test(norm) || !cart.items?.length) return;
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
    const timer = setTimeout(() => {
      fetch(`${apiBase}/api/checkout/incomplete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: norm,
          customerName: name.trim(),
          email: email.trim(),
          address: address.line1.trim(),
          district: address.district || pathaoNames.zone,
          thana: address.city || pathaoNames.city,
          source: 'storefront_guest',
          subtotal: cart.subtotal,
          items: cart.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId || undefined,
            title: i.title,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
          })),
        }),
      }).catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [phone, name, email, address.line1, address.district, address.city, pathaoNames.zone, pathaoNames.city, cart.items, cart.subtotal]);

  useEffect(() => {
    const value = orderTotal;
    const items = cart.items || [];
    trackGa4BeginCheckout({
      value,
      items: cartItemsToGa4(items),
    });
    trackMetaInitiateCheckout({
      value,
      items: cartItemsToMeta(
        items.map((i) => ({
          productId: i.productId,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
        })),
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const hasGeoIds = Boolean(address.pathaoCityId && address.pathaoZoneId);
    const hasTextGeo = Boolean((address.city || '').trim().length >= 3 && (address.district || '').trim().length >= 3);
    if (!hasGeoIds && !hasTextGeo) {
      setCourierShippingFee(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setCourierQuoteLoading(true);
      deliveryApi
        .pathaoQuoteGeo({
          pathaoCityId: address.pathaoCityId,
          pathaoZoneId: address.pathaoZoneId,
          city: address.city,
          district: address.district,
          itemCount: cart.itemCount ?? cart.items.length,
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
          if (!cancelled) {
            setCourierShippingFee(null);
            setCourierLabel('');
            setCourierEta('');
          }
        })
        .finally(() => {
          if (!cancelled) setCourierQuoteLoading(false);
        });
    }, hasGeoIds ? 0 : 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address.pathaoCityId, address.pathaoZoneId, address.city, address.district, cart.itemCount, cart.items.length]);

  const placeMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !phone.trim()) {
        throw new Error(
          isBn ? 'দয়া করে আপনার নাম এবং মোবাইল নম্বর লিখুন।' : 'Please enter your full name and phone number.',
        );
      }
      const trimmedEmail = email.trim();
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        throw new Error(
          isBn ? 'সঠিক ইমেইল লিখুন অথবা খালি রাখুন।' : 'Please enter a valid email address or leave it blank.',
        );
      }
      const resolvedCity = (address.city || pathaoNames.city || '').trim();
      const resolvedDistrict = (address.district || pathaoNames.zone || '').trim();
      if (!address.line1.trim() || !resolvedCity || !resolvedDistrict) {
        throw new Error(
          isBn
            ? 'দয়া করে সম্পূর্ণ ঠিকানা, জেলা ও শহর/থানা নির্বাচন করুন।'
            : 'Please enter your Full Address, District, and City / Thana.',
        );
      }
      if (paymentMethod === 'cod' && orderTotal > COD_LIMIT) {
        throw new Error(`COD is available for orders up to ৳${COD_LIMIT}.`);
      }

      const r = await ordersApi.placeGuest({
        name: name.trim(),
        email: trimmedEmail || undefined,
        phone: phone.trim(),
        paymentMethod,
        couponCode: appliedCoupon?.code || undefined,
        couponId: appliedCoupon?.id || undefined,
        policiesAgreed: true,
        notes: notes.trim() || undefined,
        ...getMetaBrowserCookies(),
        shippingAddress: {
          line1: address.line1.trim(),
          city: resolvedCity,
          district: resolvedDistrict,
          postalCode: address.postalCode.trim() || undefined,
          pathaoCityId: address.pathaoCityId || undefined,
          pathaoZoneId: address.pathaoZoneId || undefined,
          pathaoCityName: resolvedCity,
          pathaoZoneName: resolvedDistrict,
        },
        items: cart.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          variantId: i.variantId || undefined,
        })),
      });
      return r.data as {
        order: { id: string; orderNumber?: string };
        requiresPayment: boolean;
        redirectUrl?: string;
        guestEmail?: string;
        guestAccessToken?: string;
      };
    },
    onSuccess: (data) => {
      const { order, requiresPayment, guestAccessToken } = data;
      if (order?.id && guestAccessToken) {
        rememberGuestOrderAccess(order.id, guestAccessToken);
      }
      const tokenQs = guestAccessToken ? `&token=${encodeURIComponent(guestAccessToken)}` : '';
      const gatewayUrl = normalizeSslGatewayUrl(data);
      if (requiresPayment && paymentMethod === 'sslcommerz') {
        if (gatewayUrl) {
          setSslGatewayUrl(gatewayUrl);
          setSslOrderId(order.id);
          setSslGuestToken(guestAccessToken || null);
          return;
        }
        setError(t('paymentInitFailed'));
        return;
      }
      trackGa4Purchase({
        transactionId: order.id,
        value: orderTotal,
        items: cartItemsToGa4(cart.items || []),
        paymentType: paymentMethod || 'cod',
      });
      trackMetaPurchase({
        orderId: order.id,
        value: orderTotal,
        items: cartItemsToMeta(
          (cart.items || []).map((i) => ({
            productId: i.productId,
            unitPrice: i.unitPrice,
            quantity: i.quantity,
          })),
        ),
      });
      clearCart();
      router.push(
        `/${locale}/payment/complete?status=success&orderId=${order.id}&guest=1${tokenQs}`,
      );
    },
    onError: (e: unknown) => {
      const ax = e as { response?: { data?: { error?: string; errors?: string[] } }; message?: string };
      const fromList = ax.response?.data?.errors?.filter(Boolean).join(' ');
      setError(ax.response?.data?.error ?? fromList ?? ax.message ?? tc('error'));
    },
  });

  const handleSslClose = useCallback(() => {
    setSslGatewayUrl(null);
    setSslOrderId(null);
    setSslGuestToken(null);
  }, []);

  const handleSslComplete = useCallback(
    (result: 'success' | 'failed' | 'cancelled' | 'unknown') => {
      setSslGatewayUrl(null);
      if (result === 'success') {
        trackGa4Purchase({
          transactionId: sslOrderId || `guest_${Date.now()}`,
          value: orderTotal,
          items: cartItemsToGa4(cart.items || []),
          paymentType: 'sslcommerz',
        });
        if (sslOrderId) {
          trackMetaPurchase({
            orderId: sslOrderId,
            value: orderTotal,
            items: cartItemsToMeta(
              (cart.items || []).map((i) => ({
                productId: i.productId,
                unitPrice: i.unitPrice,
                quantity: i.quantity,
              })),
            ),
          });
        }
        clearCart();
        const tokenQs = sslGuestToken ? `&token=${encodeURIComponent(sslGuestToken)}` : '';
        router.push(
          sslOrderId
            ? `/${locale}/payment/complete?status=success&orderId=${sslOrderId}&guest=1${tokenQs}`
            : `/${locale}/payment/complete?status=success&guest=1`,
        );
      } else {
        setError(t('paymentReturnedFailed'));
      }
      setSslOrderId(null);
      setSslGuestToken(null);
    },
    [cart.items, clearCart, locale, orderTotal, router, sslGuestToken, sslOrderId, t],
  );

  const fieldCls =
    'min-h-[50px] w-full rounded-xl border-2 border-[#E7DCC8] bg-white px-4 py-3 text-[15px] font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#4B004B] focus:outline-none focus:ring-2 focus:ring-[#4B004B]/15';
  const labelTitle = 'flex items-center gap-1.5 text-sm font-extrabold text-[#2D1F36] sm:text-[15px]';
  const helperLine = 'mb-1.5 mt-0.5 block text-xs leading-relaxed text-[#6E5A7A]';

  return (
    <div
      className="relative min-h-screen overflow-hidden pb-32 pt-4 sm:pb-16 sm:pt-7"
      style={{
        background: 'linear-gradient(155deg, #FFFDF8 0%, #FFF1F7 38%, #FEF5E4 72%, #F7ECFF 100%)',
      }}
    >
      {/* Subtle Blooming Buy Butterfly Luxury Backdrop */}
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
          onComplete={handleSslComplete}
          onClose={handleSslClose}
        />
      )}

      <div className="container-tight relative z-10">
        {/* ═══ CHEERFUL COLORFUL SIGN-IN BENEFITS BANNER ═══ */}
        <div
          className="relative overflow-hidden rounded-[28px] p-5 text-white shadow-[0_22px_50px_-18px_rgba(131,2,131,0.42)] sm:p-6"
          style={{
            background: 'linear-gradient(120deg, #4B004B 0%, #830283 45%, #D9266E 80%, #F59E0B 100%)',
          }}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold tracking-wide text-[#FFF7D6] backdrop-blur-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/blooming-butterfly.png" alt="" className="h-4 w-4 object-contain" />
                <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" />
                {isBn ? 'ব্লুমিং বাই মেম্বার রিওয়ার্ডস · ফ্রি!' : 'Blooming Buy Member Perks · Free!'}
              </div>
              <h2 className="text-xl font-black leading-snug tracking-tight text-white sm:text-2xl">
                {isBn
                  ? 'সাইন ইন করলেই পাবেন ব্লুম পয়েন্ট ও দ্রুত চেকআউট!'
                  : 'Sign In & Unlock Bloom Points + 1-Tap Checkout!'}
              </h2>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1.5 text-xs font-extrabold text-white backdrop-blur-sm">
                  <Gift className="h-3.5 w-3.5 text-[#FDE047]" />
                  {isBn ? 'প্রতি অর্ডারে ক্যাশব্যাক পয়েন্ট' : 'Earn Bloom Points'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1.5 text-xs font-extrabold text-white backdrop-blur-sm">
                  <MapPin className="h-3.5 w-3.5 text-[#FDE047]" />
                  {isBn ? '১ ক্লিকে সেভড ঠিকানা' : '1-Tap Saved Address'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1.5 text-xs font-extrabold text-white backdrop-blur-sm">
                  <Package className="h-3.5 w-3.5 text-[#FDE047]" />
                  {isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'All Orders in 1 Place'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLoginDialogOpen(true)}
              className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-7 py-3 text-base font-black text-[#4B004B] shadow-xl transition hover:scale-[1.02] hover:bg-[#FFF9E6] active:scale-[0.98]"
            >
              <LogIn className="h-5 w-5 text-[#D9266E]" />
              {isBn ? 'সাইন ইন' : 'Sign In'}
            </button>
          </div>
        </div>

        {/* ═══ BIG PROMINENT "Or," DIVIDER ═══ */}
        <div className="my-5 flex items-center justify-center gap-4 sm:my-6">
          <div className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-transparent via-[#D9C4A1] to-[#830283]/40" />
          <span className="inline-flex items-center rounded-full border-2 border-[#E7D3B0] bg-white px-6 py-1.5 font-serif text-2xl font-black tracking-tight text-[#4B004B] shadow-sm sm:text-3xl">
            {isBn ? 'অথবা,' : 'Or,'}
          </span>
          <div className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-transparent via-[#D9C4A1] to-[#830283]/40" />
        </div>

        {/* ═══ EXPRESS GUEST CHECKOUT HEADER ═══ */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#EFE1C6] bg-white/90 px-5 py-4 shadow-sm backdrop-blur-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9266E]">
              {isBn ? 'দ্রুত গেস্ট অর্ডার · অ্যাকাউন্ট লাগবে না' : 'Fast Express Checkout · No Account Needed'}
            </p>
            <h1 className="mt-0.5 text-2xl font-black tracking-tight text-[#4B004B] sm:text-3xl">
              {isBn ? 'গেস্ট চেকআউট (১ মিনিটে অর্ডার)' : 'Guest Checkout'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800">
              <Truck className="h-4 w-4 text-emerald-600" />
              {isBn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-xs font-extrabold text-[#4B004B]">
              <ShieldCheck className="h-4 w-4 text-[#830283]" />
              {isBn ? '১০০% আসল পণ্য' : '100% Authentic'}
            </span>
          </div>
        </div>

        {error ? (
          <div className="mb-5 rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-3.5 text-sm font-bold text-rose-800 shadow-sm">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-7">
          {/* LEFT COLUMN — FORM STEPS */}
          <div className="space-y-5 lg:col-span-7">
            {/* STEP 1: CONTACT INFO */}
            <section className="rounded-[28px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
                  1
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">
                    {isBn ? 'আপনার নাম ও মোবাইল নম্বর' : 'Your Contact Details'}
                  </h2>
                  <p className="text-xs text-[#6E5A7A]">
                    {isBn ? 'ডেলিভারি নিশ্চিত করতে সঠিক তথ্য দিন' : 'So our Steadfast rider can reach you easily'}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className={labelTitle}>
                    <User className="h-4 w-4 text-[#830283]" />
                    {isBn ? 'পূর্ণ নাম' : 'Full Name'}
                    <span className="text-rose-600">*</span>
                  </span>
                  <span className={helperLine}>
                    {isBn
                      ? 'ডেলিভারি ম্যানের জন্য আপনার নাম লিখুন (যেমন: নুসরাত জাহান)'
                      : 'Recipient name for the delivery rider (e.g. Nusrat Jahan)'}
                  </span>
                  <input
                    className={fieldCls}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoComplete="name"
                    placeholder={isBn ? 'যেমন: নুসরাত জাহান' : 'e.g. Nusrat Jahan'}
                  />
                </label>

                <label className="block">
                  <span className={labelTitle}>
                    <Phone className="h-4 w-4 text-[#830283]" />
                    {isBn ? 'মোবাইল নম্বর' : 'Mobile Number'}
                    <span className="text-rose-600">*</span>
                  </span>
                  <span className={helperLine}>
                    {isBn
                      ? '১১ সংখ্যার সচল নম্বর দিন (যেমন: 01712345678)'
                      : '11-digit active BD number for delivery call (e.g. 01712345678)'}
                  </span>
                  <input
                    type="tel"
                    className={fieldCls}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    autoComplete="tel"
                    placeholder="01712345678"
                  />
                </label>

                <label className="block">
                  <span className={labelTitle}>
                    <Mail className="h-4 w-4 text-[#830283]" />
                    {isBn ? 'ইমেইল' : 'Email'}
                    <span className="rounded-full bg-[#F5EEDF] px-2 py-0.5 text-[11px] font-bold text-[#7C5A1E]">
                      {isBn ? 'ঐচ্ছিক' : 'Optional'}
                    </span>
                  </span>
                  <span className={helperLine}>
                    {isBn
                      ? 'ইমেইলে ইনভয়েস চাইলে দিন — না দিলেও চলবে (যেমন: nusrat@gmail.com)'
                      : 'Optional — only if you want email invoice (e.g. nusrat@gmail.com)'}
                  </span>
                  <input
                    type="email"
                    className={fieldCls}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder={isBn ? 'nusrat@gmail.com (ঐচ্ছিক)' : 'nusrat@gmail.com (Optional)'}
                  />
                </label>
              </div>
            </section>

            {/* STEP 2: SHIPPING ADDRESS */}
            <section className="rounded-[28px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
                  2
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">
                    {isBn ? 'ডেলিভারি ঠিকানা' : t('shippingAddress')}
                  </h2>
                  <p className="text-xs text-[#6E5A7A]">
                    {isBn
                      ? 'জেলা ও শহর/থানা বাছুন — Steadfast ডেলিভারি চার্জ অটো দেখাবে'
                      : 'Select District & City — Steadfast delivery fee calculates automatically'}
                  </p>
                </div>
              </div>
              <PathaoVerifiedAddressForm
                value={address}
                onChange={setAddress}
                onResolvedNames={(names) =>
                  setPathaoNames((prev) => ({
                    city: names.cityName ?? prev.city,
                    zone: names.zoneName ?? prev.zone,
                    area: names.areaName ?? prev.area,
                  }))
                }
                hideDefaultToggle
                hideLabelField
              />
            </section>

            {/* STEP 3: PAYMENT, ORDER NOTES & PROMO CODE */}
            <section className="rounded-[28px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
                  3
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">
                    {isBn ? 'পেমেন্ট, নোট ও প্রোমো কোড' : 'Payment, Order Notes & Promo Code'}
                  </h2>
                  <p className="text-xs text-[#6E5A7A]">
                    {isBn ? 'পণ্য হাতে পেয়ে নিশ্চিন্তে ক্যাশ পেমেন্ট করুন' : 'Pay cash safely after checking your parcel'}
                  </p>
                </div>
              </div>

              <PaymentMethodSelector
                orderTotal={orderTotal}
                selected={paymentMethod}
                onSelect={setPaymentMethod}
              />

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
                  className={`${fieldCls} min-h-[82px] resize-none`}
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isBn ? 'যেমন: বিকেল ৫টার পর ডেলিভারি দিন (ঐচ্ছিক)' : 'e.g. Call before arriving, deliver after 5 PM (Optional)'}
                />
              </label>

              {/* Promo Code — placed right below Order Notes (Optional) */}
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
                      setCouponError('');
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
                      {appliedCoupon.type === 'free_shipping'
                        ? `${appliedCoupon.code} (${isBn ? 'ফ্রি ডেলিভারি' : 'Free Shipping'})`
                        : appliedCoupon.type === 'free_fees'
                          ? `${appliedCoupon.code} (${isBn ? 'সব ফি মওকুফ' : 'All Fees Waived'})`
                          : appliedCoupon.type === 'free_vat'
                            ? `${appliedCoupon.code} (${isBn ? 'ভ্যাট মওকুফ' : 'VAT Waived'})`
                            : `${appliedCoupon.code}${totalsPreview.discount > 0 ? ` (−${tc('taka')}${totalsPreview.discount.toLocaleString()})` : ''}`}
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
                couponMutation.mutate(code);
              }}
            />
          </div>

          {/* RIGHT COLUMN — HIGH-COMMERCIAL ORDER SUMMARY (NO PROMO CODE INPUT HERE) */}
          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-[28px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_24px_60px_-20px_rgba(75,0,75,0.20)] sm:p-6 lg:sticky lg:top-24">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#F0E6D2] pb-3">
                <h2 className="flex items-center gap-2 text-lg font-black text-[#4B004B] sm:text-xl">
                  <ShoppingBag className="h-5 w-5 text-[#D9266E]" />
                  {t('orderSummary')}
                </h2>
                <span className="rounded-full bg-[#FAF5FF] px-3 py-1 text-xs font-extrabold text-[#4B004B] border border-[#E9D5FF]">
                  {cart.itemCount ?? cart.items.length} {isBn ? 'টি পণ্য' : 'items'}
                </span>
              </div>

              <ul className="mb-4 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {cart.items.map((item) => (
                  <li
                    key={`${item.productId}-${item.variantId || ''}`}
                    className="flex items-center gap-3 rounded-2xl border border-[#F3EAE0] bg-[#FAF8F4]/70 p-2.5 text-sm"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white border border-[#EFE3CE]">
                      {item.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={getMediaUrl(item.image)} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Package className="m-auto mt-4 h-5 w-5 text-muted-foreground/40" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-bold text-[#1E1326]">{item.title}</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#6E5A7A]">
                        {tc('taka')}
                        {item.unitPrice.toLocaleString()} × {item.quantity}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-black text-[#4B004B]">
                      {tc('taka')}
                      {(item.unitPrice * item.quantity).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="space-y-2 border-t border-[#F0E6D2] pt-4 text-sm">
                <div className="flex justify-between text-[#5A4766]">
                  <span className="font-semibold">{isBn ? 'পণ্যের মূল্য' : 'Product subtotal'}</span>
                  <span className="font-bold text-[#1E1326]">
                    {tc('taka')}
                    {cart.subtotal.toLocaleString()}
                  </span>
                </div>
                {totalsPreview.discount > 0 && (
                  <div className="flex justify-between rounded-xl bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700">
                    <span>
                      {t('lineCoupon')} {appliedCoupon?.code ? `(${appliedCoupon.code})` : ''}
                    </span>
                    <span>
                      −{tc('taka')}
                      {totalsPreview.discount.toLocaleString()}
                    </span>
                  </div>
                )}
                {showVatOnCheckout && (totalsPreview.gst ?? 0) > 0 && totalsPreview.vatInclusive && (
                  <div className="flex justify-between text-xs text-[#6E5A7A]">
                    <span>
                      {isBn
                        ? `মূল্যের মধ্যে ভ্যাট অন্তর্ভুক্ত (${formatVatPercent(totalsPreview.vatRate)}%)`
                        : `Includes VAT (${formatVatPercent(totalsPreview.vatRate)}%)`}
                    </span>
                    <span>
                      {tc('taka')}
                      {(totalsPreview.gst ?? 0).toLocaleString()}
                    </span>
                  </div>
                )}
                {(totalsPreview.gst ?? 0) > 0 && !totalsPreview.vatInclusive && (
                  <div className="flex justify-between text-[#5A4766]">
                    <span>
                      {t('lineVat')} ({formatVatPercent(totalsPreview.vatRate)}%)
                    </span>
                    <span className="font-bold text-[#1E1326]">
                      +{tc('taka')}
                      {(totalsPreview.gst ?? 0).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#5A4766]">
                  <span className="font-semibold">{t('lineShipping')}</span>
                  <span className="font-bold text-[#1E1326]">
                    {courierQuoteLoading && (totalsPreview.shippingFee ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {isBn ? 'যাচাই হচ্ছে…' : 'Calculating…'}
                      </span>
                    ) : (totalsPreview.shippingFee ?? 0) === 0 ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                        {t('freeShipping')}
                      </span>
                    ) : (
                      `${tc('taka')}${(totalsPreview.shippingFee ?? 0).toLocaleString()}`
                    )}
                  </span>
                </div>

                {courierLabel ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-bold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="h-4 w-4 text-emerald-600" />
                      {courierLabel}
                    </span>
                    {courierEta ? <span>{isBn ? `সম্ভাব্য ${courierEta}` : `Est. ${courierEta}`}</span> : null}
                  </div>
                ) : null}

                {(() => {
                  const subtotal = Number(cart.subtotal ?? 0);
                  const threshold = checkoutMeta.freeFeesThreshold;
                  const retailOk = cart.retailQuantityOrder !== false;
                  if (!retailOk || (totalsPreview.shippingFee ?? 0) === 0 || subtotal >= threshold) return null;
                  const remaining = Math.max(0, threshold - subtotal);
                  return (
                    <p className="rounded-xl bg-[#FAF5FF] px-3 py-2 text-xs font-semibold text-[#4B004B] border border-[#E9D5FF]">
                      {t('freeShipThresholdHint', {
                        amount: remaining.toLocaleString(),
                        threshold: threshold.toLocaleString(),
                      })}
                    </p>
                  );
                })()}

                <div className="mt-3 flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#FAF5FF] via-[#FFF4F8] to-[#FFFBEB] px-4 py-3.5 border border-[#EFE1C6]">
                  <span className="text-base font-black text-[#4B004B]">{t('totalDue')}</span>
                  <span className="text-2xl font-black text-[#D9266E]">
                    {tc('taka')}
                    {orderTotal.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={placeMutation.isPending || (paymentMethod === 'cod' && !codOk)}
                onClick={() => placeMutation.mutate()}
                className="mt-5 flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-4 text-base font-black text-white shadow-[0_14px_34px_-10px_rgba(217,38,110,0.65)] transition hover:scale-[1.01] hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg"
                style={{
                  background: 'linear-gradient(90deg, #4B004B 0%, #830283 45%, #D9266E 100%)',
                }}
              >
                {placeMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Truck className="h-5 w-5" />
                )}
                {placeMutation.isPending
                  ? isBn ? 'অর্ডার কনফার্ম হচ্ছে…' : 'Confirming Order…'
                  : isBn
                    ? `অর্ডার কনফার্ম করুন · ${tc('taka')}${orderTotal.toLocaleString()}`
                    : `Confirm Order · ${tc('taka')}${orderTotal.toLocaleString()}`}
              </button>

              <p className="mt-3 text-center text-xs font-semibold text-[#6E5A7A]">
                ✓ {isBn ? 'হাতে পণ্য পেয়ে দেখে তারপর ক্যাশ পেমেন্ট করুন' : 'Inspect your parcel first · Pay cash on delivery'}
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Sticky Mobile Confirm Order Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#E9DCC5] bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-3 shadow-[0_-10px_30px_rgba(75,0,75,0.12)] backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wide text-[#6E5A7A]">
              {t('totalDue')}
            </span>
            <span className="text-xl font-black text-[#4B004B]">
              {tc('taka')}
              {orderTotal.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            disabled={placeMutation.isPending || (paymentMethod === 'cod' && !codOk)}
            onClick={() => placeMutation.mutate()}
            className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-black text-white shadow-lg active:scale-[0.98] disabled:opacity-50"
            style={{
              background: 'linear-gradient(90deg, #4B004B 0%, #830283 45%, #D9266E 100%)',
            }}
          >
            {placeMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Truck className="h-5 w-5" />}
            {placeMutation.isPending
              ? isBn ? 'কনফার্ম হচ্ছে…' : 'Placing…'
              : isBn ? 'অর্ডার কনফার্ম করুন' : 'Confirm Order'}
          </button>
        </div>
      </div>
    </div>
  );
}
