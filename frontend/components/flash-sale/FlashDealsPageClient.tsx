'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Sparkles, Zap } from 'lucide-react';
import ProductCard from '@/components/product/ProductCard';
import { resolvePublicApiBase } from '@/lib/api';
import {
  flashDealsHomeAnchorPath,
  type FlashCampaign,
  type FlashPagePayload,
  type FlashSaleMeta,
} from '@/lib/flashDeals';
import {
  FlashGlowShell,
  FlashSectionHeader,
  UpcomingCountdownCard,
} from '@/components/flash-sale/FlashDealShared';

function ButterflySilhouette({ className, color = '#C9A86A' }: { className?: string; color?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 90"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill={color} />
      <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill={color} />
      <ellipse cx="60" cy="48" rx="3.2" ry="17" fill={color} />
    </svg>
  );
}

function CampaignPageBlock({ campaign }: { campaign: FlashCampaign }) {
  const locale = useLocale();
  const t = useTranslations('home.flashDeal');
  const { sale, products } = campaign;
  const enrichedProducts = products.map((p) => ({
    ...p,
    flashDeal: true,
    flashSaleId: sale.id,
    flashSaleName: sale.name,
    flashEndsAt: p.flashEndsAt || sale.ends_at,
  }));

  return (
    <FlashGlowShell sale={sale} className="mb-10">
      <FlashSectionHeader sale={sale} title={t('title')} subtitle={t('clockTicking')} />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-6">
        {enrichedProducts.map((p) => (
          <ProductCard key={p.id} product={p} compact />
        ))}
      </div>
      <div className="mt-7 flex justify-center">
        <Link
          href={flashDealsHomeAnchorPath(locale)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC79E] bg-white px-5 py-2 text-xs font-extrabold text-[#4B004B] shadow-sm transition hover:border-[#830283] hover:bg-[#FAF5FF]"
        >
          ← {t('backToHome')}
        </Link>
      </div>
    </FlashGlowShell>
  );
}

export default function FlashDealsPageClient({
  initialPayload,
}: {
  initialPayload?: FlashPagePayload | null;
}) {
  const locale = useLocale();
  const t = useTranslations('flashDealsPage');
  const searchParams = useSearchParams();
  const saleFilter = searchParams.get('sale');
  const [payload, setPayload] = useState<FlashPagePayload | null>(initialPayload ?? null);
  const [loading, setLoading] = useState(!initialPayload);

  const fetchPage = useCallback(async () => {
    try {
      const base = resolvePublicApiBase();
      const qs = new URLSearchParams({ lang: locale });
      if (saleFilter) qs.set('sale', saleFilter);
      const res = await fetch(`${base}/api/flash-sales/page?${qs}`, { cache: 'no-store' });
      if (!res.ok) return;
      setPayload(await res.json());
    } catch {
      /* non-fatal */
    } finally {
      setLoading(false);
    }
  }, [locale, saleFilter]);

  useEffect(() => {
    fetchPage();
    const id = setInterval(fetchPage, 60_000);
    return () => clearInterval(id);
  }, [fetchPage]);

  const ssrCount = (payload?.campaigns ?? []).reduce((n, c) => n + (c.products?.length ?? 0), 0);

  return (
    <div
      className="relative min-h-[75vh] overflow-hidden"
      data-ob-ssr-products={String(ssrCount)}
      style={{
        background:
          'radial-gradient(ellipse 75% 42% at 10% 0%, rgba(217,38,110,0.16) 0%, transparent 56%), ' +
          'radial-gradient(ellipse 70% 42% at 92% 6%, rgba(201,168,106,0.28) 0%, transparent 58%), ' +
          'radial-gradient(ellipse 65% 45% at 50% 62%, rgba(131,2,131,0.09) 0%, transparent 65%), ' +
          'linear-gradient(180deg, #FFF7FB 0%, #FAF8F4 42%, #F9F2E7 100%)',
      }}
    >
      {/* Scattered Iconic Blooming Buy Butterflies (High-Conversion Cheerful Luxury Backdrop) */}
      <ButterflySilhouette className="pointer-events-none absolute left-[4%] top-10 h-14 w-16 -rotate-12 opacity-20" color="#D9266E" />
      <ButterflySilhouette className="pointer-events-none absolute right-[6%] top-16 h-16 w-20 rotate-12 opacity-25" color="#C9A86A" />
      <ButterflySilhouette className="pointer-events-none absolute left-[18%] top-[42%] h-12 w-14 rotate-6 opacity-15" color="#830283" />
      <ButterflySilhouette className="pointer-events-none absolute right-[12%] top-[55%] h-14 w-16 -rotate-12 opacity-20" color="#D9266E" />
      <ButterflySilhouette className="pointer-events-none absolute bottom-16 left-[8%] h-16 w-20 rotate-12 opacity-20" color="#C9A86A" />
      <ButterflySilhouette className="pointer-events-none absolute bottom-20 right-[18%] h-12 w-14 -rotate-6 opacity-15" color="#830283" />

      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#D9266E]/60 to-transparent" />

      <div className="container-tight section-padding relative z-10">
        {loading ? (
          <div className="mx-auto max-w-3xl animate-pulse rounded-3xl bg-[#F3EAE0] p-12" />
        ) : payload?.mode === 'live' ? (
          <>
            <div className="mx-auto mb-8 max-w-3xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-white/90 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.22em] text-[#830283] shadow-sm">
                <Zap className="h-3.5 w-3.5 fill-[#D9266E] text-[#D9266E]" />
                {t('eyebrow')}
              </span>
              <h1 className="mt-3 font-serif text-3xl font-black text-[#4B004B] sm:text-4xl">
                {t('liveTitle')}
              </h1>
              <p className="mt-2 text-sm font-medium text-[#5E4863] sm:text-base">{t('liveSubtitle')}</p>
            </div>
            {payload.campaigns.map((campaign) => (
              <CampaignPageBlock key={campaign.sale.id} campaign={campaign} />
            ))}
          </>
        ) : (
          <FlashGlowShell className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#E5D3B3] bg-[#FFF8EC] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#830283]">
              <Sparkles className="h-4 w-4 text-[#D9266E]" />
              {t('welcomeEyebrow')}
            </div>
            <h1 className="font-serif text-2xl font-black leading-tight text-[#4B004B] sm:text-4xl">
              {t('welcomeTitle')}
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[#5E4863] sm:text-base">
              {t('welcomeBody')}
            </p>

            {payload?.mode === 'upcoming' && payload.upcoming.length > 0 ? (
              <div className="mt-9 space-y-4 text-left">
                <p className="text-center text-xs font-extrabold uppercase tracking-widest text-[#830283]">
                  ⏱ {t('upcomingHeading')}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {payload.upcoming.map((sale: FlashSaleMeta) => (
                    <UpcomingCountdownCard key={sale.id} sale={sale} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-9 rounded-2xl border border-dashed border-[#C9A86A]/65 bg-[#FFFDF9] px-6 py-10">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF5FF] text-[#830283] border border-[#EAD4F5]">
                  <Sparkles className="h-7 w-7" />
                </div>
                <p className="mt-4 font-serif text-lg font-extrabold text-[#4B004B]">{t('comingSoonTitle')}</p>
                <p className="mt-2 text-sm text-[#6B546B]">{t('comingSoonBody')}</p>
              </div>
            )}

            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link
                href={`/${locale}/products`}
                className="inline-flex items-center gap-2 rounded-full border border-[#F2E4C6] px-7 py-3 text-sm font-extrabold text-white shadow-[0_12px_28px_-8px_rgba(131,2,131,0.55)] transition hover:brightness-110"
                style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 52%, #D9266E 100%)' }}
              >
                {t('browseStore')}
                <ArrowRight className="h-4 w-4 text-[#FDE047]" />
              </Link>
              <Link
                href={`/${locale}`}
                className="inline-flex items-center gap-2 rounded-full border border-[#DFC79E] bg-white px-6 py-3 text-sm font-bold text-[#4B004B] shadow-sm transition hover:bg-[#FAF5FF]"
              >
                {t('backHome')}
              </Link>
            </div>
          </FlashGlowShell>
        )}
      </div>
    </div>
  );
}
