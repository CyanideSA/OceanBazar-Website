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
import { computePhotoshopEffectCss, hexToRgba } from '@/lib/photoshopEffect';
import ProductCard from '@/components/product/ProductCard';

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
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
          borderRadius: '10px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.24)',
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          border: `1.5px solid ${boxBorder}`,
          borderRadius: '10px',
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
          borderRadius: '6px',
        };
      case 'gold':
        return {
          background: 'linear-gradient(145deg, #4B004B 0%, #240024 100%)',
          border: `1.5px solid ${boxBorder || '#F59E0B'}`,
          borderRadius: '12px',
          boxShadow: '0 4px 14px rgba(245, 158, 11, 0.25)',
        };
      case 'glass':
      default:
        return {
          backgroundColor: hexToRgba(boxBg, 0.42),
          border: `1px solid ${hexToRgba(boxBorder, 0.48)}`,
          borderRadius: '12px',
          backdropFilter: 'blur(8px)',
        };
    }
  };

  const boxInline = getBoxStyle();

  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
      <span
        className="hidden text-[10px] font-extrabold uppercase tracking-wider lg:inline"
        style={{ color: endsInColor }}
      >
        {isBn ? 'শেষ হবে:' : 'Ends in:'}
      </span>
      <div className="flex items-center gap-1 sm:gap-1.5">
        {boxes.map((b, i) => (
          <div key={b.l} className="flex items-center gap-1 sm:gap-1.5">
            <div
              className="flex min-w-[34px] flex-col items-center px-1.5 py-1 sm:min-w-[48px] sm:px-2 sm:py-1.5"
              style={boxInline}
            >
              <span
                className="font-mono text-xs font-black leading-none tabular-nums sm:text-base"
                style={{ color: digitColor }}
              >
                {b.v}
              </span>
              <span className="mt-0.5 text-[7px] font-extrabold tracking-wider sm:text-[9px]" style={{ color: unitColor }}>
                {b.l}
              </span>
            </div>
            {i < boxes.length - 1 && (
              <span className="text-xs font-black sm:text-sm" style={{ color: colonColor }}>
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
 * Wide, Sleek Low-Height Flash Campaign Header Banner (matches Admin CRM strip on both Desktop & Phone!)
 * Powered by multi-stop Photoshop Blur / Transparency gradient effects.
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
  const focalX = Number.isFinite(Number(cfg.imageFocalX)) ? Number(cfg.imageFocalX) : 50;
  const focalY = Number.isFinite(Number(cfg.imageFocalY)) ? Number(cfg.imageFocalY) : 50;
  const imgFit = cfg.imageFit === 'contain' ? 'contain' : 'cover';

  const fx = computePhotoshopEffectCss({ ...cfg, enabled: true });

  const badgeText = cfg.badgeTextColor || '#FDE047';
  const badgeBg = cfg.badgeBgColor ? hexToRgba(cfg.badgeBgColor, 0.55) : 'rgba(0,0,0,0.28)';
  const badgeBorder = cfg.badgeBorderColor ? hexToRgba(cfg.badgeBorderColor, 0.65) : 'rgba(253,224,71,0.5)';
  const titleColor = cfg.titleColor || '#FFFFFF';
  const subtitleColor = cfg.subtitleColor || '#FCE7F3';

  return (
    <div
      className="relative mb-4 overflow-hidden rounded-[18px] border border-[#F2E4C6]/45 px-3 py-2.5 shadow-[0_14px_30px_-12px_rgba(75,0,75,0.45)] sm:mb-5 sm:rounded-[22px] sm:px-6 sm:py-3.5"
      style={{
        background: hasImage
          ? '#FAF8F4'
          : `linear-gradient(105deg, #3A003A 0%, ${sale.banner_color || '#7C027C'} 46%, #D9266E 88%, #F97316 100%)`,
      }}
    >
      {/* Layer 1: Uploaded / Cropped crisp banner image */}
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

      {/* Layer 2: Multi-stop Photoshop Gradient Blur Layer */}
      {hasImage && fx.hasBlur && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={
            fx.blurMask
              ? { maskImage: fx.blurMask, WebkitMaskImage: fx.blurMask }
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
              filter: `blur(${fx.blurPx}px)`,
            }}
          />
          {fx.blurTintGradient && (
            <div className="absolute inset-0" style={{ background: fx.blurTintGradient }} />
          )}
        </div>
      )}

      {/* Layer 3: Multi-stop Photoshop Transparency / Color Gradient Layer */}
      {fx.hasColorOverlay && fx.colorGradient && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: fx.colorGradient }}
        />
      )}

      {/* Subtle shimmer when default gradient */}
      {!hasImage && (
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-30 blur-2xl"
          style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
        />
      )}

      {/* Wide low-height horizontal bar on BOTH phone and desktop */}
      <div className="relative z-10 flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="min-w-0 flex-1">
          <div
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.14em] sm:gap-1.5 sm:px-3 sm:py-0.5 sm:text-[10px]"
            style={{
              color: badgeText,
              backgroundColor: badgeBg,
              border: `1px solid ${badgeBorder}`,
            }}
          >
            <Zap className="h-2.5 w-2.5 sm:h-3 sm:w-3" style={{ color: badgeText, fill: badgeText }} />
            <span>{isBn ? 'লাইভ ফ্ল্যাশ ডিল' : 'LIVE FLASH DEALS'}</span>
          </div>

          <h2
            className="mt-1 flex items-center gap-1.5 truncate font-serif text-sm font-black tracking-tight sm:mt-1.5 sm:text-2xl"
            style={{ color: titleColor }}
          >
            <Flame className="hidden h-5 w-5 shrink-0 sm:inline" style={{ color: badgeText }} />
            <span className="truncate">{sale.name || fallbackTitle}</span>
          </h2>

          {sale.banner_text && (
            <p className="mt-0.5 truncate text-[10px] font-medium sm:text-xs" style={{ color: subtitleColor }}>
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
              className="relative overflow-hidden rounded-[28px] border-2 border-[#E9D0A8] bg-gradient-to-b from-[#FFF7FA] via-[#FAF8F4] to-white p-3 shadow-[0_24px_60px_-20px_rgba(131,2,131,0.22)] sm:p-6"
            >
              {/* Sleek Wide Low-Height Photoshop-Customizable Flash Campaign Banner */}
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
