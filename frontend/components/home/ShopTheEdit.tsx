'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowUpRight } from 'lucide-react';

const FALLBACK = [
  { key: 'nails', titleEn: 'Nails', titleBn: 'নেলস', query: 'nails', imageUrl: '', wash: 'from-fuchsia-100/80 via-white to-violet-50' },
  { key: 'tops', titleEn: 'Tops', titleBn: 'টপস', query: 'tops', imageUrl: '', wash: 'from-violet-100/80 via-white to-indigo-50' },
  { key: 'masks', titleEn: 'Sheet Masks', titleBn: 'শিট মাস্ক', query: 'sheet mask', imageUrl: '', wash: 'from-rose-100/70 via-white to-purple-50' },
];

type EditBox = {
  key?: string;
  titleEn?: string;
  titleBn?: string;
  title?: string;
  query?: string;
  href?: string;
  link?: string;
  imageUrl?: string;
  wash?: string;
};

export default function ShopTheEdit({ initialEdits }: { initialEdits?: unknown }) {
  const locale = useLocale();
  const t = useTranslations('home.edit');
  const edits: EditBox[] = Array.isArray(initialEdits) && initialEdits.length
    ? (initialEdits as EditBox[])
    : FALLBACK;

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
        {edits.map((item, idx) => {
          const title = locale === 'bn'
            ? (item.titleBn || item.title || item.titleEn || '')
            : (item.titleEn || item.title || item.titleBn || '');
          const href = item.href || item.link || `/${locale}/products?search=${encodeURIComponent(item.query || title)}`;
          return (
            <Link
              key={item.key || title || idx}
              href={href}
              className={`group relative overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br ${item.wash || FALLBACK[idx % FALLBACK.length].wash} p-6 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-soft-lg`}
            >
              {item.imageUrl ? (
                <img src={item.imageUrl} alt="" className="mb-4 h-28 w-full rounded-2xl object-cover" />
              ) : null}
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary/80">{t('label')}</p>
              <h3 className="font-display mt-3 text-3xl text-foreground">{title}</h3>
              <span className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                {t('shop')}
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
