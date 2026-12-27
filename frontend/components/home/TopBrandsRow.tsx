'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Award } from 'lucide-react';
import { productsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import BrandLogoThumb from '@/components/home/BrandLogoThumb';

type TopBrandRow = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  logoUrl: string | null;
  totalClicks?: number;
};

const HOME_BRAND_COUNT = 8;

export default function TopBrandsRow({ initialBrands }: { initialBrands?: TopBrandRow[] }) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const t = useTranslations('home.brands');

  const { data, isLoading } = useQuery({
    queryKey: ['products-top-brands'],
    queryFn: () => productsApi.topBrands().then((r) => r.data as { brands: TopBrandRow[] }),
    staleTime: 5 * 60_000,
    initialData: initialBrands?.length ? { brands: initialBrands } : undefined,
  });

  // Backend returns brands sorted left-to-right from highest to lowest total product clicks
  const displayed = (data?.brands ?? initialBrands ?? []).slice(0, HOME_BRAND_COUNT);

  if (!isLoading && displayed.length < 1) return null;

  return (
    <section
      className="section-padding border-y border-[#EFE1C6] bg-gradient-to-b from-[#FAF8F4] via-white to-[#FAF8F4]"
      data-ob-top-brands={String(displayed.length)}
    >
      <div className="container-tight">
        <div className="mb-5 flex items-center justify-between gap-3 sm:mb-7">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#9A742A]">
              <Award className="h-3.5 w-3.5 text-[#D9266E]" />
              {isBn ? 'জনপ্রিয় ব্র্যান্ডসমূহ' : 'Most Clicked Brands'}
            </span>
            <h2 className="mt-1 font-serif text-xl font-extrabold tracking-tight text-[#4B004B] sm:text-3xl">
              {t('title')}
            </h2>
          </div>

          <Link
            href={`/${locale}/products/top-brands`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DFC79E] bg-white px-4 py-2 text-xs font-extrabold text-[#4B004B] shadow-sm transition hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF5FF] sm:text-sm"
          >
            {t('viewAll')}
            <ArrowRight className="h-4 w-4 text-[#D9266E]" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-4 xl:grid-cols-8">
          {isLoading
            ? Array.from({ length: HOME_BRAND_COUNT }).map((_, i) => (
                <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#F3EAE0] sm:h-36" />
              ))
            : displayed.map((b) => {
                const name = isBn ? (b.nameBn || b.nameEn) : b.nameEn;
                return (
                  <Link
                    key={b.id}
                    href={`/${locale}/products?brand=${encodeURIComponent(b.slug)}`}
                    className={cn(
                      'group flex flex-col items-center justify-between overflow-hidden rounded-[22px] border border-[#EFE1C6] bg-white p-3.5 text-center shadow-[0_8px_22px_-14px_rgba(75,0,75,0.16)]',
                      'transition-all duration-300 hover:-translate-y-1 hover:border-[#C9A86A] hover:shadow-[0_18px_36px_-14px_rgba(131,2,131,0.24)] sm:p-4',
                    )}
                    title={name}
                  >
                    <div className="flex h-20 w-full items-center justify-center rounded-2xl bg-[#FAF8F4] p-2.5 ring-1 ring-[#F2E4C6]/60 transition-transform duration-300 group-hover:scale-105 sm:h-24">
                      <BrandLogoThumb logoUrl={b.logoUrl} initialsSource={name} />
                    </div>
                    <span className="mt-2.5 line-clamp-1 text-xs font-extrabold text-[#261430] transition-colors group-hover:text-[#830283] sm:text-sm">
                      {name}
                    </span>
                  </Link>
                );
              })}
        </div>
      </div>
    </section>
  );
}
