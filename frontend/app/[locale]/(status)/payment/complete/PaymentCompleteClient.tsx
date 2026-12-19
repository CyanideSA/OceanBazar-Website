'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useSearchParams } from 'next/navigation';
import { useCartStore } from '@/stores/cartStore';
import { guestOrderHref, guestTrackHref, readGuestOrderToken, rememberGuestOrderAccess } from '@/lib/guestOrder';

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
    ? (risk ? 'Order received — verification in progress' : 'Order received')
    : cancelled
      ? 'Order not completed'
      : 'Order confirmation pending';
  const body = ok
    ? (risk
      ? 'Thank you! Your order is saved and under quick review. Opening your full order details…'
      : 'Thank you for shopping with Blooming Buy! Your order has been received and a summary has been sent to your email. Opening your order details…')
    : cancelled
      ? 'Your checkout was cancelled. You can return to checkout whenever you are ready.'
      : 'Please check your order details or return to checkout to complete your order.';

  const fallbackHref = orderId
    ? guestToken
      ? guestOrderHref(locale, orderId, guestToken, ok ? { payment: 'success' } : undefined)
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
      if (orderId && guestToken) {
        const href = guestOrderHref(locale, orderId, guestToken, { payment: 'success' });
        if (!cancelledRun) {
          setNextHref(href);
          router.replace(href);
        }
        return;
      }
      if (queryOrderNumber && queryPhone) {
        const href = guestTrackHref(locale, queryOrderNumber, queryPhone);
        if (!cancelledRun) {
          setNextHref(href);
          router.replace(href);
        }
        return;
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
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Blooming Buy</p>
      <h1 className="mt-4 text-2xl font-semibold text-foreground">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{body}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href={nextHref}
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          {ok ? 'View your order' : cancelled ? 'Back to checkout' : 'Continue'}
        </Link>
      </div>
    </main>
  );
}
