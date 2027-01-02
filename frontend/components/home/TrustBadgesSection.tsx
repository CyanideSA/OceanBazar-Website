'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { ShieldCheck } from 'lucide-react';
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
  const isBn = locale === 'bn';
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
    <section
      className="border-y border-[#EFE1C6] bg-gradient-to-b from-[#FAF8F4] to-white"
      data-ob-trust-badges={String(visible.length)}
    >
      <div className="container-tight py-8 sm:py-12">
        <div className="mb-5 flex items-center gap-2 sm:mb-6">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#4B004B] text-[#FDE047] shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <h2 className="font-serif text-lg font-extrabold tracking-tight text-[#4B004B] sm:text-2xl">
            {isBn ? 'বিশ্বাসের সাথে কেনাকাটা করুন' : 'Shop by trust'}
          </h2>
        </div>

        {/* Always 2-column side-by-side layout on both phone and desktop */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {visible.map((badge) => {
            const color = safeBadgeColor(badge.color);
            const name = isBn ? badge.nameBn || badge.nameEn : badge.nameEn || badge.nameBn;
            const description = isBn
              ? badge.descriptionBn || badge.descriptionEn
              : badge.descriptionEn || badge.descriptionBn;
            return (
              <Link
                key={badge.id || badge.slug}
                href={`/${locale}/products?trustBadge=${encodeURIComponent(badge.slug)}`}
                className="group flex flex-col items-start gap-3 rounded-[22px] border border-[#EFE1C6] bg-white p-3.5 shadow-[0_8px_24px_-14px_rgba(75,0,75,0.14)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C9A86A] hover:shadow-[0_16px_34px_-14px_rgba(131,2,131,0.24)] sm:flex-row sm:items-center sm:gap-4 sm:p-5"
              >
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FAF8F4] ring-1 ring-[#F2E4C6] transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14"
                  style={{ color }}
                >
                  <TrustBadgeIcon iconKey={badge.iconKey || badge.icon} iconUrl={badge.iconUrl} className="h-5 w-5 sm:h-6 sm:w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-[#1E1326] transition-colors group-hover:text-[#830283] sm:text-base">
                    {name}
                  </span>
                  {description ? (
                    <span className="mt-0.5 block line-clamp-2 text-xs leading-snug text-[#5F4B6B] sm:text-sm">
                      {description}
                    </span>
                  ) : null}
                  <span className="mt-1.5 inline-flex items-center rounded-full bg-[#FAF5FF] px-2.5 py-0.5 text-[11px] font-bold text-[#830283] border border-[#E9D5FF]">
                    {badge.productCount} {isBn ? 'টি পণ্য' : badge.productCount === 1 ? 'product' : 'products'}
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
