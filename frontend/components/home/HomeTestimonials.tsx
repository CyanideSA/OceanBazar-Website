'use client';

import { useEffect, useMemo, useState, type Ref } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Quote, ShieldCheck, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useScrollCinemaReveal } from '@/lib/useScrollCinemaReveal';
import { OB_SESSION_REVEAL } from '@/lib/sessionReveal';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';

export type HomeTestimonial = {
  id?: string;
  name?: string;
  nameBn?: string;
  title?: string;
  titleEn?: string;
  titleBn?: string;
  quote?: string;
  quoteEn?: string;
  quoteBn?: string;
  comment?: string;
  city?: string;
  rating?: number;
  verified?: boolean;
  avatarUrl?: string;
  photoUrl?: string;
  productId?: string;
  enabled?: boolean;
  sortOrder?: number;
};

function pickLocale(locale: string, en?: string, bn?: string, fallback?: string) {
  const isBn = locale === 'bn' || locale.startsWith('bn-');
  if (isBn) return (bn || en || fallback || '').trim();
  return (en || fallback || bn || '').trim();
}

function Card({
  item,
  locale,
  shopLabel,
}: {
  item: HomeTestimonial;
  locale: string;
  shopLabel: string;
}) {
  const name = pickLocale(locale, item.name, item.nameBn, item.name);
  const title = pickLocale(locale, item.titleEn || item.title, item.titleBn, item.title);
  const quote = pickLocale(locale, item.quoteEn || item.quote || item.comment, item.quoteBn, item.quote || item.comment);
  const rating = Math.max(0, Math.min(5, Number(item.rating) || 5));
  const avatar = item.avatarUrl || item.photoUrl;
  const initial = (name || '?').slice(0, 1).toUpperCase();

  return (
    <figure className="flex w-[min(92vw,22rem)] shrink-0 flex-col rounded-2xl border border-[#F2E4C6] bg-[#FAF8F4] p-5 text-left shadow-soft sm:w-[22rem]">
      <Quote className="mb-3 h-5 w-5 text-[#C9A86A]" aria-hidden />
      <div className="mb-3 flex gap-0.5" aria-label={`${rating} of 5 stars`}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={cn('h-3.5 w-3.5', i < rating ? 'fill-[#C9A86A] text-[#C9A86A]' : 'text-[#E8DFD0]')}
          />
        ))}
      </div>
      <blockquote className="flex-1 text-sm leading-relaxed text-[#4B004B]">
        {quote ? `“${quote}”` : null}
      </blockquote>
      <figcaption className="mt-4 flex items-center gap-3 border-t border-[#F2E4C6]/70 pt-4">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2E4C6] text-sm font-bold text-[#4B004B]">
            {initial}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#4B004B]">{name}</p>
          <p className="truncate text-xs text-[#4B004B]/70">
            {[title, item.city].filter(Boolean).join(' · ')}
          </p>
          {item.verified !== false ? (
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <ShieldCheck className="h-3 w-3" aria-hidden />
              Verified buyer
            </p>
          ) : null}
        </div>
        {item.productId ? (
          <Link
            href={`/${locale}/product/${item.productId}`}
            className="shrink-0 rounded-full border border-[#C9A86A]/60 px-2.5 py-1 text-[11px] font-semibold text-[#4B004B] hover:bg-[#F2E4C6]/50"
          >
            {shopLabel}
          </Link>
        ) : null}
      </figcaption>
    </figure>
  );
}

