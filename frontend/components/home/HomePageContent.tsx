'use client';

import HeroSection from '@/components/layout/HeroSection';
import FrequentlySearched from '@/components/home/FrequentlySearched';
import ProductBanners from '@/components/home/ProductBanners';
import TopBrandsRow from '@/components/home/TopBrandsRow';
import ProductSection from '@/components/home/ProductSection';
import ShopTheEdit from '@/components/home/ShopTheEdit';
import TrustBadgesSection from '@/components/home/TrustBadgesSection';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import HomeBlogSlideshow from '@/components/home/HomeBlogSlideshow';
import type { HomeCatalog } from '@/lib/fetchHomeCatalog';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';

export default function HomePageContent({ catalog }: { catalog?: HomeCatalog }) {
  const { settings } = useStorefrontSettings(catalog?.settings);

  const testimonials =
    (Array.isArray(catalog?.testimonials) && catalog.testimonials.length > 0
      ? catalog.testimonials
      : settings?.testimonials) || [];
  const carouselMs =
    catalog?.testimonialCarouselMs ||
    Number(settings?.testimonialCarouselMs) ||
    6000;
  const frequentlySearched =
    (Array.isArray(catalog?.frequentlySearched) && catalog.frequentlySearched.length > 0
      ? catalog.frequentlySearched
      : settings?.frequentlySearched) || [];
  const homepageEdits =
    (Array.isArray(catalog?.homepageEdits) && catalog.homepageEdits.length > 0
      ? catalog.homepageEdits
      : settings?.homepageEdits) || [];
  const trustBadges =
    (Array.isArray(catalog?.trustBadges) && catalog.trustBadges.length > 0
      ? catalog.trustBadges
      : []) || [];

  return (
    <div
      className="bg-background"
      data-ob-ssr-products={String(
        Object.values(catalog?.sections ?? {}).reduce((n, s) => n + (s?.products?.length ?? 0), 0),
      )}
    >
      <HeroSection
        initial={{
          heroSlides: (catalog?.heroSlides as never) || [],
          defaultBannerRotationMs: catalog?.defaultBannerRotationMs || 6000,
        }}
      />
      <ProductBanners />
      <FrequentlySearched initialTerms={frequentlySearched as never} />
      <ShopTheEdit initialEdits={homepageEdits as never} />
      <TopBrandsRow initialBrands={catalog?.brands} />
      <ProductSection titleKey="featured" initialProducts={catalog?.sections?.featured?.products} />
      <ProductSection titleKey="bestRated" initialProducts={catalog?.sections?.bestRated?.products} />
      <ProductSection titleKey="trending" initialProducts={catalog?.sections?.trending?.products} />
      <TrustBadgesSection initialBadges={trustBadges as never} />
      <HomeTestimonials testimonials={testimonials as never} carouselMs={carouselMs} />
      <HomeBlogSlideshow initialPosts={catalog?.blogSlideshow} />
    </div>
  );
}
