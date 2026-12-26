'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Package } from 'lucide-react';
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
  onBackToLogin: () => void;
};

export default function GuestCheckoutPanel({ cart, onBackToLogin }: Props) {
  const t = useTranslations('checkout');
  const tExtra = useTranslations('checkoutExtra');
  const tPolicy = useTranslations('policies');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useShopRouter();
  const clearCart = useCartStore((s) => s.clearCart);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const setAppliedCoupon = useCartStore((s) => s.setAppliedCoupon);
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
  const [policiesAgreed, setPoliciesAgreed] = useState(false);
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
      setCouponError(msg || 'Invalid coupon code.');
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
  const needsPolicyAgreement = Boolean(paymentMethod);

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
          address: [address.line1, address.line2].filter(Boolean).join(', '),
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
  }, [phone, name, email, address.line1, address.line2, address.district, address.city, pathaoNames.zone, pathaoNames.city, cart.items, cart.subtotal]);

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
    // Fire once on guest checkout mount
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
          area: address.area,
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
  }, [address.pathaoCityId, address.pathaoZoneId, address.city, address.district, address.area, cart.itemCount, cart.items.length]);

  const placeMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !email.trim() || !phone.trim()) {
        throw new Error('Please enter your name, email, and phone.');
      }
      const resolvedCity = (address.city || pathaoNames.city || '').trim();
      const resolvedDistrict = (address.district || pathaoNames.zone || '').trim();
      const resolvedArea = (address.area || pathaoNames.area || '').trim();
      if (!address.line1.trim() || !resolvedCity || !resolvedDistrict) {
        throw new Error('Please enter your street address, city, and district.');
      }
      if (!policiesAgreed) {
        throw new Error(tExtra('agreePoliciesRequired'));
      }
      if (paymentMethod === 'cod' && orderTotal > COD_LIMIT) {
        throw new Error(`COD is available for orders up to ৳${COD_LIMIT}.`);
      }

      const r = await ordersApi.placeGuest({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        paymentMethod,
        couponCode: appliedCoupon?.code || undefined,
        couponId: appliedCoupon?.id || undefined,
        policiesAgreed: true,
        notes: notes.trim() || undefined,
        ...getMetaBrowserCookies(),
        shippingAddress: {
          line1: address.line1.trim(),
          line2: address.line2?.trim() || undefined,
          city: resolvedCity,
          district: resolvedDistrict,
          postalCode: address.postalCode || undefined,
          pathaoCityId: address.pathaoCityId || undefined,
          pathaoZoneId: address.pathaoZoneId || undefined,
          pathaoAreaId: address.pathaoAreaId || undefined,
          pathaoCityName: resolvedCity,
          pathaoZoneName: resolvedDistrict,
          pathaoAreaName: resolvedArea || undefined,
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

  const policyLinkClass = 'font-medium text-foreground hover:text-primary hover:underline';

  return (
    <div className="container-tight pb-10 pt-3 sm:py-6 lg:py-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-3 sm:mb-5 sm:gap-3 sm:pb-4">
        <div>
          <p className="text-xs font-medium text-primary sm:text-sm">{t('checkoutBadge')}</p>
          <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl md:text-2xl">
            Checkout as guest
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            No account needed — create one later to unlock Bloom Points and more.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToLogin}
          className="text-sm font-medium text-primary hover:underline"
        >
          Sign in instead
        </button>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-100">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="space-y-3 lg:col-span-7 lg:space-y-5">
          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 text-base font-semibold text-foreground sm:text-lg">Contact</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-muted-foreground">Full name</span>
                <input
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Email</span>
                <input
                  type="email"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted-foreground">Phone</span>
                <input
                  type="tel"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  autoComplete="tel"
                  placeholder="01XXXXXXXXX"
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 text-base font-semibold text-foreground sm:text-lg">{t('shippingAddress')}</h2>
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
              labels={{
                addrLabel: t('addrLabel'),
                addrLine1: t('addrLine1'),
                addrLine2: t('addrLine2'),
                addrPostal: t('addrPostal'),
                addrDefault: t('addrDefault'),
                city: t('addrCity'),
                zone: t('addrDistrict'),
                area: t('addrArea'),
                citySelect: t('addrCitySelect'),
                zoneSelect: t('addrDistrictSelect'),
                areaSelect: t('addrAreaSelect'),
              }}
            />
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 text-base font-semibold text-foreground sm:text-lg">{t('paymentMethod')}</h2>
            <PaymentMethodSelector
              orderTotal={orderTotal}
              selected={paymentMethod}
              onSelect={setPaymentMethod}
            />
            {needsPolicyAgreement ? (
              <div className="mt-4 rounded-xl border border-border/60 bg-background p-3 text-xs text-muted-foreground">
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
                {!policiesAgreed && (
                  <p className="mt-1.5 pl-6 text-[11px] font-medium text-amber-700">
                    Required before placing your order.
                  </p>
                )}
              </div>
            ) : null}
            <label className="mt-4 block text-sm">
              <span className="mb-1 block text-muted-foreground">{t('notes')}</span>
              <textarea
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('notesPlaceholder')}
              />
            </label>
          </section>

          <CheckoutCouponSlider
            appliedCode={appliedCoupon?.code}
            onPickCode={(code) => {
              setCouponInput(code);
              setCouponError('');
              couponMutation.mutate(code);
            }}
          />
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5 lg:sticky lg:top-24">
            <h2 className="mb-3 text-base font-semibold text-foreground sm:text-lg">{t('orderSummary')}</h2>
            <ul className="mb-4 max-h-48 space-y-2 overflow-y-auto">
              {cart.items.map((item) => (
                <li key={`${item.productId}-${item.variantId || ''}`} className="flex gap-3 text-sm">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={getMediaUrl(item.image)} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Package className="m-auto mt-3 h-5 w-5 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium">{item.title}</p>
                    <p className="text-muted-foreground">
                      {tc('taka')}
                      {item.unitPrice.toLocaleString()} × {item.quantity}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-1.5 border-t border-border pt-3 text-xs sm:space-y-2 sm:pt-4 sm:text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>{locale === 'bn' ? 'পণ্যের মূল্য' : 'Product subtotal'}</span>
                <span className="font-medium text-foreground">
                  {tc('taka')}
                  {cart.subtotal.toLocaleString()}
                </span>
              </div>
              {totalsPreview.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t('lineCoupon')}</span>
                  <span>
                    −{tc('taka')}
                    {totalsPreview.discount.toLocaleString()}
                  </span>
                </div>
              )}
              {showVatOnCheckout && (totalsPreview.gst ?? 0) > 0 && totalsPreview.vatInclusive && (
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    {locale === 'bn'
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
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    {t('lineVat')} ({formatVatPercent(totalsPreview.vatRate)}%)
                  </span>
                  <span className="font-medium text-foreground">
                    +{tc('taka')}
                    {(totalsPreview.gst ?? 0).toLocaleString()}
                  </span>
                </div>
              )}
              {showVatOnCheckout && (totalsPreview.gst ?? 0) === 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('lineVat')}</span>
                  <span className="font-medium text-emerald-600">{t('vatWaived')}</span>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>{t('lineShipping')}</span>
                <span className="font-medium text-foreground">
                  {courierQuoteLoading && (totalsPreview.shippingFee ?? 0) > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> Verifying delivery…
                    </span>
                  ) : (totalsPreview.shippingFee ?? 0) === 0 ? (
                    <span className="text-emerald-600">{t('freeShipping')}</span>
                  ) : (
                    `${tc('taka')}${(totalsPreview.shippingFee ?? 0).toLocaleString()}`
                  )}
                </span>
              </div>
              {courierLabel ? (
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                  <span>✓ {courierLabel}</span>
                  {courierEta ? <span>Est. {courierEta}</span> : null}
                </div>
              ) : null}
              {(() => {
                const subtotal = Number(cart.subtotal ?? 0);
                const threshold = checkoutMeta.freeFeesThreshold;
                const retailOk = cart.retailQuantityOrder !== false;
                if (!retailOk || (totalsPreview.shippingFee ?? 0) === 0 || subtotal >= threshold) return null;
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
              {paymentMethod === 'cod' ? (
                <p className="rounded-lg bg-emerald-500/10 px-2 py-1.5 text-xs text-foreground">{t('payLaterSub')}</p>
              ) : null}
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-foreground sm:pt-3 sm:text-base">
                <span>{t('totalDue')}</span>
                <span className="text-primary">
                  {tc('taka')}
                  {orderTotal.toLocaleString()}
                </span>
              </div>
              <p className="pt-1 text-[11px] text-muted-foreground">
                Guest checkout does not earn or redeem Bloom Points.
              </p>
            </div>
            <div className="mt-4 border-t border-border pt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('couponBox')}
              </p>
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
                    {appliedCoupon.type === 'free_shipping'
                      ? `✓ ${appliedCoupon.code} applied (Free Shipping)`
                      : appliedCoupon.type === 'free_fees'
                        ? `✓ ${appliedCoupon.code} applied (All Fees Waived)`
                        : appliedCoupon.type === 'free_vat'
                          ? `✓ ${appliedCoupon.code} applied (VAT Waived)`
                          : `✓ ${appliedCoupon.code} applied${totalsPreview.discount > 0 ? ` (−${tc('taka')}${totalsPreview.discount.toLocaleString()})` : ''}`}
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
            <button
              type="button"
              disabled={placeMutation.isPending || !policiesAgreed || (paymentMethod === 'cod' && !codOk)}
              onClick={() => {
                setError('');
                placeMutation.mutate();
              }}
              className="mt-4 flex w-full min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ob-btn-brand-orange hover:brightness-105"
            >
              {placeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {t('placeOrder')} · {tc('taka')}{orderTotal.toLocaleString()}
            </button>
          </div>
        </aside>
      </div>

      {sslGatewayUrl ? (
        <SslCommerzPopup
          gatewayUrl={sslGatewayUrl}
          onClose={handleSslClose}
          onComplete={handleSslComplete}
        />
      ) : null}
    </div>
  );
}
