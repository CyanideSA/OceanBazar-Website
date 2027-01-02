'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Package,
  AlertCircle,
  Clock,
  CheckCircle2,
  Truck,
  XCircle,
  RotateCcw,
  ShoppingBag,
  ChevronRight,
  FileText,
  Sparkles,
} from 'lucide-react';
import { ordersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { OrderRowSkeleton } from '@/components/shared/Skeleton';
import { cn } from '@/lib/utils';
import type { Order } from '@/types';

const STATUS_META: Record<string, { color: string; labelEn: string; labelBn: string; Icon: typeof Clock }> = {
  pending:          { color: 'border-amber-300 bg-amber-50 text-amber-900',       labelEn: 'Pending',          labelBn: 'অপেক্ষমান',        Icon: Clock },
  confirmed:        { color: 'border-sky-300 bg-sky-50 text-sky-900',             labelEn: 'Confirmed',        labelBn: 'নিশ্চিত',           Icon: CheckCircle2 },
  processing:       { color: 'border-indigo-300 bg-indigo-50 text-indigo-900',    labelEn: 'Processing',       labelBn: 'প্রস্তুত হচ্ছে',     Icon: Package },
  shipped:          { color: 'border-purple-300 bg-purple-50 text-purple-900',    labelEn: 'Shipped',          labelBn: 'শিপড হয়েছে',       Icon: Truck },
  out_for_delivery: { color: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-900', labelEn: 'Out for Delivery', labelBn: 'ডেলিভারির পথে',    Icon: Truck },
  delivered:        { color: 'border-emerald-300 bg-emerald-50 text-emerald-900', labelEn: 'Delivered',        labelBn: 'ডেলিভারি সম্পন্ন',  Icon: CheckCircle2 },
  cancelled:        { color: 'border-rose-300 bg-rose-50 text-rose-900',          labelEn: 'Cancelled',        labelBn: 'বাতিল',             Icon: XCircle },
  returned:         { color: 'border-orange-300 bg-orange-50 text-orange-900',    labelEn: 'Returned',         labelBn: 'রিটার্নড',          Icon: RotateCcw },
};

export default function AccountOrdersPage() {
  const t = useTranslations('orders');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { isAuthenticated } = useAuthStore();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: () => ordersApi.list().then((r) => r.data),
    enabled: isAuthenticated,
  });

  const orders: Order[] = data?.orders ?? [];

  if (!isAuthenticated) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-3xl border border-[#E6D3B3] bg-white px-6 py-20 text-center shadow-sm my-8">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white shadow-md">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-extrabold text-[#2E0030]">{isBn ? 'সাইন ইন করুন' : 'Sign in to view orders'}</h1>
        <p className="mt-2 text-sm text-[#6E5C6E]">
          {isBn
            ? 'আপনার সকল অর্ডার, লাইভ ট্র্যাকিং এবং ইনভয়েস দেখতে সাইন ইন করুন।'
            : 'Track live shipments, download invoices, and manage your Blooming Buy orders.'}
        </p>
        <Link
          href={`/${locale}/auth/login`}
          className="mt-6 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-7 py-3 text-sm font-extrabold text-white shadow-md hover:brightness-110"
        >
          {isBn ? 'সাইন ইন' : 'Sign In'}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl py-4 sm:py-8">
      <div className="mb-6 flex items-center justify-between gap-3 rounded-3xl border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#6B0670] to-[#A61763] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE68A] backdrop-blur-xs">
            <Package className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-black tracking-tight sm:text-2xl">{t('title')}</h1>
            <p className="text-xs font-medium text-white/85 sm:text-sm">
              {orders.length}{' '}
              {isBn ? 'টি অর্ডার' : orders.length === 1 ? 'order' : 'orders'}
            </p>
          </div>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-[#FDE68A] sm:inline-flex">
          <Sparkles className="h-3.5 w-3.5" />
          {isBn ? 'লাইভ ট্র্যাকিং সক্রিয়' : 'Live 3D Tracking Active'}
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => <OrderRowSkeleton key={i} />)}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-rose-300 bg-rose-50 py-14 text-center">
          <AlertCircle className="h-10 w-10 text-rose-500" />
          <p className="font-bold text-[#2E0030]">{tc('error')}</p>
          <button type="button" onClick={() => refetch()} className="mt-1 rounded-full bg-[#4B004B] px-5 py-2 text-xs font-bold text-white">
            {tc('retry')}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-[#E6D3B3] bg-white px-6 py-16 text-center shadow-xs">
          <Package className="mx-auto mb-4 h-16 w-16 text-[#D8C5E0]" />
          <p className="text-base font-bold text-[#2E0030]">{t('noOrders')}</p>
          <Link
            href={`/${locale}/products`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-6 py-2.5 text-sm font-extrabold text-white shadow-md"
          >
            {t('startShopping')}
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {orders.map((order) => {
            const statusKey = order.status?.toLowerCase() ?? 'pending';
            const meta = STATUS_META[statusKey] ?? STATUS_META.pending;
            const StatusIcon = meta.Icon;
            const itemCount = (order as any).items?.length ?? (order as any).itemCount ?? null;
            return (
              <div
                key={order.id}
                className="group rounded-2xl border border-[#E6D3B3] bg-white p-4 shadow-xs transition-all hover:border-[#830283]/45 hover:shadow-md sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/${locale}/account/orders/${order.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[#4B004B] group-hover:text-[#830283] sm:text-base">
                      #{order.orderNumber}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#6E5C6E] sm:text-sm">
                      {new Date(order.createdAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                      {itemCount != null && (
                        <span className="ml-2">
                          · {itemCount} {isBn ? 'টি পণ্য' : itemCount === 1 ? 'item' : 'items'}
                        </span>
                      )}
                    </p>
                  </Link>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold sm:text-xs',
                      meta.color
                    )}
                  >
                    <StatusIcon className="h-3.5 w-3.5" />
                    {isBn ? meta.labelBn : meta.labelEn}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F2E6D0] pt-3">
                  <span className="text-base font-black text-[#2E0030] tabular-nums sm:text-lg">
                    ৳{Number(order.total).toLocaleString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/${locale}/account/orders/${order.id}/invoice`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110"
                      style={{ background: 'linear-gradient(110deg, #FF7A00 0%, #F43F5E 55%, #A21CAF 100%)' }}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {isBn ? 'ইনভয়েস' : 'Invoice'}
                    </Link>
                    <Link
                      href={`/${locale}/account/orders/${order.id}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-extrabold text-[#4B004B] transition hover:border-[#830283] hover:bg-[#FAF5FF]"
                    >
                      {isBn ? 'ট্র্যাক ও বিস্তারিত' : 'Track & Details'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
