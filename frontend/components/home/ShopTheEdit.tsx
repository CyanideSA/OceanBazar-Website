'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowUpRight } from 'lucide-react';

const EDITS = [
  { key: 'nails', query: 'nails', wash: 'from-fuchsia-100/80 via-white to-violet-50' },
  { key: 'tops', query: 'tops', wash: 'from-violet-100/80 via-white to-indigo-50' },
  { key: 'masks', query: 'sheet mask', wash: 'from-rose-100/70 via-white to-purple-50' },
] as const;

export default function ShopTheEdit() {
  const locale = useLocale();
  const t = useTranslations('home.edit');

  return (
    <section className="container-tight py-8 sm:py-12">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">{t('eyebrow')}</p>
          <h2 className="font-display mt-1 text-2xl text-foreground sm:text-3xl">{t('title')}</h2>
        </div>
        <Link href={`/${locale}/products`} className="hidden text-sm font-semibold text-primary sm:inline">
          {t('viewAll')}
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {EDITS.map((item) => (
          <Link
            key={item.key}
            href={`/${locale}/products?search=${encodeURIComponent(item.query)}`}
            className={`group relative overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br ${item.wash} p-6 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-soft-lg`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary/80">{t('label')}</p>
            <h3 className="font-display mt-3 text-3xl text-foreground">{t(item.key)}</h3>
            <p className="mt-2 max-w-[16rem] text-sm leading-relaxed text-muted-foreground">{t(`${item.key}Body`)}</p>
            <span className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              {t('shop')}
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
