'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Flame, Zap } from 'lucide-react';
import { resolvePublicApiBase } from '@/lib/api';
import {
  FLASH_DEALS_ANCHOR,
  flashDealsPagePath,
  type FlashActivePayload,
  type FlashBannerConfig,
  type FlashCampaign,
  type FlashSaleMeta,
} from '@/lib/flashDeals';
import ProductCard from '@/components/product/ProductCard';

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

function hexToRgba(hex: string | undefined, alpha: number, fallback = '58, 0, 58'): string {
  const clean = String(hex || '').trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(${fallback}, ${alpha})`;
}

function resolveLinearDirection(cfg: FlashBannerConfig): string {
  const dir = cfg.direction || 'to right';
  if (dir === 'custom') {
    const deg = Number.isFinite(Number(cfg.angle)) ? Number(cfg.angle) : 90;
    return `${deg}deg`;
  }
  return dir;
}

function FlashBannerCountdown({
  endsAt,
  isBn,
  cfg,
}: {
  endsAt: string;
  isBn: boolean;
  cfg: FlashBannerConfig;
}) {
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

  const stylePreset = cfg.timerStyle || 'glass';
  const boxBg = cfg.timerBoxBg || '#140014';
  const boxBorder = cfg.timerBoxBorder || '#F2E4C6';
  const digitColor = cfg.timerDigitColor || '#FFFFFF';
  const unitColor = cfg.timerUnitColor || '#FDE047';
  const colonColor = cfg.timerColonColor || '#FDE047';
  const endsInColor = cfg.endsInLabelColor || '#F2E4C6';

  const getBoxStyle = (): CSSProperties => {
    switch (stylePreset) {
      case 'solid':
        return {
          backgroundColor: boxBg,
          border: `1px solid ${boxBorder}`,
          borderRadius: '12px',
          boxShadow: '0 6px 16px rgba(0,0,0,0.28)',
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          border: `2px solid ${boxBorder}`,
          borderRadius: '12px',
        };
      case 'pill':
        return {
          backgroundColor: hexToRgba(boxBg, 0.72),
          border: `1.5px solid ${boxBorder}`,
          borderRadius: '999px',
          backdropFilter: 'blur(8px)',
        };
      case 'minimal':
        return {
          backgroundColor: 'transparent',
          border: 'none',
          borderRadius: '8px',
        };
      case 'gold':
        return {
          background: 'linear-gradient(145deg, #4B004B 0%, #240024 100%)',
          border: `1.5px solid ${boxBorder || '#F59E0B'}`,
          borderRadius: '14px',
          boxShadow: '0 6px 20px rgba(245, 158, 11, 0.28)',
        };
      case 'glass':
      default:
        return {
          backgroundColor: hexToRgba(boxBg, 0.42),
          border: `1px solid ${hexToRgba(boxBorder, 0.48)}`,
          borderRadius: '14px',
          backdropFilter: 'blur(8px)',
        };
    }
  };

  const boxInline = getBoxStyle();

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span
        className="hidden text-[11px] font-extrabold uppercase tracking-wider sm:inline"
        style={{ color: endsInColor }}
      >
        {isBn ? 'শেষ হবে:' : 'Ends in:'}
      </span>
      <div className="flex items-center gap-1.5">
        {boxes.map((b, i) => (
          <div key={b.l} className="flex items-center gap-1.5">
            <div
              className="flex min-w-[44px] flex-col items-center px-2.5 py-1.5 sm:min-w-[52px]"
              style={boxInline}
            >
              <span
                className="font-mono text-base font-black leading-none tabular-nums sm:text-lg"
                style={{ color: digitColor }}
              >
                {b.v}
              </span>
              <span className="mt-0.5 text-[9px] font-extrabold tracking-wider" style={{ color: unitColor }}>
                {b.l}
              </span>
            </div>
            {i < boxes.length - 1 && (
              <span className="text-sm font-black" style={{ color: colonColor }}>
                :
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Reusable Photoshop-grade Flash Campaign Header Banner
 * Supports custom uploaded background image, Blur Mode vs Transparency Mode,
 * Linear / Radial / Uniform gradient masks with customizable direction & start/end stops,
 * custom text colors, and custom timer styles & colors.
 */
export function FlashCampaignBanner({
  sale,
  isBn,
  fallbackTitle,
}: {
  sale: FlashSaleMeta;
  isBn: boolean;
  fallbackTitle: string;
}) {
  const cfg: FlashBannerConfig = (sale.banner_config && typeof sale.banner_config === 'object'
    ? sale.banner_config
    : {}) as FlashBannerConfig;

  const hasImage = Boolean(cfg.imageUrl && String(cfg.imageUrl).trim());
  const effectMode = cfg.effectMode === 'transparency' ? 'transparency' : 'blur';
  const effectType = cfg.effectType || 'linear';
  const intensity = Number.isFinite(Number(cfg.intensity)) ? Math.max(0, Math.min(100, Number(cfg.intensity))) : 45;
  const gStart = Number.isFinite(Number(cfg.gradientStart)) ? Math.max(0, Math.min(100, Number(cfg.gradientStart))) : 0;
  const gEnd = Number.isFinite(Number(cfg.gradientEnd)) ? Math.max(0, Math.min(100, Number(cfg.gradientEnd))) : 75;
  const dir = resolveLinearDirection(cfg);
  const radX = Number.isFinite(Number(cfg.radialX)) ? Number(cfg.radialX) : 30;
  const radY = Number.isFinite(Number(cfg.radialY)) ? Number(cfg.radialY) : 50;
  const tintColor = cfg.tintColor || '#3A003A';
  const blurPx = Math.round((intensity / 100) * 28 * 10) / 10;
  const alpha = Math.round((intensity / 100) * 100) / 100;

  const focalX = Number.isFinite(Number(cfg.imageFocalX)) ? Number(cfg.imageFocalX) : 50;
  const focalY = Number.isFinite(Number(cfg.imageFocalY)) ? Number(cfg.imageFocalY) : 50;
  const imgFit = cfg.imageFit === 'contain' ? 'contain' : 'cover';

  // Photoshop-style mask for Blur Mode (sharp image underneath, feathered blur layer on top!)
  const blurMaskValue =
    effectType === 'uniform'
      ? undefined
      : effectType === 'radial'
        ? `radial-gradient(circle at ${radX}% ${radY}%, rgba(0,0,0,1) ${gStart}%, rgba(0,0,0,0) ${gEnd}%)`
        : `linear-gradient(${dir}, rgba(0,0,0,1) ${gStart}%, rgba(0,0,0,0) ${gEnd}%)`;

  // Gradient tint for Transparency Mode (or subtle readability glaze under blur)
  const transparencyBg =
    effectType === 'uniform'
      ? hexToRgba(tintColor, alpha)
      : effectType === 'radial'
        ? `radial-gradient(circle at ${radX}% ${radY}%, ${hexToRgba(tintColor, alpha)} ${gStart}%, ${hexToRgba(tintColor, 0)} ${gEnd}%)`
        : `linear-gradient(${dir}, ${hexToRgba(tintColor, alpha)} ${gStart}%, ${hexToRgba(tintColor, 0)} ${gEnd}%)`;

  const badgeText = cfg.badgeTextColor || '#FDE047';
  const badgeBg = cfg.badgeBgColor ? hexToRgba(cfg.badgeBgColor, 0.55) : 'rgba(0,0,0,0.28)';
  const badgeBorder = cfg.badgeBorderColor ? hexToRgba(cfg.badgeBorderColor, 0.65) : 'rgba(253,224,71,0.5)';
  const titleColor = cfg.titleColor || '#FFFFFF';
  const subtitleColor = cfg.subtitleColor || '#FCE7F3';

  return (
    <div
      className="relative mb-5 overflow-hidden rounded-[22px] border border-[#F2E4C6]/45 px-4 py-4 shadow-[0_16px_36px_-12px_rgba(75,0,75,0.55)] sm:mb-6 sm:px-6 sm:py-5"
      style={{
        background: hasImage
          ? '#240024'
          : `linear-gradient(105deg, #3A003A 0%, ${sale.banner_color || '#7C027C'} 46%, #D9266E 88%, #F97316 100%)`,
      }}
    >
      {/* Layer 1: Uploaded crisp banner image */}
      {hasImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cfg.imageUrl}
          alt={sale.name || 'Flash Sale Banner'}
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{
            objectFit: imgFit,
            objectPosition: `${focalX}% ${focalY}%`,
          }}
        />
      )}

      {/* Layer 2: Photoshop Gradient Blur Layer (when Blur Mode & intensity > 0) */}
      {hasImage && effectMode === 'blur' && blurPx > 0 && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={
            blurMaskValue
              ? {
                  maskImage: blurMaskValue,
                  WebkitMaskImage: blurMaskValue,
                }
              : undefined
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cfg.imageUrl}
            alt=""
            className="h-full w-full scale-[1.08]"
            style={{
              objectFit: imgFit,
              objectPosition: `${focalX}% ${focalY}%`,
              filter: `blur(${blurPx}px)`,
            }}
          />
          {/* Subtle readability tint synced to blur mask */}
          <div
            className="absolute inset-0"
            style={{ backgroundColor: hexToRgba(tintColor, Math.min(0.45, alpha * 0.45)) }}
          />
        </div>
      )}

      {/* Layer 3: Transparency / Gradient Overlay Mode */}
      {effectMode === 'transparency' && alpha > 0 && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: transparencyBg }}
        />
      )}

      {/* Subtle ambient shimmer when using default gradient */}
      {!hasImage && (
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-30 blur-2xl"
          style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
        />
      )}

      <div className="relative z-10 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em]"
            style={{
              color: badgeText,
              backgroundColor: badgeBg,
              border: `1px solid ${badgeBorder}`,
            }}
          >
            <span className="relative flex h-2 w-2">
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-80"
                style={{ backgroundColor: badgeText }}
              />
              <span
                className="relative inline-flex h-2 w-2 rounded-full"
                style={{ backgroundColor: badgeText }}
              />
            </span>
            <Zap className="h-3.5 w-3.5" style={{ color: badgeText, fill: badgeText }} />
            <span>{isBn ? 'লাইভ ফ্ল্যাশ ডিল' : 'LIVE FLASH DEALS'}</span>
          </div>

          <h2
            className="mt-2 flex items-center gap-2 font-serif text-xl font-black tracking-tight sm:text-3xl"
            style={{ color: titleColor }}
          >
            <Flame className="h-6 w-6 shrink-0" style={{ color: badgeText }} />
            <span>{sale.name || fallbackTitle}</span>
          </h2>

          {sale.banner_text && (
            <p className="mt-1 text-xs font-medium sm:text-sm" style={{ color: subtitleColor }}>
              {sale.banner_text}
            </p>
          )}
        </div>

        <FlashBannerCountdown endsAt={sale.ends_at} isBn={isBn} cfg={cfg} />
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
              {/* Photoshop-Customizable Flash Campaign Banner */}
              <FlashCampaignBanner sale={sale} isBn={isBn} fallbackTitle={t('title')} />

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
