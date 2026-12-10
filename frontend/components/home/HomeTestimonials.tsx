'use client';

import { useEffect, useMemo, useState, type Ref } from 'react';
import { useTranslations } from 'next-intl';
import { Quote } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useScrollCinemaReveal } from '@/lib/useScrollCinemaReveal';
import { OB_SESSION_REVEAL } from '@/lib/sessionReveal';

export type HomeTestimonial = {
  name?: string;
  title?: string;
  quote?: string;
  comment?: string;
  rating?: number;
  verified?: boolean;
  avatarUrl?: string;
};

export default function HomeTestimonials({
  testimonials = [],
  carouselMs = 6000,
}: {
  testimonials?: HomeTestimonial[];
  carouselMs?: number;
}) {
  const t = useTranslations('home');
  const items = useMemo(
    () =>
      (Array.isArray(testimonials) ? testimonials : []).filter((item) => {
        const quote = String(item?.quote || item?.comment || '').trim();
        const name = String(item?.name || '').trim();
        return Boolean(quote || name);
      }),
    [testimonials]
  );
  const [active, setActive] = useState(0);
  const { ref, revealed, prepared } = useScrollCinemaReveal({
    sessionKey: OB_SESSION_REVEAL.testimonials,
    rootMargin: '0px 0px -10% 0px',
  });

  useEffect(() => {
    if (items.length < 2) return;
    const ms = Number(carouselMs) > 1000 ? Number(carouselMs) : 6000;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [items.length, carouselMs]);


  if (items.length < 1) return null;

  const current = items[Math.min(active, items.length - 1)];
  const quote = String(current.quote || current.comment || '').trim();
  const rating = Math.max(0, Math.min(5, Number(current.rating) || 5));
  const revealAttr = prepared ? (revealed ? 'in' : 'pending') : undefined;

  return (
    <section
      ref={ref as Ref<HTMLElement>}
      className={cn(
        'ob-cinema-reveal section-padding bg-gradient-to-b from-muted/10 to-transparent'
      )}
      data-ob-testimonials={String(items.length)}
      data-ob-reveal={revealAttr}
    >
      <div className="container-tight">
        <p className="ob-cinema-reveal__item mb-1 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-primary" style={{ ['--ob-stagger' as string]: 0 }}>
          {t('testimonialsEyebrow')}
        </p>
        <h2
          className="ob-cinema-reveal__item font-display mb-8 text-center text-xl font-bold tracking-tight text-foreground sm:text-2xl"
          style={{ ['--ob-stagger' as string]: 1 }}
        >
          {t('testimonials')}
        </h2>
        <figure
          className="ob-cinema-reveal__item mx-auto max-w-2xl rounded-3xl border border-primary/15 bg-card/90 px-6 py-8 text-center shadow-soft sm:px-10"
          style={{ ['--ob-stagger' as string]: 2 }}
        >
          <Quote className="mx-auto mb-4 h-6 w-6 text-primary/50" />
          <p className="mb-3 text-amber-500 tracking-[0.18em]" aria-hidden>
            {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
          </p>
          <blockquote className="text-lg font-medium leading-relaxed text-foreground sm:text-xl">
            {quote ? `“${quote}”` : null}
          </blockquote>
          <figcaption className="mt-6 flex items-center justify-center gap-3 text-sm text-muted-foreground">
            {current.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.avatarUrl}
                alt=""
                className="h-10 w-10 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {(current.name || 'B').slice(0, 1).toUpperCase()}
              </span>
            )}
            <span>
              <strong className="block text-foreground">{current.name || 'Verified customer'}</strong>
              {current.title ? <span>{current.title}</span> : null}
              {current.verified ? (
                <span className="ml-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  {t('testimonialVerified')}
                </span>
              ) : null}
            </span>
          </figcaption>
        </figure>
        {items.length > 1 ? (
          <div className="ob-cinema-reveal__item mt-5 flex justify-center gap-2" style={{ ['--ob-stagger' as string]: 3 }}>
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Testimonial ${i + 1}`}
                className={`h-2 rounded-full transition-all ${
                  i === active ? 'w-6 bg-primary' : 'w-2 bg-border'
                }`}
                onClick={() => setActive(i)}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
