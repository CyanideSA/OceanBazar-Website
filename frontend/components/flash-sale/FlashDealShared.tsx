'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { FlashCampaignBanner } from '@/components/home/HomeFlashDealsSection';
import { cn } from '@/lib/utils';
import {
  calcTimeLeft,
  calcTimeUntil,
  type FlashSaleMeta,
  type TimeLeft,
} from '@/lib/flashDeals';

export function CountdownDigits({
  time,
  labels,
}: {
  time: TimeLeft;
  labels: { hrs: string; min: string; sec: string };
}) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const blocks = [
    { val: pad(time.hours), label: labels.hrs },
    { val: pad(time.minutes), label: labels.min },
    { val: pad(time.seconds), label: labels.sec },
  ];
  return (
    <div className="flex items-center gap-2">
      {blocks.map((b, i) => (
        <div key={b.label} className="flex items-center gap-2">
          <div className="flex min-w-[3.25rem] flex-col items-center rounded-xl border border-[#E5D3B3] bg-gradient-to-b from-[#4B004B] to-[#6E026E] px-2.5 py-2 shadow-md">
            <span className="font-mono text-xl font-black tabular-nums leading-none text-white sm:text-2xl">
              {b.val}
            </span>
            <span className="mt-1 text-[9px] font-bold uppercase tracking-widest text-[#FDE047]">
              {b.label}
            </span>
          </div>
          {i < blocks.length - 1 && (
            <span className="text-xl font-black text-[#D9266E]">:</span>
          )}
        </div>
      ))}
    </div>
  );
}

export function FlashGlowShell({
  sale,
  children,
  className,
}: {
  sale?: FlashSaleMeta | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[28px] border-2 border-[#E9D0A8] bg-gradient-to-b from-[#FFF9FB] via-[#FAF8F4] to-white p-3.5 sm:p-6',
        'shadow-[0_24px_60px_-20px_rgba(131,2,131,0.22)]',
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #D9266E 0%, transparent 70%)' }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #C9A86A 0%, transparent 70%)' }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function FlashSectionHeader({
  sale,
  title,
  subtitle,
}: {
  sale?: FlashSaleMeta | null;
  title: string;
  subtitle: string;
}) {
  const locale = useLocale();
  if (sale) {
    return <FlashCampaignBanner sale={sale} isBn={locale === 'bn'} fallbackTitle={title} />;
  }
  return (
    <div
      className="relative mb-5 overflow-hidden rounded-[20px] border border-[#F2E4C6]/50 px-5 py-4 text-center text-white shadow-lg"
      style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)' }}
    >
      <p className="relative font-serif text-lg font-black uppercase tracking-[0.16em] text-white sm:text-xl">
        🔥 {title}
      </p>
      <p className="relative mt-1 text-xs font-semibold text-[#FCE7F3] sm:text-sm">⏱ {subtitle}</p>
    </div>
  );
}

export function FlashShowMoreButton({
  href,
  className,
}: {
  href: string;
  className?: string;
}) {
  const t = useTranslations('home.flashDeal');
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-[#F2E4C6] px-8 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_26px_-8px_rgba(131,2,131,0.55)] transition-all hover:brightness-110',
        className,
      )}
      style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 52%, #D9266E 100%)' }}
    >
      {t('showMore')}
      <ArrowRight className="h-4 w-4 text-[#FDE047]" />
    </Link>
  );
}

export function LiveCountdownRow({ endsAt }: { endsAt: string }) {
  const t = useTranslations('home.flashDeal');
  const [time, setTime] = useState(() => calcTimeLeft(endsAt));

  useEffect(() => {
    const tick = () => setTime(calcTimeLeft(endsAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  if (time.total <= 0) return null;

  return (
    <div className="mb-5 flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-5">
      <span className="text-xs font-extrabold uppercase tracking-widest text-[#830283]">
        {t('endsIn')}
      </span>
      <CountdownDigits time={time} labels={{ hrs: t('hrs'), min: t('min'), sec: t('sec') }} />
    </div>
  );
}

export function UpcomingCountdownCard({ sale }: { sale: FlashSaleMeta }) {
  const t = useTranslations('flashDealsPage');
  const [time, setTime] = useState(() => calcTimeUntil(sale.starts_at || sale.ends_at));

  useEffect(() => {
    if (!sale.starts_at) return;
    const tick = () => setTime(calcTimeUntil(sale.starts_at!));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sale.starts_at]);

  return (
    <div
      className="rounded-2xl border border-[#E5D3B3] p-5 text-white shadow-lg"
      style={{ background: 'linear-gradient(125deg, #3A003A 0%, #750275 55%, #D9266E 100%)' }}
    >
      <p className="font-serif text-lg font-extrabold text-white">{sale.name}</p>
      {sale.banner_text && <p className="mt-1 text-sm text-[#FCE7F3]">{sale.banner_text}</p>}
      <p className="mt-3 text-xs font-extrabold uppercase tracking-widest text-[#FDE047]">{t('startsIn')}</p>
      <p className="mt-1.5 font-mono text-2xl font-black tabular-nums text-white">
        {String(time.days).padStart(2, '0')}d {String(time.hours).padStart(2, '0')}:
        {String(time.minutes).padStart(2, '0')}:{String(time.seconds).padStart(2, '0')}
      </p>
    </div>
  );
}
