'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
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
      className="section-padding border-y border-[#EAE0D0] bg-[#FAF8F4]"
      data-ob-top-brands={String(displayed.length)}
    >
      <div className="container-tight">
        <div className="mb-6 flex items-end justify-between gap-3 sm:mb-8">
          <h2 className="font-serif text-2xl font-bold tracking-tight text-[#4B004B] sm:text-3xl">
            {isBn ? 'অফিশিয়াল ব্র্যান্ডসমূহ' : 'Official Brands'}
          </h2>

          <Link
            href={`/${locale}/products/top-brands`}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#4B004B] underline-offset-4 transition hover:text-[#830283] hover:underline sm:text-sm"
          >
            {t('viewAll')}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Single-layer crisp white brand cards — zero box-in-box nesting, white JPEGs blend seamlessly */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 xl:grid-cols-8">
          {isLoading
            ? Array.from({ length: HOME_BRAND_COUNT }).map((_, i) => (
                <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#EFE7DA] sm:h-36" />
              ))
            : displayed.map((b) => {
                const name = isBn ? (b.nameBn || b.nameEn) : b.nameEn;
                return (
                  <Link
                    key={b.id}
                    href={`/${locale}/products?brand=${encodeURIComponent(b.slug)}`}
                    className={cn(
                      'group flex flex-col items-center justify-between rounded-2xl border border-[#EAE0D0] bg-white px-3 py-4 text-center',
                      'transition-all duration-200 hover:-translate-y-0.5 hover:border-[#9A742A] hover:shadow-[0_12px_24px_-16px_rgba(75,0,75,0.28)]',
                    )}
                    title={name}
                  >
                    <div className="flex h-16 w-full items-center justify-center transition-transform duration-200 group-hover:scale-[1.04] sm:h-20">
                      <BrandLogoThumb logoUrl={b.logoUrl} initialsSource={name} />
                    </div>
                    <span className="mt-2.5 line-clamp-1 text-xs font-bold text-[#4B004B] transition-colors group-hover:text-[#830283]">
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
