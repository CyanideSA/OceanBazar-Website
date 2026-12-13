'use client';

import HeroSection from '@/components/layout/HeroSection';
import FrequentlySearched from '@/components/home/FrequentlySearched';
import ProductBanners from '@/components/home/ProductBanners';
import TopBrandsRow from '@/components/home/TopBrandsRow';
import ProductSection from '@/components/home/ProductSection';
import TrustBadgeStrip from '@/components/shared/TrustBadgeStrip';
import ShopTheEdit from '@/components/home/ShopTheEdit';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import type { HomeCatalog } from '@/lib/fetchHomeCatalog';

export default function HomePageContent({ catalog }: { catalog?: HomeCatalog }) {
  const settings = catalog as HomeCatalog & {
    testimonials?: never;
    testimonialCarouselMs?: number;
    trustBadges?: unknown[];
    frequentlySearched?: unknown;
    homepageEdits?: unknown;
  };

  return (
    <div className="bg-background" data-ob-ssr-products={String(
      Object.values(catalog?.sections ?? {}).reduce((n, s) => n + (s?.products?.length ?? 0), 0)
    )}>
      <HeroSection
        initial={{
          heroSlides: (catalog?.heroSlides as never) || [],
          defaultBannerRotationMs: catalog?.defaultBannerRotationMs || 6000,
        }}
      />
      <ProductBanners />
      <FrequentlySearched initialTerms={settings?.frequentlySearched} />
      <ShopTheEdit initialEdits={settings?.homepageEdits} />
      <TopBrandsRow initialBrands={catalog?.brands} />
      <ProductSection titleKey="featured" initialProducts={catalog?.sections?.featured?.products} />
      <ProductSection titleKey="bestRated" initialProducts={catalog?.sections?.bestRated?.products} />
      <ProductSection titleKey="trending" initialProducts={catalog?.sections?.trending?.products} />
      <TrustBadgeStrip badges={settings?.trustBadges} />
      <HomeTestimonials
        testimonials={settings?.testimonials}
        carouselMs={settings?.testimonialCarouselMs}
      />
    </div>
  );
}
