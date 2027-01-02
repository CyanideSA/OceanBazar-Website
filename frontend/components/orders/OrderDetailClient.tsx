'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Copy,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  User,
  AlertTriangle,
} from 'lucide-react';
import { ordersApi, authApi } from '@/lib/api';
import type { OrderDetail, OrderShipment, PaymentMethod, SavedAddress, ShipmentStatus } from '@/types';
import { cn } from '@/lib/utils';
import { getMediaUrl } from '@/lib/mediaUrl';
import {
  OrderTrackingTimeline,
  getFulfillmentTimelineIndex,
  type TrackingData,
} from '@/components/orders/OrderTrackingTimeline';
import { useAuthStore } from '@/stores/authStore';
import { connectSocket } from '@/lib/socket';
import { trackAbOutcome } from '@/lib/abTest';
import OrderReviewSurveyModal from '@/components/orders/OrderReviewSurveyModal';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

const CARRIER_LABELS: Record<string, string> = {
  pathao: 'Pathao Courier',
  steadfast: 'Steadfast Courier',
  redx: 'RedX',
  paperfly: 'Paperfly',
  sundarban: 'Sundarban Courier',
};

function carrierDisplay(raw: string) {
  const k = raw.trim().toLowerCase().replace(/\s+/g, '_');
  return CARRIER_LABELS[k] ?? raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function num(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

function isRealEmail(email: string | null | undefined): boolean {
  const e = String(email || '').trim().toLowerCase();
  return Boolean(
    e &&
      e.includes('@') &&
      !e.endsWith('@guest.bloomingbuy.shop') &&
      !e.endsWith('@noemail.bloomingbuy.internal')
  );
}

function parseOrder(raw: unknown): OrderDetail {
  const o = raw as Record<string, unknown>;
  const items = (Array.isArray(o.items) ? o.items : []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: Number(r.id),
      productId: String(r.productId),
      variantId: r.variantId != null ? String(r.variantId) : null,
      variantLabel: r.variantLabel != null ? String(r.variantLabel) : null,
      productTitle: String(r.productTitle ?? ''),
      productImage: r.productImage != null ? String(r.productImage) : null,
      unitPrice: num(r.unitPrice),
      quantity: Number(r.quantity ?? 1),
      lineTotal: num(r.lineTotal),
      discountPct: num(r.discountPct),
    };
  });
  const timeline = (Array.isArray(o.timeline) ? o.timeline : []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: Number(r.id),
      orderId: String(r.orderId),
      status: String(r.status ?? ''),
      note: r.note != null ? String(r.note) : null,
      actorType: String(r.actorType ?? ''),
      actorId: r.actorId != null ? String(r.actorId) : null,
      createdAt: String(r.createdAt ?? ''),
    };
  });
  const shipments = (Array.isArray(o.shipments) ? o.shipments : []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id),
      orderId: String(r.orderId),
      carrier: String(r.carrier ?? ''),
      trackingNumber: String(r.trackingNumber ?? '').trim(),
      status: (r.status || 'pending') as ShipmentStatus,
      estimatedDelivery: r.estimatedDelivery != null ? String(r.estimatedDelivery) : null,
      events: r.events ?? null,
      createdAt: String(r.createdAt ?? ''),
      updatedAt: String(r.updatedAt ?? ''),
    };
  });

  const addrRaw = o.shippingAddress;
  const shippingAddress: SavedAddress | null =
    addrRaw && typeof addrRaw === 'object' && !Array.isArray(addrRaw)
      ? (addrRaw as SavedAddress)
      : null;

  const rawCustomer = (o.customer || o.user) as Record<string, unknown> | null | undefined;
  const customer = rawCustomer
    ? {
        name: rawCustomer.name != null ? String(rawCustomer.name) : null,
        email: isRealEmail(rawCustomer.email as string) ? String(rawCustomer.email) : null,
        phone: rawCustomer.phone != null ? String(rawCustomer.phone) : null,
      }
    : null;

  return {
    id: String(o.id),
    orderNumber: String(o.orderNumber ?? ''),
    userId: String(o.userId ?? ''),
    status: String(o.status ?? 'pending').toLowerCase() as OrderDetail['status'],
    customerType: o.customerType as OrderDetail['customerType'],
    subtotal: num(o.subtotal),
    discount: num(o.discount),
    gst: num(o.gst),
    shippingFee: num(o.shippingFee),
    serviceFee: num(o.serviceFee),
    codFee: num(o.codFee),
    obPointsUsed: Number(o.obPointsUsed ?? 0),
    obDiscount: num(o.obDiscount),
    total: num(o.total),
    paymentMethod: o.paymentMethod as PaymentMethod,
    paymentStatus: String(o.paymentStatus ?? 'unpaid').toLowerCase() as OrderDetail['paymentStatus'],
    trackingNumber: o.trackingNumber != null ? String(o.trackingNumber).trim() || null : null,
    createdAt: String(o.createdAt ?? ''),
    items,
    timeline,
    shipments,
    shippingAddress,
    notes: o.notes != null ? String(o.notes) : null,
    updatedAt: String(o.updatedAt ?? o.createdAt ?? ''),
    couponCode: o.couponCode != null ? String(o.couponCode) : null,
    fulfillmentStatus: o.fulfillmentStatus != null ? String(o.fulfillmentStatus).toLowerCase() : null,
    onHold: Boolean(o.onHold),
    isBackorder: Boolean(o.isBackorder),
    taxIncluded: o.taxIncluded !== false,
    customer,
  };
}

