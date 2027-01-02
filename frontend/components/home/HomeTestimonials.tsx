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
  const rawTitle = pickLocale(locale, item.titleEn || item.title, item.titleBn, item.title);
  // Avoid duplicating "Verified buyer" when title itself says "Verified Buyer"
  const cleanTitle = /^verified\s*buyer$/i.test(rawTitle) ? '' : rawTitle;
  const quote = pickLocale(locale, item.quoteEn || item.quote || item.comment, item.quoteBn, item.quote || item.comment);
  const rating = Math.max(0, Math.min(5, Number(item.rating) || 5));
  const avatar = item.avatarUrl || item.photoUrl;
  const initial = (name || '?').slice(0, 1).toUpperCase();
  const metaLine = [cleanTitle, item.city].filter(Boolean).join(' · ');

  return (
    <figure className="flex h-full w-[min(86vw,21rem)] shrink-0 flex-col rounded-2xl border border-[#EADBC0] bg-white p-5 text-left md:w-auto">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex gap-0.5" aria-label={`${rating} of 5 stars`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={cn('h-3.5 w-3.5', i < rating ? 'fill-[#C9A86A] text-[#C9A86A]' : 'text-[#E8DFD0]')}
            />
          ))}
        </div>
        {item.verified !== false ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" aria-hidden />
            {locale === 'bn' ? 'যাচাইকৃত ক্রেতা' : 'Verified'}
          </span>
        ) : null}
      </div>
      <blockquote className="flex-1 text-sm leading-relaxed text-[#3D2A48]">
        {quote ? `“${quote}”` : null}
      </blockquote>
      <figcaption className="mt-4 flex items-center gap-3 border-t border-[#F2E4C6] pt-3.5">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FAF8F4] border border-[#EADBC0] text-xs font-bold text-[#4B004B]">
            {initial}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#4B004B]">{name}</p>
          {metaLine ? (
            <p className="truncate text-xs text-[#6B5A76]">{metaLine}</p>
          ) : null}
        </div>
        {item.productId ? (
          <Link
            href={`/${locale}/product/${item.productId}`}
            className="shrink-0 rounded-lg border border-[#EADBC0] px-2.5 py-1 text-[11px] font-semibold text-[#4B004B] transition-colors hover:border-[#830283] hover:text-[#830283]"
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
    const seenQuotes = new Set<string>();
    return [...raw]
      .filter((item) => item && item.enabled !== false)
      .filter((item) => {
        const quote = pickLocale(locale, item.quoteEn || item.quote || item.comment, item.quoteBn, item.quote || item.comment);
        const name = pickLocale(locale, item.name, item.nameBn, item.name);
        if (!quote && !name) return false;
        const key = `${name.toLowerCase()}::${quote.toLowerCase().slice(0, 48)}`;
        if (seenQuotes.has(key)) return false;
        seenQuotes.add(key);
        return true;
      })
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))
      .slice(0, 6);
  }, [testimonials, settings?.testimonials, locale]);

  const avg =
    items.length > 0
      ? items.reduce((s, it) => s + Math.max(0, Math.min(5, Number(it.rating) || 5)), 0) / items.length
      : 0;

  const { ref, revealed, prepared } = useScrollCinemaReveal({
    sessionKey: OB_SESSION_REVEAL.testimonials,
    rootMargin: '0px 0px -10% 0px',
  });

  if (items.length < 1) return null;

  const revealAttr = prepared ? (revealed ? 'in' : 'pending') : undefined;
  const shopLabel = locale === 'bn' ? 'দেখুন' : 'View';

  return (
    <section
      ref={ref as Ref<HTMLElement>}
      className="ob-cinema-reveal section-padding border-t border-[#EADBC0]/70 bg-[#FAF8F4]"
      data-ob-testimonials={String(items.length)}
      data-ob-reveal={revealAttr}
      aria-label={t('testimonials')}
    >
      <div className="container-tight">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3 border-b border-[#EADBC0]/80 pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold tracking-tight text-[#4B004B] sm:text-3xl">
              {t('testimonials')}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B5A76] sm:text-sm">
              {locale === 'bn' ? 'সারা বাংলাদেশ থেকে আমাদের ক্রেতাদের অভিজ্ঞতা' : 'Real notes from verified Blooming Buy shoppers'}
            </p>
          </div>
          {(statsLabel || avg > 0) && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B004B]">
              <Star className="h-4 w-4 fill-[#C9A86A] text-[#C9A86A]" aria-hidden />
              <span>{avg.toFixed(1)}/5</span>
              {statsLabel ? <span className="text-[#6B5A76]">· {statsLabel}</span> : null}
            </div>
          )}
        </div>

        {/* Desktop: Clean static 3-column editorial review grid (zero duplicate cards) */}
        <div className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
          {items.map((item, i) => (
            <Card key={item.id || i} item={item} locale={locale} shopLabel={shopLabel} />
          ))}
        </div>

        {/* Mobile: Native smooth horizontal snap-scroll strip */}
        <div className="md:hidden">
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item, i) => (
              <div key={item.id || i} className="snap-start">
                <Card item={item} locale={locale} shopLabel={shopLabel} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
