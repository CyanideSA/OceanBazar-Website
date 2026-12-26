'use client';

import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Tag } from 'lucide-react';
import { api } from '@/lib/api';

interface Coupon {
  id: number;
  code: string;
  type: string;
  value: number;
  minOrder: number | null;
  maxUsesPerUser?: number | null;
  expiresAt: string | null;
}

interface Props {
  appliedCode?: string | null;
  onPickCode?: (code: string) => void;
}

export default function CheckoutCouponSlider({ appliedCode, onPickCode }: Props) {
  const t = useTranslations('checkout');

  const { data } = useQuery({
    queryKey: ['storefront-coupons'],
    queryFn: () => api.get('/storefront/coupons').then((r) => r.data as { coupons: Coupon[] }),
    staleTime: 60_000,
  });

  const coupons = data?.coupons ?? [];

  if (coupons.length === 0) return null;

  function descLabel(c: Coupon): string {
    if (c.type === 'percent') return `${c.value}% off`;
    if (c.type === 'fixed') return `৳${c.value} off`;
    if (c.type === 'free_shipping') return 'Free shipping';
    if (c.type === 'free_vat') return 'VAT waived';
    if (c.type === 'free_service') return 'Free service fee';
    if (c.type === 'free_fees') return 'All fees waived';
    return `${c.value} off`;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-muted/30 p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Tag className="h-4 w-4 text-primary" />
        {t('couponSliderTitle')}
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
        {coupons.map((c) => {
          const isApplied = Boolean(appliedCode && appliedCode.toUpperCase() === c.code.toUpperCase());
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onPickCode?.(c.code)}
              className={`min-w-[200px] shrink-0 rounded-xl border border-dashed px-4 py-3 text-left transition-colors ${
                isApplied
                  ? 'border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500/30'
                  : 'border-primary/40 bg-gradient-to-br from-primary/10 to-transparent hover:border-primary'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-bold text-primary">{c.code}</p>
                {isApplied ? (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    Applied
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-primary/80">Tap to apply</span>
                )}
              </div>
              <p className="text-xs font-medium text-foreground/80">{descLabel(c)}</p>
              <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-muted-foreground">
                {c.minOrder != null && c.minOrder > 0 && <span>Min ৳{c.minOrder}</span>}
                {c.maxUsesPerUser != null && c.maxUsesPerUser > 0 && (
                  <span>{c.maxUsesPerUser === 1 ? '1 use/customer' : `${c.maxUsesPerUser}×/customer`}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
