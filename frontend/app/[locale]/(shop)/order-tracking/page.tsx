'use client';

import { useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { ordersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

type TrackResult = {
  orderNumber?: string;
  status?: string;
  total?: number;
  timeline?: Array<{ status?: string; note?: string; createdAt?: string }>;
};

export default function PublicOrderTrackingPage() {
  const locale = useLocale();
  const { isAuthenticated } = useAuthStore();
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [mine, setMine] = useState<Array<{ id: string; orderNumber?: string; status?: string; total?: number }>>([]);

  useEffect(() => {
    if (!isAuthenticated) {
      setMine([]);
      return;
    }
    ordersApi.list(1).then((r) => {
      const rows = (r.data as { orders?: typeof mine })?.orders || (Array.isArray(r.data) ? r.data : []);
      setMine(Array.isArray(rows) ? rows : []);
    }).catch(() => setMine([]));
  }, [isAuthenticated]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const number = orderNumber.trim();
    const who = contact.trim();
    if (!number || !who) {
      setError('Enter your order number and the phone or email used at checkout.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    const timer = window.setTimeout(() => {
      setLoading(false);
      setError('Lookup timed out. Check the order number and phone or email, then try again.');
    }, 12000);
    try {
      const payload = who.includes('@')
        ? { orderNumber: number, phone: who, email: who }
        : { orderNumber: number, phone: who };
      const r = await ordersApi.trackPublic(number, who.includes('@') ? who : who);
      void payload;
      setResult(r.data as TrackResult);
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { error?: string } }; message?: string };
      setError(ax?.response?.data?.error || ax?.message || 'Could not find that order.');
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-3xl text-foreground">Track Your Order</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Guests can look up an order with the order number and phone or email. Signed-in customers also see their orders here.
      </p>

      {isAuthenticated && (
        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold text-foreground">Your orders</h2>
          {mine.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {mine.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm">
                  <Link href={`/${locale}/account/orders/${order.id}`} className="font-semibold text-primary hover:underline">
                    {order.orderNumber || order.id}
                  </Link>
                  <span className="capitalize text-muted-foreground">{order.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={submit} className="mt-5 space-y-3 rounded-2xl border border-border bg-card p-4">
        <input
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order number (e.g. BB1234AB)"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="Phone or email used at checkout"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {loading ? 'Checking…' : 'Track Order'}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      {result && (
        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Order: <span className="font-semibold text-foreground">{result.orderNumber}</span></p>
          <p className="text-sm text-muted-foreground">Status: <span className="font-semibold capitalize text-foreground">{result.status}</span></p>
          <p className="text-sm text-muted-foreground">Total: <span className="font-semibold text-foreground">৳{Number(result.total || 0).toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}</span></p>
          <div className="mt-3 space-y-2">
            {(result.timeline || []).map((t) => (
              <div key={`${t.status}-${t.createdAt}`} className="rounded-lg border border-border bg-background px-3 py-2">
                <p className="text-sm font-semibold capitalize">{t.status}</p>
                <p className="text-xs text-muted-foreground">{t.note || ''}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