export default function HomeTestimonials({
  testimonials = [],
  carouselMs = 6000,
}: {
  testimonials?: HomeTestimonial[];
  carouselMs?: number;
}) {
  const t = useTranslations('home');
  const locale = useLocale();
  const { settings } = useStorefrontSettings();
  const statsLabel = String(settings?.testimonialStatsLabel || '').trim();

  const items = useMemo(() => {
    const raw = Array.isArray(testimonials) && testimonials.length > 0
      ? testimonials
      : Array.isArray(settings?.testimonials)
        ? (settings.testimonials as HomeTestimonial[])
        : [];
    return [...raw]
      .filter((item) => item && item.enabled !== false)
      .filter((item) => {
        const quote = pickLocale(locale, item.quoteEn || item.quote || item.comment, item.quoteBn, item.quote || item.comment);
        const name = pickLocale(locale, item.name, item.nameBn, item.name);
        return Boolean(quote || name);
      })
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
  }, [testimonials, settings?.testimonials, locale]);

  const avg =
    items.length > 0
      ? items.reduce((s, it) => s + Math.max(0, Math.min(5, Number(it.rating) || 5)), 0) / items.length
      : 0;

  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mobilePaused, setMobilePaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const { ref, revealed, prepared } = useScrollCinemaReveal({
    sessionKey: OB_SESSION_REVEAL.testimonials,
    rootMargin: '0px 0px -10% 0px',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setReducedMotion(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true);
  }, []);

  const ms = Number(carouselMs) >= 2500 ? Number(carouselMs) : Number(carouselMs) > 1000 ? Number(carouselMs) : 6000;

  useEffect(() => {
    if (reducedMotion || items.length < 2 || paused) return;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [items.length, ms, paused, reducedMotion]);

  if (items.length < 1) return null;

  const revealAttr = prepared ? (revealed ? 'in' : 'pending') : undefined;
  const rowA = [...items, ...items];
  const rowB = [...items].reverse().concat([...items].reverse());
  const shopLabel = locale === 'bn' ? 'এটি কিনুন' : 'Shop this';
  const ctaLabel = locale === 'bn' ? 'এখনই কেনাকাটা করুন' : 'Shop bestsellers';
  const eyebrow = locale === 'bn' ? 'আমাদের কাস্টমাররা বলছেন' : 'Loved by our customers';

  return (
    <section
      ref={ref as Ref<HTMLElement>}
      className={cn('ob-cinema-reveal section-padding bg-gradient-to-b from-[#FAF8F4] to-transparent')}
      data-ob-testimonials={String(items.length)}
      data-ob-reveal={revealAttr}
      aria-roledescription="carousel"
      aria-label={t('testimonials')}
    >
      <div className="container-tight">
        <p
          className="ob-cinema-reveal__item mb-1 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-[#4B004B]"
          style={{ ['--ob-stagger' as string]: 0 }}
        >
          {eyebrow}
        </p>
        <h2
          className="ob-cinema-reveal__item font-display mb-3 text-center text-xl font-bold tracking-tight text-[#4B004B] sm:text-2xl"
          style={{ ['--ob-stagger' as string]: 1 }}
        >
          {t('testimonials')}
        </h2>
        {(statsLabel || avg > 0) && (
          <p
            className="ob-cinema-reveal__item mb-8 flex items-center justify-center gap-2 text-center text-sm text-[#4B004B]/80"
            style={{ ['--ob-stagger' as string]: 2 }}
          >
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F2E4C6] bg-white/80 px-3 py-1 font-semibold">
              <Star className="h-3.5 w-3.5 fill-[#C9A86A] text-[#C9A86A]" aria-hidden />
              {avg.toFixed(1)}/5
              {statsLabel ? ` · ${statsLabel}` : null}
            </span>
          </p>
        )}

        {/* Desktop: dual marquee */}
        {!reducedMotion ? (
          <div
            className="ob-cinema-reveal__item relative hidden overflow-hidden md:block"
            style={{ ['--ob-stagger' as string]: 3 }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
          >
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#FAF8F4] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#FAF8F4] to-transparent" />
            <div
              className={cn('mb-4 flex w-max gap-4', paused ? '[animation-play-state:paused]' : '')}
              style={{ animation: `ob-testi-marquee ${Math.max(28, items.length * 8)}s linear infinite` }}
            >
              {rowA.map((item, i) => (
                <Card key={`a-${item.id || i}`} item={item} locale={locale} shopLabel={shopLabel} />
              ))}
            </div>
            <div
              className={cn('flex w-max gap-4', paused ? '[animation-play-state:paused]' : '')}
              style={{ animation: `ob-testi-marquee-rev ${Math.max(32, items.length * 9)}s linear infinite` }}
            >
              {rowB.map((item, i) => (
                <Card key={`b-${item.id || i}`} item={item} locale={locale} shopLabel={shopLabel} />
              ))}
            </div>
            <style>{`
              @keyframes ob-testi-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
              @keyframes ob-testi-marquee-rev { from { transform: translateX(-50%); } to { transform: translateX(0); } }
            `}</style>
          </div>
        ) : (
          <div className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3">
            {items.map((item, i) => (
              <Card key={item.id || i} item={item} locale={locale} shopLabel={shopLabel} />
            ))}
          </div>
        )}

        {/* Mobile: smooth dual marquee (matching desktop) */}
        {!reducedMotion ? (
          <div
            className="ob-cinema-reveal__item relative overflow-hidden md:hidden"
            style={{ ['--ob-stagger' as string]: 3 }}
            onTouchStart={() => setMobilePaused(true)}
            onTouchEnd={() => setMobilePaused(false)}
            onTouchCancel={() => setMobilePaused(false)}
            onFocusCapture={() => setMobilePaused(true)}
            onBlurCapture={() => setMobilePaused(false)}
          >
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#FAF8F4] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#FAF8F4] to-transparent" />
            <div
              className={cn('mb-3 flex w-max gap-3', mobilePaused ? '[animation-play-state:paused]' : '')}
              style={{ animation: `ob-testi-marquee-m ${Math.max(24, items.length * 7)}s linear infinite` }}
            >
              {rowA.map((item, i) => (
                <Card key={`ma-${item.id || i}`} item={item} locale={locale} shopLabel={shopLabel} />
              ))}
            </div>
            <div
              className={cn('flex w-max gap-3', mobilePaused ? '[animation-play-state:paused]' : '')}
              style={{ animation: `ob-testi-marquee-m-rev ${Math.max(28, items.length * 8)}s linear infinite` }}
            >
              {rowB.map((item, i) => (
                <Card key={`mb-${item.id || i}`} item={item} locale={locale} shopLabel={shopLabel} />
              ))}
            </div>
            <style>{`
              @keyframes ob-testi-marquee-m { from { transform: translateX(0); } to { transform: translateX(-50%); } }
              @keyframes ob-testi-marquee-m-rev { from { transform: translateX(-50%); } to { transform: translateX(0); } }
            `}</style>
          </div>
        ) : (
          <div className="ob-cinema-reveal__item md:hidden" style={{ ['--ob-stagger' as string]: 3 }}>
            <div
              className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              aria-live="polite"
            >
              {items.map((item, i) => (
                <div
                  key={item.id || i}
                  className="snap-center"
                  style={{ scrollSnapAlign: 'center' }}
                  aria-hidden={i !== active}
                >
                  <Card item={item} locale={locale} shopLabel={shopLabel} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="ob-cinema-reveal__item mt-8 flex justify-center" style={{ ['--ob-stagger' as string]: 4 }}>
          <Link
            href={`/${locale}/products?collection=best-rated`}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#4B004B] px-6 py-3 text-sm font-semibold text-[#FAF8F4] shadow-soft transition hover:brightness-110"
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