const STATUS_BADGE: Record<string, string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-900',
  confirmed: 'border-sky-300 bg-sky-50 text-sky-900',
  processing: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  shipped: 'border-purple-300 bg-purple-50 text-purple-900',
  out_for_delivery: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-900',
  delivered: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  cancelled: 'border-rose-300 bg-rose-50 text-rose-900',
  returned: 'border-orange-300 bg-orange-50 text-orange-900',
};

const STATUS_LABEL_EN: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
};

const STATUS_LABEL_BN: Record<string, string> = {
  pending: 'অপেক্ষমান',
  confirmed: 'নিশ্চিত',
  processing: 'প্রস্তুত হচ্ছে',
  shipped: 'শিপড হয়েছে',
  out_for_delivery: 'ডেলিভারির পথে',
  delivered: 'ডেলিভারি সম্পন্ন',
  cancelled: 'বাতিল',
  returned: 'রিটার্নড',
};

const PAY_BADGE: Record<string, string> = {
  unpaid: 'border-amber-300 bg-amber-50 text-amber-900',
  paid: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  partial: 'border-sky-300 bg-sky-50 text-sky-900',
  refunded: 'border-slate-300 bg-slate-100 text-slate-700',
};

function OrderDetailClientInner({ orderId }: { orderId: string }) {
  const t = useTranslations('orders');
  const tCh = useTranslations('checkout');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const trackingRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const paymentFlag = searchParams.get('payment');
  const surveyFlag = searchParams.get('survey');
  const guestFlag = searchParams.get('guest') === '1';
  const guestToken = (searchParams.get('token') || '').trim();
  const { user } = useAuthStore();
  const isGuestMode = guestFlag && Boolean(guestToken);
  const [liveTrackingNote, setLiveTrackingNote] = useState<string | null>(null);
  const [surveyOpen, setSurveyOpen] = useState(false);

  const { data: order, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['order', orderId, isGuestMode ? guestToken : 'auth'],
    queryFn: async () => {
      if (isGuestMode) {
        const r = await ordersApi.getGuest(orderId, guestToken);
        return parseOrder((r.data as { order: unknown }).order);
      }
      try {
        const r = await ordersApi.get(orderId);
        return parseOrder((r.data as { order: unknown }).order);
      } catch (err: unknown) {
        const ax = err as { response?: { status?: number } };
        if (ax.response?.status === 401 || ax.response?.status === 404) {
          try {
            await authApi.refresh();
            const r2 = await ordersApi.get(orderId);
            return parseOrder((r2.data as { order: unknown }).order);
          } catch {
            /* fall through */
          }
        }
        throw err;
      }
    },
    retry: 1,
  });

  useEffect(() => {
    if (searchParams.get('tab') === 'tracking' && trackingRef.current && order) {
      const id = requestAnimationFrame(() => {
        trackingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [searchParams, order]);

  useEffect(() => {
    if (!order || paymentFlag !== 'success') return;
    void trackAbOutcome('payment_success', {
      value: order.total,
      idempotencyKey: order.id,
      metadata: { paymentMethod: order.paymentMethod },
    });
  }, [order, paymentFlag]);

  useEffect(() => {
    if (!order) return;
    if (order.status === 'delivered' && (surveyFlag === '1' || surveyFlag === 'true')) {
      setSurveyOpen(true);
    }
  }, [order, surveyFlag]);

  const cancelMut = useMutation({
    mutationFn: () => ordersApi.cancel(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  // Real-time live sync from Admin CRM & courier webhooks
  useEffect(() => {
    if (!user?.id) return;
    const socket = connectSocket();
    socket.emit('join:user', user.id);

    const handleDeliveryUpdate = (payload: {
      orderId?: string;
      orderNumber?: string;
      status?: string;
      courier?: string;
    }) => {
      const matches =
        payload?.orderId === orderId ||
        (order?.orderNumber && payload?.orderNumber === order.orderNumber);
      if (!matches) return;
      const st = (payload.status || '').replace(/_/g, ' ');
      setLiveTrackingNote(
        isBn
          ? `লাইভ আপডেট: ${STATUS_LABEL_BN[payload.status || ''] || st}`
          : `Live update: ${st}${payload.courier ? ` via ${payload.courier}` : ''}`
      );
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      window.setTimeout(() => setLiveTrackingNote(null), 9000);
    };

    socket.on('delivery:update', handleDeliveryUpdate);
    return () => {
      socket.off('delivery:update', handleDeliveryUpdate);
    };
  }, [user?.id, orderId, order?.orderNumber, queryClient, isBn]);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* ignore */
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-28 animate-pulse rounded-3xl bg-[#F3E9F4]" />
        <div className="h-56 animate-pulse rounded-3xl bg-[#F3E9F4]" />
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="h-64 animate-pulse rounded-3xl bg-[#F3E9F4] lg:col-span-3" />
          <div className="h-64 animate-pulse rounded-3xl bg-[#F3E9F4] lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-[#E6D3B3] bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#4B004B]/10 text-[#4B004B]">
            <Package className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[#2E0030]">
            {paymentFlag === 'success'
              ? isBn
                ? 'আপনার অর্ডার সফলভাবে গৃহীত হয়েছে!'
                : 'Your order has been received!'
              : t('notFound')}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#6E5C6E]">
            {paymentFlag === 'success'
              ? isBn
                ? 'এই অর্ডারটির সম্পূর্ণ বিস্তারিত দেখতে অনুগ্রহ করে সাইন ইন করুন অথবা অর্ডার ট্র্যাক পেজ ব্যবহার করুন।'
                : 'Sign in with the account that placed this order or use Track Order to view live details.'
              : isBn
                ? 'আমরা এই অর্ডারটি খুঁজে পাইনি। অনুগ্রহ করে আপনার অ্যাকাউন্টে লগইন করে পুনরায় চেষ্টা করুন।'
                : 'We could not load this order. Please sign in or retry below.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-full border border-[#E6D3B3] bg-[#FAF8F4] px-5 py-2.5 text-sm font-bold text-[#4B004B] hover:bg-[#F3EBF5]"
            >
              {isBn ? 'পুনরায় চেষ্টা করুন' : 'Retry'}
            </button>
            <Link
              href={`/${locale}/auth/login`}
              className="rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-6 py-2.5 text-sm font-bold text-white shadow-md"
            >
              {isBn ? 'সাইন ইন করুন' : 'Sign In'}
            </Link>
            <Link
              href={`/${locale}/account/orders`}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#830283] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('backToOrders')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const canCancel = order.status === 'pending' || order.status === 'confirmed';
  const dateLocale = isBn ? 'bn-BD' : 'en-US';
  const latestShipment = order.shipments?.[0] ?? null;
  const statusDisplay = isBn
    ? STATUS_LABEL_BN[order.status] ?? order.status
    : STATUS_LABEL_EN[order.status] ?? order.status;

  const invoiceHref = isGuestMode
    ? `/${locale}/account/orders/${orderId}/invoice?guest=1&token=${encodeURIComponent(guestToken)}`
    : `/${locale}/account/orders/${orderId}/invoice`;

  const trackingData: TrackingData = (() => {
    const idx = getFulfillmentTimelineIndex(order.status);
    const cancelled = order.status === 'cancelled' || order.status === 'returned';
    const timelineMap: Record<string, string> = {};
    for (const ev of order.timeline) {
      const k = String(ev.status || '').toLowerCase();
      if (!timelineMap[k]) timelineMap[k] = ev.createdAt;
    }
    const stepTimestamps = [
      timelineMap['pending'] ?? order.createdAt,
      timelineMap['processing'] ?? timelineMap['confirmed'] ?? null,
      timelineMap['shipped'] ?? null,
      timelineMap['out_for_delivery'] ?? null,
      timelineMap['delivered'] ?? null,
    ];
    const steps = [
      { label: 'Order Placed', completed: !cancelled || idx >= 0, current: !cancelled && idx === 0, occurredAt: stepTimestamps[0] },
      { label: 'Processing', completed: !cancelled && idx >= 1, current: !cancelled && idx === 1, occurredAt: stepTimestamps[1] },
      { label: 'Shipped', completed: !cancelled && idx >= 2, current: !cancelled && idx === 2, occurredAt: stepTimestamps[2] },
      { label: 'Out for Delivery', completed: !cancelled && idx >= 3, current: !cancelled && idx === 3, occurredAt: stepTimestamps[3] },
      { label: 'Delivered', completed: !cancelled && idx >= 4, current: !cancelled && idx === 4, occurredAt: stepTimestamps[4] },
    ];
    const events = order.timeline.map((ev) => ({
      at: ev.createdAt,
      message: ev.note ?? ev.status.replace(/_/g, ' '),
      status: ev.status,
    }));
    return {
      cancelled,
      currentStepIndex: cancelled ? -1 : Math.max(0, idx),
      steps,
      events,
      estimatedDelivery: latestShipment?.estimatedDelivery ?? null,
    };
  })();

  const payMethodText =
    String(order.paymentMethod || '').toLowerCase() === 'cod'
      ? isBn
        ? 'ক্যাশ অন ডেলিভারি (COD)'
        : 'Cash on Delivery (COD)'
      : (tCh as (k: string) => string)(order.paymentMethod);

  const payStatusText = (
    {
      unpaid: isBn ? 'অপরিশোধিত (হাতে পেয়ে দিন)' : 'Unpaid (Pay on Delivery)',
      paid: isBn ? 'পরিশোধিত' : 'Paid',
      partial: isBn ? 'আংশিক পরিশোধিত' : 'Partial',
      refunded: isBn ? 'রিফান্ড সম্পন্ন' : 'Refunded',
    } as Record<string, string>
  )[order.paymentStatus] ?? order.paymentStatus;

  return (
    <div className="min-h-screen bg-[#FAF8F4] pb-16 pt-4 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5 px-3 sm:space-y-6 sm:px-6 lg:px-8">
        {/* Back link */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href={isGuestMode ? `/${locale}` : `/${locale}/account/orders`}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#E6D3B3] bg-white px-4 py-1.5 text-xs font-bold text-[#4B004B] shadow-xs transition-all hover:border-[#830283] hover:bg-[#FAF5FF] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            {isGuestMode ? (isBn ? 'হোমপেজে ফিরুন' : 'Back to Store') : t('backToOrders')}
          </Link>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E6D3B3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#4B004B] shadow-xs transition-all hover:bg-[#FAF5FF]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 text-[#830283]', isFetching && 'animate-spin')} />
            {isBn ? 'আপডেট দেখুন' : 'Refresh'}
          </button>
        </div>

        {/* Live Socket Update Toast Banner */}
        {liveTrackingNote && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#D9266E]/30 bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-4 py-3 text-xs font-bold text-white shadow-md sm:text-sm">
            <Sparkles className="h-4 w-4 shrink-0 text-[#F6D68A]" />
            <span>{liveTrackingNote}</span>
          </div>
        )}

        {/* On-Hold notice if staff flagged */}
        {order.onHold && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-extrabold">
                {isBn ? 'আপনার অর্ডারটি সাময়িকভাবে হোল্ডে আছে' : 'Order Temporarily On Hold'}
              </p>
              <p className="mt-0.5 text-xs text-amber-900/80">
                {isBn
                  ? 'আমাদের টিম আপনার ঠিকানা বা অর্ডার নিশ্চিত করতে শীঘ্রই কল করবে।'
                  : 'Our support team is verifying delivery details and will reach out shortly.'}
              </p>
            </div>
          </div>
        )}

        {/* Delivered Survey / Bloom Points Reward Card */}
        {order.status === 'delivered' && (
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <p className="text-sm font-extrabold text-emerald-950">
                {isBn ? 'আপনার অভিজ্ঞতা শেয়ার করে ৫ ব্লুম পয়েন্ট জিতুন!' : 'Share your experience & earn 5 Bloom Points!'}
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {isBn
                  ? 'ছোট একটি রিভিউ দিন এবং পরবর্তী অর্ডারে ডিসকাউন্ট উপভোগ করুন।'
                  : 'Complete a quick order survey and review your items to earn rewards.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSurveyOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition-all hover:bg-emerald-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isBn ? 'রিভিউ ও সার্ভে দিন' : 'Open Survey & Reviews'}
            </button>
          </div>
        )}
        <OrderReviewSurveyModal orderId={orderId} open={surveyOpen} onClose={() => setSurveyOpen(false)} />

        {/* Premium Hero Order Header Card */}
        <div className="relative overflow-hidden rounded-[26px] border border-[#E6D3B3] bg-gradient-to-br from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-[0_22px_50px_-24px_rgba(75,0,75,0.6)] sm:p-7">
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-35 blur-2xl"
            style={{ background: 'radial-gradient(circle, #F6D68A 0%, transparent 70%)' }}
          />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {isBn ? 'ব্লুমিং বাই ভেরিফাইড অর্ডার' : 'Blooming Buy Confirmed Order'}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold shadow-xs',
                    STATUS_BADGE[order.status] ?? 'border-white/30 bg-white text-[#4B004B]'
                  )}
                >
                  {statusDisplay}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-xl font-black tracking-tight text-white sm:text-3xl">
                  #{order.orderNumber}
                </h1>
                <button
                  type="button"
                  onClick={() => copyText(order.orderNumber)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white/95 backdrop-blur-xs transition hover:bg-white/25"
                >
                  {copied === order.orderNumber ? <Check className="h-3 w-3 text-[#FDE68A]" /> : <Copy className="h-3 w-3" />}
                  {copied === order.orderNumber ? (isBn ? 'কপি হয়েছে' : 'Copied') : (isBn ? 'কপি' : 'Copy')}
                </button>
              </div>

              <p className="text-xs font-medium text-white/85 sm:text-sm">
                {t('placedOn')}{' '}
                {new Date(order.createdAt).toLocaleString(dateLocale, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                {' · '}
                <span className="font-bold text-[#FDE68A]">
                  {tc('taka')}
                  {order.total.toLocaleString()}
                </span>
              </p>
            </div>

            {/* Colorful High-Contrast Action Buttons (Invoice + Cancel) */}
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={invoiceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border-2 border-[#FDE68A] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-10px_rgba(255,107,53,0.75)] transition-all hover:scale-[1.02] hover:brightness-110 active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(110deg, #FF7A00 0%, #F43F5E 52%, #A21CAF 100%)',
                }}
              >
                <FileText className="h-4 w-4 text-[#FEF08A]" />
                {isBn ? 'রঙিন ইনভয়েস ডাউনলোড' : 'Download Invoice'}
              </Link>

              {canCancel && !isGuestMode && (
                <button
                  type="button"
                  disabled={cancelMut.isPending}
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.confirm(t('cancelConfirm'))) {
                      cancelMut.mutate();
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-rose-600/90 hover:border-rose-300 disabled:opacity-50"
                >
                  {cancelMut.isPending ? t('cancelling') : t('cancel')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3D Floating Ocean Wave & Delivery Boat Timeline (Featured at Top!) */}
        <section ref={trackingRef} className="scroll-mt-24">
          <OrderTrackingTimeline
            status={order.status}
            tracking={trackingData}
            estimatedDelivery={latestShipment?.estimatedDelivery ?? null}
          />
        </section>

        {/* Main 2-Column Synced Order Content */}
        <div className="grid gap-5 lg:grid-cols-5">
          {/* Left 3 Columns: Items + Customer & Delivery Details */}
          <section className="space-y-5 lg:col-span-3">
            {/* Order Items Card */}
            <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#2E0030] sm:text-lg">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white">
                    <Package className="h-4 w-4" />
                  </span>
                  {t('orderDetails')} ({order.items.length})
                </h2>
              </div>

              <ul className="divide-y divide-[#F2E6D0]">
                {order.items.map((line) => {
                  const thumb = line.productImage ? getMediaUrl(line.productImage) : null;
                  return (
                    <li key={line.id} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
                      <Link
                        href={`/${locale}/product/${line.productId}`}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#EFE2CE] bg-[#FAF8F4] sm:h-[4.5rem] sm:w-[4.5rem]"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={line.productTitle}
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#9A8B9A]">
                            <Package className="h-6 w-6" />
                          </div>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/${locale}/product/${line.productId}`}
                          className="line-clamp-2 text-sm font-bold text-[#2E0030] transition-colors hover:text-[#830283] hover:underline sm:text-base"
                        >
                          {line.productTitle}
                        </Link>
                        {line.variantLabel && (
                          <span className="mt-1 inline-block rounded-full bg-[#FAF5FF] border border-[#E6CFEA] px-2.5 py-0.5 text-[11px] font-bold text-[#830283]">
                            {line.variantLabel}
                          </span>
                        )}
                        <p className="mt-1 text-xs font-medium text-[#6E5C6E]">
                          {isBn ? 'পরিমাণ' : 'Qty'}: <strong className="text-[#2E0030]">{line.quantity}</strong> ×{' '}
                          {tc('taka')}
                          {line.unitPrice.toLocaleString()}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-extrabold text-[#4B004B] tabular-nums sm:text-base">
                          {tc('taka')}
                          {line.lineTotal.toLocaleString()}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Synced Customer Credentials & Shipping Address Card */}
            <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-[#2E0030] sm:text-lg">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#9A742A] to-[#D4AF37] text-white">
                  <MapPin className="h-4 w-4" />
                </span>
                {isBn ? 'গ্রাহক ও ডেলিভারি তথ্য' : 'Customer & Delivery Details'}
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Customer Credentials */}
                <div className="rounded-2xl border border-[#F0E3CC] bg-[#FAF8F4] p-4 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#9A742A]">
                    {isBn ? 'গ্রাহকের তথ্য' : 'Customer Contact'}
                  </p>
                  <p className="flex items-center gap-2 text-sm font-extrabold text-[#2E0030]">
                    <User className="h-4 w-4 text-[#830283]" />
                    {order.customer?.name || user?.name || (isBn ? 'সম্মানিত গ্রাহক' : 'Valued Customer')}
                  </p>
                  {order.customer?.phone && (
                    <p className="flex items-center gap-2 text-xs font-semibold text-[#4B004B]">
                      <Phone className="h-3.5 w-3.5 text-[#830283]" />
                      <span className="font-mono">{order.customer.phone}</span>
                    </p>
                  )}
                  {order.customer?.email && (
                    <p className="flex items-center gap-2 text-xs font-medium text-[#6E5C6E] break-all">
                      <Mail className="h-3.5 w-3.5 text-[#830283] shrink-0" />
                      {order.customer.email}
                    </p>
                  )}
                </div>

                {/* Delivery Address */}
                <div className="rounded-2xl border border-[#F0E3CC] bg-[#FAF8F4] p-4 space-y-1.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#9A742A]">
                    {t('shipTo')}
                  </p>
                  {order.shippingAddress ? (
                    <>
                      {order.shippingAddress.label && (
                        <p className="text-xs font-bold text-[#830283]">{order.shippingAddress.label}</p>
                      )}
                      <p className="text-sm font-bold text-[#2E0030]">
                        {order.shippingAddress.line1}
                        {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}
                      </p>
                      <p className="text-xs font-medium text-[#6E5C6E]">
                        {order.shippingAddress.city}, {order.shippingAddress.district}
                        {order.shippingAddress.postalCode ? ` — ${order.shippingAddress.postalCode}` : ''}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#6E5C6E]">{isBn ? 'ঠিকানা সংরক্ষিত নেই' : 'No shipping address on file'}</p>
                  )}
                </div>
              </div>

              {order.notes && (
                <div className="mt-4 rounded-2xl border border-[#E6CFEA] bg-[#FAF5FF] p-3.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#830283]">
                    {t('notes')}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-[#2E0030]">{order.notes}</p>
                </div>
              )}
            </div>
          </section>

          {/* Right 2 Columns: Order Summary + Payment + Courier Tracking */}
          <aside className="space-y-5 lg:col-span-2">
            {/* Commercial Order Summary & Payment Card */}
            <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-[#2E0030] sm:text-lg">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#10B981] text-white">
                  <CreditCard className="h-4 w-4" />
                </span>
                {isBn ? 'অর্ডার সারাংশ ও পেমেন্ট' : 'Order Summary & Payment'}
              </h2>

              <div className="mb-4 space-y-2.5 rounded-2xl border border-[#F0E3CC] bg-[#FAF8F4] p-3.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#6E5C6E]">{t('paymentMethod')}</span>
                  <span className="font-extrabold text-[#2E0030] text-right">{payMethodText}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#6E5C6E]">{t('paymentStatus')}</span>
                  <span
                    className={cn(
                      'inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold',
                      PAY_BADGE[order.paymentStatus] ?? 'border-slate-200 bg-slate-100 text-slate-700'
                    )}
                  >
                    {payStatusText}
                  </span>
                </div>
              </div>

              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-[#6E5C6E]">{isBn ? 'পণ্যের মূল্য' : 'Product Subtotal'}</dt>
                  <dd className="font-bold text-[#2E0030] tabular-nums">
                    {tc('taka')}
                    {order.subtotal.toLocaleString()}
                  </dd>
                </div>

                {order.discount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <dt className="flex items-center gap-1.5 font-semibold">
                      {isBn ? 'কুপন ছাড়' : 'Coupon Discount'}
                      {order.couponCode && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-800">
                          <Tag className="h-2.5 w-2.5" />
                          {order.couponCode}
                        </span>
                      )}
                    </dt>
                    <dd className="font-extrabold tabular-nums">
                      −{tc('taka')}
                      {order.discount.toLocaleString()}
                    </dd>
                  </div>
                )}

                {order.obDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <dt className="font-semibold">{t('obPointsLine')}</dt>
                    <dd className="font-extrabold tabular-nums">
                      −{tc('taka')}
                      {order.obDiscount.toLocaleString()}
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <dt className="text-[#6E5C6E]">{t('shipping')}</dt>
                  <dd className="font-bold tabular-nums">
                    {order.shippingFee === 0 ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                        {isBn ? 'ফ্রি' : 'Free'}
                      </span>
                    ) : (
                      <span className="text-[#2E0030]">
                        {tc('taka')}
                        {order.shippingFee.toLocaleString()}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-[#6E5C6E]">{isBn ? 'ট্যাক্স / ভ্যাট' : 'Tax'}</dt>
                  <dd>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                      {isBn ? 'অন্তর্ভুক্ত' : 'Included'}
                    </span>
                  </dd>
                </div>

                {order.serviceFee > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-[#6E5C6E]">{t('serviceFee')}</dt>
                    <dd className="font-bold text-[#2E0030] tabular-nums">
                      {tc('taka')}
                      {order.serviceFee.toLocaleString()}
                    </dd>
                  </div>
                )}

                {(order.codFee ?? 0) > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-[#6E5C6E]">{isBn ? 'সিওডি চার্জ' : 'COD Handling Fee'}</dt>
                    <dd className="font-bold text-[#2E0030] tabular-nums">
                      {tc('taka')}
                      {(order.codFee ?? 0).toLocaleString()}
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between border-t-2 border-dashed border-[#E6D3B3] pt-3 text-base font-black text-[#4B004B]">
                  <dt>{isBn ? 'মোট পরিমাণ' : 'Total Amount'}</dt>
                  <dd className="text-lg tabular-nums">
                    {tc('taka')}
                    {order.total.toLocaleString()}
                  </dd>
                </div>
              </dl>

              {String(order.paymentMethod || '').toLowerCase() === 'cod' &&
                order.paymentStatus !== 'paid' &&
                !['cancelled', 'returned'].includes(order.status) && (
                  <div className="mt-4 rounded-2xl border border-[#C9A86A]/45 bg-gradient-to-r from-[#FFFDF7] to-[#FAF3E6] p-3.5 text-xs text-[#4B004B]">
                    <p className="font-extrabold">
                      {isBn ? 'ক্যাশ অন ডেলিভারি (COD) সুরক্ষা' : 'Cash on Delivery Protection'}
                    </p>
                    <p className="mt-1 leading-relaxed text-[#6E5C6E]">
                      {isBn
                        ? 'অর্ডার হাতে পেয়ে পণ্য দেখে ডেলিভারি ম্যানের কাছে ক্যাশ পরিশোধ করুন।'
                        : 'Inspect your parcel on arrival and pay safely in cash to our delivery partner.'}
                    </p>
                  </div>
                )}
            </div>

            {/* Courier & Tracking Card */}
            <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-[#2E0030] sm:text-lg">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#4B004B] to-[#830283] text-white">
                  <Truck className="h-4 w-4" />
                </span>
                {t('trackingHeading')}
              </h2>

              {order.shipments.length === 0 && !order.trackingNumber ? (
                <div className="rounded-2xl border border-dashed border-[#E6D3B3] bg-[#FAF8F4] p-4 text-center text-xs font-medium text-[#6E5C6E]">
                  {isBn
                    ? 'কুরিয়ারে হ্যান্ডওভার হলেই এখানে আপনার লাইভ ট্র্যাকিং কোড দেখা যাবে।'
                    : 'Your courier tracking code will appear here automatically as soon as your parcel is dispatched.'}
                </div>
              ) : (
                <ul className="space-y-3">
                  {order.shipments.map((s) => (
                    <ShipmentCard
                      key={s.id}
                      s={s}
                      t={t}
                      copied={copied}
                      onCopy={copyText}
                      dateLocale={dateLocale}
                      isBn={isBn}
                    />
                  ))}
                </ul>
              )}

              {order.trackingNumber &&
                order.shipments.every((s) => s.trackingNumber !== order.trackingNumber) && (
                  <div className="mt-3 rounded-2xl border border-[#E6CFEA] bg-[#FAF5FF] p-3.5 text-xs">
                    <p className="font-bold text-[#4B004B]">{t('orderLevelTracking')}</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <code className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#4B004B] border border-[#E6CFEA]">
                        {order.trackingNumber}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(order.trackingNumber!)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#4B004B] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        {copied === order.trackingNumber ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copied === order.trackingNumber ? t('copied') : t('copyTracking')}
                      </button>
                    </div>
                  </div>
                )}
            </div>

            {/* Quick Help & Support Bar */}
            <div className="rounded-[24px] border border-[#E6D3B3] bg-gradient-to-br from-[#FFFDF9] to-[#FAF0F8] p-4 sm:p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#830283]">
                {isBn ? 'কোনো সাহায্য প্রয়োজন?' : 'Need help with this order?'}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Link
                  href={`/${locale}/chat`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-[#E6D3B3] px-3 py-2.5 text-xs font-extrabold text-[#4B004B] shadow-xs transition hover:border-[#830283] hover:bg-[#FAF5FF]"
                >
                  <MessageCircle className="h-4 w-4 text-[#D9266E]" />
                  {isBn ? 'লাইভ চ্যাট' : 'Live Chat'}
                </Link>
                <Link
                  href={`/${locale}/returns`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-[#E6D3B3] px-3 py-2.5 text-xs font-extrabold text-[#4B004B] shadow-xs transition hover:border-[#830283] hover:bg-[#FAF5FF]"
                >
                  <RotateCcw className="h-4 w-4 text-[#9A742A]" />
                  {isBn ? 'রিটার্ন / রিফান্ড' : 'Return / Refund'}
                </Link>
              </div>
            </div>

            {/* Track Live on Mobile App CTA */}
            <AppStoreBadges
              variant="compact"
              titleEn="Track This Order Live on App"
              titleBn="অ্যাপে এই অর্ডার লাইভ ট্র্যাক করুন"
              subtitleEn="Get instant Steadfast delivery alerts & faster 1-tap reorders."
              subtitleBn="ডেলিভারির প্রতিটি ধাপের তাৎক্ষণিক পুশ অ্যালার্ট পান।"
            />
          </aside>
        </div>
      </div>
    </div>
  );
}

function ShipmentCard({
  s,
  t,
  copied,
  onCopy,
  dateLocale,
  isBn,
}: {
  s: OrderShipment;
  t: ReturnType<typeof useTranslations<'orders'>>;
  copied: string | null;
  onCopy: (v: string) => void;
  dateLocale: string;
  isBn: boolean;
}) {
  const shipLabelKey =
    (
      {
        pending: 'shipment_pending',
        picked_up: 'shipment_picked_up',
        in_transit: 'shipment_in_transit',
        out_for_delivery: 'shipment_out_for_delivery',
        delivered: 'shipment_delivered',
        returned: 'shipment_returned',
      } as const
    )[s.status] ?? 'shipment_pending';

  let est: string | null = null;
  if (s.estimatedDelivery) {
    const d = new Date(s.estimatedDelivery);
    if (!Number.isNaN(d.getTime())) {
      est = d.toLocaleDateString(dateLocale, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }

  return (
    <li className="rounded-2xl border border-[#E6D3B3] bg-[#FAF8F4] p-4">
      <dl className="space-y-2.5 text-xs sm:text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="font-medium text-[#6E5C6E]">{t('deliveryCompany')}</dt>
          <dd className="font-extrabold text-[#2E0030] text-right">{carrierDisplay(s.carrier)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="font-medium text-[#6E5C6E]">{t('shipmentStatus')}</dt>
          <dd>
            <span className="rounded-full bg-[#4B004B]/10 px-2.5 py-0.5 text-xs font-extrabold text-[#4B004B]">
              {t(shipLabelKey)}
            </span>
          </dd>
        </div>
        {s.trackingNumber && (
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-[#6E5C6E]">{t('trackingNumber')}</dt>
            <dd className="flex flex-wrap items-center justify-end gap-1.5">
              <code className="rounded-lg border border-[#E6D3B3] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#4B004B]">
                {s.trackingNumber}
              </code>
              <button
                type="button"
                onClick={() => onCopy(s.trackingNumber)}
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#4B004B] to-[#D9266E] px-2.5 py-1 text-[11px] font-bold text-white"
              >
                {copied === s.trackingNumber ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied === s.trackingNumber ? (isBn ? 'কপি' : 'Copied') : (isBn ? 'কপি' : 'Copy')}
              </button>
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="font-medium text-[#6E5C6E]">{t('estimatedDelivery')}</dt>
          <dd className="text-right font-bold text-[#2E0030]">{est ?? t('estimatePending')}</dd>
        </div>
      </dl>
    </li>
  );
}

export default function OrderDetailClient(props: { orderId: string }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-28 animate-pulse rounded-3xl bg-[#F3E9F4]" />
          <div className="h-56 animate-pulse rounded-3xl bg-[#F3E9F4]" />
        </div>
      }
    >
      <OrderDetailClientInner {...props} />
    </Suspense>
  );
}
