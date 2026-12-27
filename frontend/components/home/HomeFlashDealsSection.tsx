'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Flame, Zap } from 'lucide-react';
import { resolvePublicApiBase } from '@/lib/api';
import {
  FLASH_DEALS_ANCHOR,
  flashDealsPagePath,
  type FlashActivePayload,
  type FlashCampaign,
} from '@/lib/flashDeals';
import ProductCard from '@/components/product/ProductCard';

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

function FlashBannerCountdown({ endsAt, isBn }: { endsAt: string; isBn: boolean }) {
  const [rem, setRem] = useState<{ days: number; hours: number; mins: number; secs: number; total: number }>(() => {
    const total = Math.max(0, new Date(endsAt).getTime() - Date.now());
    const sec = Math.floor(total / 1000);
    return {
      days: Math.floor(sec / 86400),
      hours: Math.floor((sec % 86400) / 3600),
      mins: Math.floor((sec % 3600) / 60),
      secs: sec % 60,
      total,
    };
  });

  useEffect(() => {
    const tick = () => {
      const total = Math.max(0, new Date(endsAt).getTime() - Date.now());
      const sec = Math.floor(total / 1000);
      setRem({
        days: Math.floor(sec / 86400),
        hours: Math.floor((sec % 86400) / 3600),
        mins: Math.floor((sec % 3600) / 60),
        secs: sec % 60,
        total,
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (rem.total <= 0) return null;

  const boxes = [
    ...(rem.days > 0 ? [{ v: pad2(rem.days), l: isBn ? 'দিন' : 'DAYS' }] : []),
    { v: pad2(rem.hours), l: isBn ? 'ঘণ্টা' : 'HRS' },
    { v: pad2(rem.mins), l: isBn ? 'মি.' : 'MIN' },
    { v: pad2(rem.secs), l: isBn ? 'সে.' : 'SEC' },
  ];

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span className="hidden text-[11px] font-extrabold uppercase tracking-wider text-[#F2E4C6] sm:inline">
        {isBn ? 'শেষ হবে:' : 'Ends in:'}
      </span>
      <div className="flex items-center gap-1.5">
        {boxes.map((b, i) => (
          <div key={b.l} className="flex items-center gap-1.5">
            <div className="flex min-w-[44px] flex-col items-center rounded-xl border border-[#F2E4C6]/40 bg-black/35 px-2 py-1.5 shadow-inner backdrop-blur-sm sm:min-w-[50px]">
              <span className="font-mono text-base font-black leading-none tabular-nums text-white sm:text-lg">
                {b.v}
              </span>
              <span className="mt-0.5 text-[9px] font-bold tracking-wider text-[#FDE047]">{b.l}</span>
            </div>
            {i < boxes.length - 1 && (
              <span className="text-sm font-black text-[#FDE047]">:</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * High-conversion Homepage Flash Deals section placed right below the Hero Slides.
 * Phone: 3 cols × 3 rows (9 products) + 1 Show More button.
 * Desktop: 6 cols × 4 rows (24 products) + 1 Show More button.
 */
export default function HomeFlashDealsSection({
  initialCampaigns,
}: {
  initialCampaigns?: FlashCampaign[];
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const t = useTranslations('home.flashDeal');
  const hasInitial = Array.isArray(initialCampaigns) && initialCampaigns.length > 0;

  const { data } = useQuery({
    queryKey: ['home-flash-deals', locale],
    queryFn: async () => {
      const res = await fetch(`${resolvePublicApiBase()}/api/flash-sales/active?lang=${encodeURIComponent(locale)}`);
      if (!res.ok) return { campaigns: [] } as Partial<FlashActivePayload>;
      return (await res.json()) as Partial<FlashActivePayload>;
    },
    initialData: hasInitial ? { campaigns: initialCampaigns } : undefined,
    staleTime: 30_000,
  });

  const campaigns: FlashCampaign[] = (data?.campaigns ?? initialCampaigns ?? []).filter(
    (c) =>
      c?.sale &&
      Array.isArray(c.products) &&
      c.products.length > 0 &&
      new Date(c.sale.ends_at).getTime() > Date.now(),
  );

  if (campaigns.length === 0) return null;

  return (
    <section
      id={FLASH_DEALS_ANCHOR}
      className="section-padding"
      data-ob-home-flash={String(campaigns.length)}
    >
      <div className="container-tight space-y-8">
        {campaigns.map((campaign) => {
          const { sale, products } = campaign;
          // Phone: 3×3 (9 products) | Desktop: 6×4 (24 products)
          const visibleProducts = products.slice(0, 24).map((p) => ({
            ...p,
            flashDeal: true,
            flashSaleId: sale.id,
            flashSaleName: sale.name,
            flashEndsAt: p.flashEndsAt || sale.ends_at,
          }));
          const moreHref = flashDealsPagePath(locale, sale.id);

          return (
            <div
              key={sale.id}
              className="relative overflow-hidden rounded-[28px] border-2 border-[#E9D0A8] bg-gradient-to-b from-[#FFF7FA] via-[#FAF8F4] to-white p-3.5 shadow-[0_24px_60px_-20px_rgba(131,2,131,0.22)] sm:p-6"
            >
              {/* Luxury Commercial Campaign Header Strip */}
              <div
                className="relative mb-5 overflow-hidden rounded-[22px] border border-[#F2E4C6]/45 px-4 py-4 text-white shadow-[0_16px_36px_-12px_rgba(75,0,75,0.55)] sm:mb-6 sm:px-6 sm:py-5"
                style={{
                  background: 'linear-gradient(105deg, #3A003A 0%, #7C027C 46%, #D9266E 88%, #F97316 100%)',
                }}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-30 blur-2xl"
                  style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
                />

                <div className="relative z-10 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/50 bg-black/25 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#FDE047]">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FDE047] opacity-80" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FDE047]" />
                      </span>
                      <Zap className="h-3.5 w-3.5 fill-[#FDE047]" />
                      <span>{isBn ? 'লাইভ ফ্ল্যাশ ডিল' : 'LIVE FLASH DEALS'}</span>
                    </div>

                    <h2 className="mt-2 flex items-center gap-2 font-serif text-xl font-black tracking-tight text-white sm:text-3xl">
                      <Flame className="h-6 w-6 shrink-0 text-[#FDE047]" />
                      <span>{sale.name || t('title')}</span>
                    </h2>

                    {sale.banner_text && (
                      <p className="mt-1 text-xs font-medium text-[#FCE7F3] sm:text-sm">
                        {sale.banner_text}
                      </p>
                    )}
                  </div>

                  <FlashBannerCountdown endsAt={sale.ends_at} isBn={isBn} />
                </div>
              </div>

              {/* Phone: 3×3 (9 items) | Desktop: 6×4 (24 items) */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-3.5">
                {visibleProducts.map((product, idx) => (
                  <div key={product.id} className={idx >= 9 ? 'hidden md:block' : ''}>
                    <ProductCard product={product} variant="vertical" compact />
                  </div>
                ))}
              </div>

              {/* Prominent "Show More" Button */}
              <div className="mt-6 flex justify-center sm:mt-8">
                <Link
                  href={moreHref}
                  className="group inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#F2E4C6] px-8 py-3 text-sm font-extrabold text-white shadow-[0_14px_30px_-10px_rgba(217,38,110,0.60)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                  style={{
                    background: 'linear-gradient(95deg, #4B004B 0%, #830283 45%, #E11D74 100%)',
                  }}
                >
                  <Zap className="h-4 w-4 fill-[#FDE047] text-[#FDE047]" />
                  <span>{t('showMore')}</span>
                  <ArrowRight className="h-4 w-4 text-[#FDE047] transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
