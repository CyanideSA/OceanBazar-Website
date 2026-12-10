'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useSearchParams } from 'next/navigation';
import { ordersApi } from '@/lib/api';
import { useCartStore } from '@/stores/cartStore';
import { guestTrackHref, readGuestOrderToken, rememberGuestOrderAccess } from '@/lib/guestOrder';

export default function PaymentCompleteClient() {
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const clearCart = useCartStore((s) => s.clearCart);
  const status = (params.get('status') || 'success').toLowerCase();
  const orderId = params.get('orderId') || '';
  const risk = params.get('risk') === '1';
  const guestToken = params.get('token') || readGuestOrderToken(orderId);
  const queryOrderNumber = params.get('orderNumber') || '';
  const queryPhone = params.get('phone') || '';

  const ok = status === 'success';
  const cancelled = status === 'cancelled' || status === 'canceled';
  const title = ok
    ? (risk ? 'Payment received — we will verify this order' : 'Payment received')
    : cancelled
      ? 'Payment cancelled'
      : 'Payment not completed';
  const body = ok
    ? (risk
      ? 'Thank you. SSLCommerz marked this payment for review. Your order is saved — opening tracking…'
      : 'Thank you. Your BloomingBuy order is confirmed. Opening tracking…')
    : cancelled
      ? 'No charge was made. You can pay from checkout whenever you are ready.'
      : 'You can retry Secure Checkout from your order. If money was deducted, it will be reconciled automatically.';

  const fallbackHref = orderId
    ? guestToken
      ? guestTrackHref(locale, queryOrderNumber, queryPhone)
      : `/${locale}/account/orders/${orderId}${ok ? '?payment=success' : ''}`
    : '';
  const ordersHref = `/${locale}/account/orders`;
  const checkoutHref = `/${locale}/checkout`;
  const [nextHref, setNextHref] = useState(
    fallbackHref || (ok ? (guestToken ? `/${locale}/order-tracking` : ordersHref) : checkoutHref),
  );

  useEffect(() => {
    if (ok) clearCart();
  }, [ok, clearCart]);

  useEffect(() => {
    if (orderId && guestToken) rememberGuestOrderAccess(orderId, guestToken);
  }, [orderId, guestToken]);

  useEffect(() => {
    let cancelledRun = false;
    async function resolveDest() {
      if (!ok) return;
      if (queryOrderNumber && queryPhone) {
        const href = guestTrackHref(locale, queryOrderNumber, queryPhone);
        if (!cancelledRun) {
          setNextHref(href);
          router.replace(href);
        }
        // #region agent log
        fetch('http://127.0.0.1:7896/ingest/89e60d83-694f-49b3-8a65-19c43e3fa97c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'b53282'},body:JSON.stringify({sessionId:'b53282',runId:'post-fix',hypothesisId:'H3',location:'PaymentCompleteClient.tsx:query',message:'payment complete guest track from query',data:{path: href.split('?')[0], hasOrderNumber: true},timestamp:Date.now()})}).catch(()=>{});
        // #endregion
        return;
      }
      if (orderId && guestToken) {
        try {
          const r = await ordersApi.getGuest(orderId, guestToken);
          const o = (r.data as { order?: { orderNumber?: string; customer?: { phone?: string } } })?.order || r.data;
          const num = String((o as { orderNumber?: string })?.orderNumber || '');
          const ph = String((o as { customer?: { phone?: string } })?.customer?.phone || '');
          const href = guestTrackHref(locale, num, ph);
          if (!cancelledRun) {
            setNextHref(href);
            router.replace(href);
          }
          // #region agent log
          fetch('http://127.0.0.1:7896/ingest/89e60d83-694f-49b3-8a65-19c43e3fa97c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'b53282'},body:JSON.stringify({sessionId:'b53282',runId:'post-fix',hypothesisId:'H3',location:'PaymentCompleteClient.tsx:guest-fetch',message:'payment complete guest track from order',data:{path: href.split('?')[0], hasOrderNumber: Boolean(num), hasPhone: Boolean(ph)},timestamp:Date.now()})}).catch(()=>{});
          // #endregion
          return;
        } catch {
          const href = `/${locale}/order-tracking`;
          if (!cancelledRun) {
            setNextHref(href);
            router.replace(href);
          }
          return;
        }
      }
      if (fallbackHref) router.replace(fallbackHref);
    }
    const id = window.setTimeout(() => {
      void resolveDest();
    }, 900);
    return () => {
      cancelledRun = true;
      window.clearTimeout(id);
    };
  }, [ok, locale, orderId, guestToken, queryOrderNumber, queryPhone, fallbackHref, router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">BloomingBuy</p>
      <h1 className="mt-4 text-2xl font-semibold text-foreground">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{body}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href={nextHref}
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          {ok ? 'Track your order' : cancelled ? 'Back to checkout' : 'Continue'}
        </Link>
      </div>
    </main>
  );
}
