import type { FlashActivePayload, FlashCampaign } from '@/lib/flashDeals';
import type { BlogPostSummary } from '@/lib/blog';
import type { Category, Product } from '@/types';
import {
  fetchCategoriesPayload,
  fetchStorefrontJson,
  fetchStorefrontSettings,
  STOREFRONT_API_URL,
  shouldSkipBuildFetch,
  type StorefrontPublicSettings,
} from '@/lib/fetchStorefrontCatalog';

const GRID_SIZE = 25;

export type HomeSectionKey = 'featured' | 'trending' | 'bestRated' | 'mostSold';

const SECTION_COLLECTIONS: Record<HomeSectionKey, string> = {
  featured: 'featured',
  trending: 'top-trending',
  bestRated: 'best-rated',
  mostSold: 'most-sold',
};

export type HomeSectionPayload = {
  products: Product[];
};

export type HomeTopBrand = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  logoUrl: string | null;
};

export type HomeCatalog = {
  sections: Partial<Record<HomeSectionKey, HomeSectionPayload>>;
  flashCampaigns: FlashCampaign[];
  categories: Category[];
  homepageCategoryIds: string[] | null;
  brands: HomeTopBrand[];
  /** Prefetched for old Safari / no-JS so the first hero paint is in HTML */
  heroSlides: Array<Record<string, unknown>>;
  defaultBannerRotationMs: number;
  /** Full public settings so homepage sections are not undefined */
  settings: StorefrontPublicSettings;
  testimonials: unknown[];
  testimonialCarouselMs: number;
  trustBadges: unknown[];
  frequentlySearched: unknown[];
  homepageEdits: unknown[];
  blogSlideshow: BlogPostSummary[];
};

/**
 * Prefetch homepage product grids on the server so old Safari / no-JS clients
 * still receive real product cards in the initial HTML.
 */
export async function fetchHomeCatalog(locale: string): Promise<HomeCatalog> {
  const empty: HomeCatalog = {
    sections: {},
    flashCampaigns: [],
    categories: [],
    homepageCategoryIds: null,
    brands: [],
    heroSlides: [],
    defaultBannerRotationMs: 6000,
    settings: {},
    testimonials: [],
    testimonialCarouselMs: 6000,
    trustBadges: [],
    frequentlySearched: [],
    homepageEdits: [],
    blogSlideshow: [],
  };

  if (shouldSkipBuildFetch()) return empty;

  const keys = Object.keys(SECTION_COLLECTIONS) as HomeSectionKey[];
  const [sectionResults, flash, categoriesPayload, brandsPayload, settings, trustPayload, blogPayload] = await Promise.all([
    Promise.all(
      keys.map(async (key) => {
        const collection = SECTION_COLLECTIONS[key];
        const data = await fetchStorefrontJson<{ products?: Product[] }>(
          `${STOREFRONT_API_URL}/api/products?limit=${GRID_SIZE}&lang=${encodeURIComponent(locale)}&collection=${encodeURIComponent(collection)}`,
          30,
          ['storefront-products'],
        );
        const products = Array.isArray(data?.products) ? data.products : [];
        return [key, { products }] as const;
      }),
    ),
    fetchStorefrontJson<FlashActivePayload>(
      `${STOREFRONT_API_URL}/api/flash-sales/active?lang=${encodeURIComponent(locale)}`,
      30,
      ['flash-sales'],
    ),
    fetchCategoriesPayload(),
    fetchStorefrontJson<{ brands?: HomeTopBrand[] }>(
      `${STOREFRONT_API_URL}/api/products/top-brands`,
      60,
      ['storefront-brands'],
    ),
    fetchStorefrontSettings(),
    fetchStorefrontJson<{ badges?: unknown[] }>(
      `${STOREFRONT_API_URL}/api/trust-badges`,
      60,
      ['trust-badges'],
    ),
    fetchStorefrontJson<{ posts?: BlogPostSummary[] }>(
      `${STOREFRONT_API_URL}/api/blog/slideshow?lang=${encodeURIComponent(locale)}&limit=8`,
      30,
      ['blog-slideshow'],
    ),
  ]);

  const flashCampaigns = (flash?.campaigns ?? []).filter((c) => (c.products?.length ?? 0) > 0);
  const carouselRaw = Number(settings?.testimonialCarouselMs);
  const testimonialCarouselMs = Number.isFinite(carouselRaw) && carouselRaw >= 2500 ? carouselRaw : 6000;

  const categories = categoriesPayload.categories;
  const homepageCategoryIds = categoriesPayload.homepageCategoryIds;

  return {
    sections: Object.fromEntries(sectionResults),
    flashCampaigns,
    categories,
    homepageCategoryIds,
    brands: Array.isArray(brandsPayload?.brands) ? brandsPayload.brands : [],
    heroSlides: Array.isArray(settings?.heroSlides) ? (settings.heroSlides as Array<Record<string, unknown>>) : [],
    defaultBannerRotationMs: Number(settings?.defaultBannerRotationMs) || 6000,
    settings: settings || {},
    testimonials: Array.isArray(settings?.testimonials) ? settings.testimonials : [],
    testimonialCarouselMs,
    trustBadges: Array.isArray(trustPayload?.badges)
      ? trustPayload!.badges!
      : Array.isArray(settings?.trustBadges)
        ? settings.trustBadges
        : [],
    frequentlySearched: Array.isArray(settings?.frequentlySearched) ? settings.frequentlySearched : [],
    homepageEdits: Array.isArray(settings?.homepageEdits) ? settings.homepageEdits : [],
    blogSlideshow: Array.isArray(blogPayload?.posts) ? blogPayload!.posts! : [],
  };
}
