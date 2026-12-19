'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { trustBadgesApi } from '@/lib/api';
import TrustBadgeIcon, { safeBadgeColor } from '@/components/shared/TrustBadgeIcon';

type PublicBadge = {
  id: string;
  slug: string;
  nameEn?: string;
  nameBn?: string;
  descriptionEn?: string;
  descriptionBn?: string;
  iconKey?: string;
  icon?: string;
  iconUrl?: string | null;
  color?: string | null;
  showOnHome?: boolean;
  productCount?: number;
};

export default function TrustBadgesSection({ initialBadges }: { initialBadges?: PublicBadge[] }) {
  const locale = useLocale();
  const [badges, setBadges] = useState<PublicBadge[]>(() => (Array.isArray(initialBadges) ? initialBadges : []));

  useEffect(() => {
    let cancelled = false;
    trustBadgesApi.list()
      .then((res) => {
        const list = Array.isArray(res.data?.badges) ? res.data.badges : [];
        if (!cancelled) setBadges(list);
      })
      .catch(() => {
        /* keep initialBadges on network failure */
      });
    return () => { cancelled = true; };
  }, []);

  const visible = badges.filter((badge) => badge.showOnHome !== false && (badge.productCount ?? 0) > 0);
  if (!visible.length) return null;

  return (
    <section className="border-y border-stone-200 bg-white" data-ob-trust-badges={String(visible.length)}>
      <div className="container-tight py-6 sm:py-8">
        <h2 className="mb-4 text-sm font-semibold tracking-wide text-stone-900">
          {locale === 'bn' ? 'বিশ্বাসের ব্যাজ' : 'Shop by trust'}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {visible.map((badge) => {
            const color = safeBadgeColor(badge.color);
            const name = locale === 'bn' ? badge.nameBn || badge.nameEn : badge.nameEn || badge.nameBn;
            const description = locale === 'bn'
              ? badge.descriptionBn || badge.descriptionEn
              : badge.descriptionEn || badge.descriptionBn;
            return (
              <Link
                key={badge.id || badge.slug}
                href={`/${locale}/products?trustBadge=${encodeURIComponent(badge.slug)}`}
                className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 transition hover:border-emerald-300 hover:bg-emerald-50"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white"
                  style={{ color }}
                >
                  <TrustBadgeIcon iconKey={badge.iconKey || badge.icon} iconUrl={badge.iconUrl} className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-stone-900">{name}</span>
                  {description ? (
                    <span className="mt-0.5 block text-xs leading-snug text-stone-600 line-clamp-2">{description}</span>
                  ) : null}
                  <span className="mt-1 block text-[11px] font-medium text-stone-500">
                    {badge.productCount} {locale === 'bn' ? 'পণ্য' : badge.productCount === 1 ? 'product' : 'products'}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
