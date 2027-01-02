'use client';

import { Suspense, useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Loader2, Package, Search, ShieldCheck } from 'lucide-react';
import { ordersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useShopRouter } from '@/lib/shopNavigation';
import { guestOrderHref, rememberGuestOrderAccess } from '@/lib/guestOrder';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

type TrackResult = {
  orderId?: string;
  guestAccessToken?: string;
  guestOrderUrl?: string;
  orderNumber?: string;
  status?: string;
  total?: number;
  timeline?: Array<{ status?: string; note?: string; createdAt?: string }>;
};

function OrderTrackingInner() {
  const locale = useLocale();
  const router = useShopRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated } = useAuthStore();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('orderNumber') || '');
  const [contact, setContact] = useState(searchParams.get('phone') || searchParams.get('email') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [mine, setMine] = useState<Array<{ id: string; orderNumber?: string; status?: string; total?: number }>>([]);
  const isBn = locale === 'bn';

  useEffect(() => {
    if (!isAuthenticated) {
      setMine([]);
      return;
    }
    ordersApi
      .list(1)
      .then((r) => {
        const rows = (r.data as { orders?: typeof mine })?.orders || (Array.isArray(r.data) ? r.data : []);
        setMine(Array.isArray(rows) ? rows : []);
      })
      .catch(() => setMine([]));
  }, [isAuthenticated]);

  async function lookupOrder(numVal: string, contactVal: string) {
    const number = numVal.trim();
    const who = contactVal.trim();
    if (!number || !who) {
      setError(
        isBn
          ? 'অর্ডার নম্বর এবং চেকআউটে ব্যবহৃত ফোন নম্বর বা ইমেইল দিন।'
          : 'Enter your order number and the phone or email used at checkout.',
      );
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    const timer = window.setTimeout(() => {
      setLoading(false);
      setError('Lookup timed out. Check your order number and phone or email, then try again.');
    }, 12000);
    try {
      const r = await ordersApi.trackPublic(number, who);
      const data = r.data as TrackResult;
      if (data?.orderId && data?.guestAccessToken) {
        rememberGuestOrderAccess(data.orderId, data.guestAccessToken);
        const target = guestOrderHref(locale, data.orderId, data.guestAccessToken);
        setResult(data);
        router.push(target);
        return;
      }
      setResult(data);
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { error?: string } }; message?: string };
      setError(ax?.response?.data?.error || ax?.message || 'Could not find that order.');
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await lookupOrder(orderNumber, contact);
  }

  const fullOrderHref =
    result?.orderId && result?.guestAccessToken
      ? guestOrderHref(locale, result.orderId, result.guestAccessToken)
      : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A86A]/50 bg-[#FAF8F4] px-3 py-1 text-xs font-semibold text-[#4B004B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C9A86A]" />
          {isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Live Order Lookup'}
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#4B004B]">
          {isBn ? 'আপনার অর্ডার ট্র্যাক করুন' : 'Track Your Order'}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isBn
            ? 'অর্ডার নম্বর এবং চেকআউটে ব্যবহৃত ফোন বা ইমেইল দিয়ে সম্পূর্ণ অর্ডার পেজ, ইনভয়েস ও লাইভ স্ট্যাটাস দেখুন।'
            : 'Enter your order number and checkout phone or email to open your full order page, live timeline, and printable invoice.'}
        </p>
      </div>

      {isAuthenticated && (
        <div className="mb-6 rounded-2xl border border-[#E6DDD0] bg-[#FAF8F4] p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#4B004B]">
            <Package className="h-4 w-4 text-[#C9A86A]" />
            {isBn ? 'আপনার সাম্প্রতিক অর্ডারসমূহ' : 'Your Recent Orders'}
          </h2>
          {mine.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {isBn ? 'এখনো কোনো অর্ডার নেই।' : 'No orders yet.'}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {mine.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E6DDD0] bg-white px-4 py-2.5 text-sm"
                >
                  <Link
                    href={`/${locale}/account/orders/${order.id}`}
                    className="font-semibold text-[#4B004B] hover:underline"
                  >
                    #{order.orderNumber || order.id}
                  </Link>
                  <span className="capitalize text-xs font-semibold text-muted-foreground">
                    {order.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form
        onSubmit={submit}
        className="space-y-4 rounded-2xl border border-[#E6DDD0] bg-white p-6 shadow-[0_12px_32px_rgba(75,0,75,0.06)]"
      >
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-[#6B5B73]">
            {isBn ? 'অর্ডার নম্বর' : 'Order Number'}
          </label>
          <input
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="e.g. BB-2026-XXXX or BB1234AB"
            className="w-full rounded-xl border border-[#E2D6C3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2D1F36] focus:border-[#4B004B] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-[#6B5B73]">
            {isBn ? 'ফোন নম্বর অথবা ইমেইল' : 'Checkout Phone or Email'}
          </label>
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="01XXXXXXXXX or name@email.com"
            className="w-full rounded-xl border border-[#E2D6C3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2D1F36] focus:border-[#4B004B] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#4B004B] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#3A003A] disabled:opacity-50 sm:w-auto"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {loading ? (isBn ? 'খোঁজা হচ্ছে…' : 'Opening order…') : isBn ? 'অর্ডার দেখুন' : 'Track & View Full Order'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-6 rounded-2xl border border-[#E6DDD0] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Order Found</p>
              <p className="text-lg font-bold text-[#4B004B]">#{result.orderNumber}</p>
            </div>
            {fullOrderHref && (
              <Link
                href={fullOrderHref}
                className="inline-flex items-center gap-2 rounded-full bg-[#4B004B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#3A003A]"
              >
                Open Full Order Page
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Status: <span className="font-semibold capitalize text-foreground">{result.status}</span> · Total:{' '}
            <span className="font-semibold text-foreground">
              ৳{Number(result.total || 0).toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
            </span>
          </p>
        </div>
      )}

      <div className="mt-8">
        <AppStoreBadges
          titleEn="Get Live Delivery Alerts on the Blooming Buy App"
          titleBn="ব্লুমিং বাই অ্যাপে লাইভ ডেলিভারি অ্যালার্ট পান"
          subtitleEn="Automatic Steadfast tracking notifications from checkout to doorstep."
          subtitleBn="অর্ডার কনফার্ম থেকে ডেলিভারি পর্যন্ত প্রতিটি আপডেট ফোনেই পান।"
        />
      </div>
    </div>
  );
}

export default function PublicOrderTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#4B004B]" />
        </div>
      }
    >
      <OrderTrackingInner />
    </Suspense>
  );
}
