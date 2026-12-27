'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Crown, Lock, Sparkles, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

interface Coupon {
  id: number;
  code: string;
  type: string;
  value: number;
  minOrder: number | null;
  maxUsesPerUser?: number | null;
  loggedInOnly?: boolean;
  expiresAt: string | null;
}

interface Props {
  appliedCode?: string | null;
  onPickCode?: (code: string) => void;
}

export default function CheckoutCouponSlider({ appliedCode, onPickCode }: Props) {
  const t = useTranslations('checkout');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const { data } = useQuery({
    queryKey: ['storefront-coupons'],
    queryFn: () => api.get('/storefront/coupons').then((r) => r.data as { coupons: Coupon[] }),
    staleTime: 60_000,
  });

  const coupons = data?.coupons ?? [];

  if (coupons.length === 0) return null;

  function descLabel(c: Coupon): string {
    if (c.type === 'percent') return isBn ? `${c.value}% ছাড়` : `${c.value}% off`;
    if (c.type === 'fixed') return isBn ? `৳${c.value} ছাড়` : `৳${c.value} off`;
    if (c.type === 'free_shipping') return isBn ? 'ফ্রি ডেলিভারি' : 'Free shipping';
    if (c.type === 'free_vat') return isBn ? 'ভ্যাট মওকুফ' : 'VAT waived';
    if (c.type === 'free_service') return isBn ? 'ফ্রি সার্ভিস ফি' : 'Free service fee';
    if (c.type === 'free_fees') return isBn ? 'সব ফি মওকুফ' : 'All fees waived';
    return `${c.value} off`;
  }

  return (
    <div className="overflow-hidden rounded-[26px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_14px_34px_-18px_rgba(75,0,75,0.14)]">
      <style>{`
        @keyframes bbMemberGlow {
          0%, 100% { box-shadow: 0 0 0 1px rgba(201,168,106,0.55), 0 0 16px rgba(217,38,110,0.22); }
          50% { box-shadow: 0 0 0 2px rgba(245,158,11,0.85), 0 0 26px rgba(131,2,131,0.38); }
        }
        .bb-member-coupon-glow {
          animation: bbMemberGlow 2.4s ease-in-out infinite;
        }
      `}</style>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-[#4B004B]">
          <Tag className="h-4 w-4 text-[#D9266E]" />
          {t('couponSliderTitle')}
        </h3>
        <span className="rounded-full bg-[#FAF5FF] px-2.5 py-0.5 text-[11px] font-bold text-[#830283] border border-[#E9D5FF]">
          {coupons.length} {isBn ? 'টি অফার' : 'offers'}
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 pt-1 scrollbar-thin">
        {coupons.map((c) => {
          const isMemberOnly = Boolean(c.loggedInOnly);
          const isLockedForGuest = isMemberOnly && !isAuthenticated;
          const isApplied =
            !isLockedForGuest && Boolean(appliedCode && appliedCode.toUpperCase() === c.code.toUpperCase());

          if (isLockedForGuest) {
            return (
              <div
                key={c.id}
                aria-disabled="true"
                title={
                  isBn
                    ? 'শুধুমাত্র সাইন ইন করা মেম্বারদের জন্য — সাইন ইন করে এই অফার আনলক করুন'
                    : 'Exclusive to signed-in Blooming Buy members — sign in to unlock'
                }
                className="bb-member-coupon-glow relative min-w-[225px] shrink-0 cursor-not-allowed select-none rounded-2xl border-2 border-[#D9A74A] bg-gradient-to-br from-[#FFF9EB] via-[#FFF0F7] to-[#F7ECFF] px-4 py-3 text-left opacity-90"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 font-mono text-sm font-black text-[#4B004B]">
                    <Lock className="h-3.5 w-3.5 text-[#D97706]" />
                    {c.code}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D97706] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                    <Crown className="h-2.5 w-2.5 text-[#FDE047]" />
                    {isBn ? 'মেম্বার এক্সক্লুসিভ' : 'Members Only'}
                  </span>
                </div>
                <p className="mt-1 text-xs font-extrabold text-[#4B004B]">{descLabel(c)}</p>
                <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-[#6E5A7A]">
                  {c.minOrder != null && c.minOrder > 0 && (
                    <span>
                      {isBn ? `সর্বনিম্ন ৳${c.minOrder}` : `Min ৳${c.minOrder}`}
                    </span>
                  )}
                  {c.maxUsesPerUser != null && c.maxUsesPerUser > 0 && (
                    <span>{c.maxUsesPerUser === 1 ? '1 use/member' : `${c.maxUsesPerUser}×/member`}</span>
                  )}
                </div>
                <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#B45309]">
                  <Sparkles className="h-3 w-3" />
                  {isBn ? 'সাইন ইন করলেই আনলক হবে' : 'Sign in to unlock member benefit'}
                </p>
              </div>
            );
          }

          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onPickCode?.(c.code)}
              className={`min-w-[215px] shrink-0 rounded-2xl border-2 border-dashed px-4 py-3 text-left transition-all ${
                isApplied
                  ? 'border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-500/20'
                  : isMemberOnly
                    ? 'bb-member-coupon-glow border-[#D9A74A] bg-gradient-to-br from-[#FFF9EB] via-white to-[#FAF5FF] hover:scale-[1.01]'
                    : 'border-[#4B004B]/40 bg-gradient-to-br from-[#FAF5FF] via-white to-[#FFFDF8] hover:border-[#4B004B] hover:shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-black text-[#4B004B]">{c.code}</p>
                {isApplied ? (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    {isBn ? 'প্রয়োগ হয়েছে' : 'Applied'}
                  </span>
                ) : isMemberOnly ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                    <Crown className="h-2.5 w-2.5" />
                    {isBn ? 'মেম্বার' : 'Member'}
                  </span>
                ) : (
                  <span className="text-[10px] font-extrabold text-[#D9266E]">
                    {isBn ? 'ট্যাপ করে নিন' : 'Tap to apply'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-bold text-[#2D1F36]">{descLabel(c)}</p>
              <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-[#6E5A7A]">
                {c.minOrder != null && c.minOrder > 0 && (
                  <span>{isBn ? `সর্বনিম্ন ৳${c.minOrder}` : `Min ৳${c.minOrder}`}</span>
                )}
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
