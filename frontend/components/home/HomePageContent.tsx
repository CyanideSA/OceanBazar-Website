'use client';

import HeroSection from '@/components/layout/HeroSection';
import HomeFlashDealsSection from '@/components/home/HomeFlashDealsSection';
import TopBrandsRow from '@/components/home/TopBrandsRow';
import ProductSection from '@/components/home/ProductSection';
import FeaturedSubcategories from '@/components/home/FeaturedSubcategories';
import TrustBadgesSection from '@/components/home/TrustBadgesSection';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import HomeBlogSlideshow from '@/components/home/HomeBlogSlideshow';
import HomeBloomPointsSection from '@/components/home/HomeBloomPointsSection';
import type { HomeCatalog } from '@/lib/fetchHomeCatalog';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';

export default function HomePageContent({ catalog }: { catalog?: HomeCatalog }) {
  const { settings } = useStorefrontSettings(catalog?.settings);

  const rotationMs = catalog?.defaultBannerRotationMs || 6000;
  const heroInitial = {
    heroSlides: (catalog?.heroSlides as never) || [],
    defaultBannerRotationMs: rotationMs,
  };
  const heroMid1Initial = {
    heroSlides: (catalog?.settings?.heroSlidesMid1 as never) || [],
    defaultBannerRotationMs: rotationMs,
  };
  const heroMid2Initial = {
    heroSlides: (catalog?.settings?.heroSlidesMid2 as never) || [],
    defaultBannerRotationMs: rotationMs,
  };
  const heroMid3Initial = {
    heroSlides: (catalog?.settings?.heroSlidesMid3 as never) || [],
    defaultBannerRotationMs: rotationMs,
  };

  const testimonials =
    (Array.isArray(catalog?.testimonials) && catalog.testimonials.length > 0
      ? catalog.testimonials
      : settings?.testimonials) || [];
  const carouselMs =
    catalog?.testimonialCarouselMs ||
    Number(settings?.testimonialCarouselMs) ||
    6000;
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
      {/* Main Hero Slide */}
      <HeroSection initial={heroInitial} slot="main" initialSlideOffset={0} />

      {/* Flash Deals: Phone 3×3 (9) | Desktop 6×4 (24) + Show More */}
      <HomeFlashDealsSection initialCampaigns={catalog?.flashCampaigns} />

      {/* Featured Categories: Phone 3-col | Desktop 6–8 col */}
      <FeaturedSubcategories
        initialCategories={catalog?.categories}
        initialHomepageCategoryIds={catalog?.homepageCategoryIds}
      />

      {/* Top Brands: Larger cards sorted max→min clicks */}
      <TopBrandsRow initialBrands={catalog?.brands} />

      {/* Featured Products: Phone 2×4 (8) | Desktop 5×3 (15) + Show More */}
      <ProductSection titleKey="featured" initialProducts={catalog?.sections?.featured?.products} cardVariant="vertical" />

      {/* Mid-Page Hero Slide #1 (After Featured Products, Before Best Rated) */}
      <HeroSection initial={heroMid1Initial} slot="mid1" initialSlideOffset={0} />

      {/* Best Rated: Phone 3×3 (9) | Desktop 4×4 (16) + Show More */}
      <ProductSection titleKey="bestRated" initialProducts={catalog?.sections?.bestRated?.products} cardVariant="vertical" />

      {/* Mid-Page Hero Slide #2 (After Best Rated, Before Top Trending) */}
      <HeroSection initial={heroMid2Initial} slot="mid2" initialSlideOffset={0} />

      {/* Top Trending: Horizontal Template Cards + Show More */}
      <ProductSection titleKey="trending" initialProducts={catalog?.sections?.trending?.products} cardVariant="horizontal" />

      {/* Mid-Page Hero Slide #3 (After Top Trending, Before Shop by Trust) */}
      <HeroSection initial={heroMid3Initial} slot="mid3" initialSlideOffset={0} />

      {/* Shop by Trust: 2-Column Side-by-Side */}
      <TrustBadgesSection initialBadges={trustBadges as never} />

      {/* Testimonials (no Shop bestsellers CTA) */}
      <HomeTestimonials testimonials={testimonials as never} carouselMs={carouselMs} />

      {/* Blooming Blog Slideshow */}
      <HomeBlogSlideshow initialPosts={catalog?.blogSlideshow} />

      {/* Bloom Points Landing Showcase (Last Section Before Footer) */}
      <HomeBloomPointsSection />
    </div>
  );
}
