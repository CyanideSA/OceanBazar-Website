import { shouldSkipLoopbackBffDuringBuild } from '@/lib/shouldSkipLoopbackBffDuringBuild';
import type { FlashActivePayload, FlashPagePayload, FlashSaleMeta } from '@/lib/flashDeals';
import type { Category, Product } from '@/types';

/** Server-side: prefer Docker-internal BFF (avoids hairpin to public api.* hostname). */
export const SERVER_API_URL = (
  process.env.BFF_INTERNAL_URL ||
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000'
).replace(/\/$/, '');

/** Browser always uses the public API URL. */
export const CLIENT_API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

/** SSR vs client base for storefront catalog fetches. */
export const STOREFRONT_API_URL =
  typeof window === 'undefined' ? SERVER_API_URL : CLIENT_API_URL;

export function shouldSkipBuildFetch() {
  return shouldSkipLoopbackBffDuringBuild();
}

export type ProductsListPayload = {
  products: Product[];
  pagination?: { total?: number; page?: number; limit?: number; pages?: number };
};

export type CategoriesPayload = {
  categories: Category[];
  homepageCategoryIds?: string[] | null;
};

export async function fetchStorefrontJson<T>(
  url: string,
  revalidate = 30,
  tags: string[] = ['storefront-settings'],
): Promise<T | null> {
  if (shouldSkipLoopbackBffDuringBuild()) return null;
  try {
    const res = await fetch(url, { next: { revalidate, tags } });
    if (!res.ok) {
      console.warn('[storefront-fetch] non-OK', res.status, url);
      // #region agent log
      fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'ssr-pre',hypothesisId:'H1',location:'fetchStorefrontCatalog.ts:fetchStorefrontJson',message:'SSR fetch non-OK',data:{url,status:res.status,serverApi:SERVER_API_URL,isServer:typeof window==='undefined'},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return null;
    }
    const json = (await res.json()) as T;
    // #region agent log
    if (url.includes('/storefront/settings') || url.includes('/products?')) {
      const obj = json as Record<string, unknown>;
      fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'ssr-pre',hypothesisId:'H1',location:'fetchStorefrontCatalog.ts:fetchStorefrontJson',message:'SSR fetch OK',data:{url,serverApi:SERVER_API_URL,heroSlides:Array.isArray(obj?.heroSlides)?obj.heroSlides.length:undefined,testimonials:Array.isArray(obj?.testimonials)?obj.testimonials.length:undefined,products:Array.isArray(obj?.products)?obj.products.length:undefined,facebookUrl:Boolean(obj?.facebookUrl)},timestamp:Date.now()})}).catch(()=>{});
    }
    // #endregion
    return json;
  } catch (err) {
    console.warn('[storefront-fetch] failed', url, err instanceof Error ? err.message : err);
    // #region agent log
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'ssr-pre',hypothesisId:'H1',location:'fetchStorefrontCatalog.ts:fetchStorefrontJson',message:'SSR fetch threw',data:{url,serverApi:SERVER_API_URL,err:err instanceof Error?err.message:String(err)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    return null;
  }
}

export type ProductListQuery = {
  locale: string;
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  brands?: string;
  collection?: string;
  sort?: string;
  minPrice?: string;
  maxPrice?: string;
  rating?: string;
  trustBadge?: string;
};

export async function fetchProductList(query: ProductListQuery): Promise<ProductsListPayload> {
  const params = new URLSearchParams();
  params.set('lang', query.locale);
  params.set('page', String(query.page ?? 1));
  params.set('limit', String(query.limit ?? 24));
  if (query.search) params.set('search', query.search);
  if (query.category) params.set('category', query.category);
  if (query.brands) params.set('brands', query.brands);
  if (query.collection) params.set('collection', query.collection);
  if (query.sort) params.set('sort', query.sort);
  if (query.minPrice) params.set('minPrice', query.minPrice);
  if (query.maxPrice) params.set('maxPrice', query.maxPrice);
  if (query.rating) params.set('rating', query.rating);
  if (query.trustBadge) params.set('trustBadge', query.trustBadge);

  const data = await fetchStorefrontJson<ProductsListPayload & { total?: number; totalPages?: number }>(
    `${STOREFRONT_API_URL}/api/products?${params.toString()}`,
    30,
    ['storefront-products'],
  );
  const products = Array.isArray(data?.products) ? data.products : [];
  const total = data?.pagination?.total ?? data?.total ?? products.length;
  return {
    products,
    pagination: data?.pagination ?? {
      total,
      page: query.page ?? 1,
      limit: query.limit ?? 24,
      pages: data?.totalPages ?? (total ? 1 : 0),
    },
  };
}

export async function fetchCategoriesPayload(): Promise<{ categories: Category[]; homepageCategoryIds: string[] | null }> {
  const data = await fetchStorefrontJson<CategoriesPayload | Category[]>(
    `${STOREFRONT_API_URL}/api/categories`,
    60,
    ['storefront-categories'],
  );
  if (Array.isArray(data)) return { categories: data, homepageCategoryIds: null };
  return {
    categories: Array.isArray(data?.categories) ? data.categories : [],
    homepageCategoryIds: Array.isArray(data?.homepageCategoryIds) ? data.homepageCategoryIds : null,
  };
}

export async function fetchCategoriesList(): Promise<Category[]> {
  const { categories } = await fetchCategoriesPayload();
  return categories;
}

export type CategoryProductBannerSlide = {
  id?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaType?: 'image' | 'video' | string;
  linkUrl?: string;
  alt?: string;
  aspectRatio?: string;
  bgColor?: string;
  enabled?: boolean;
  sortOrder?: number;
};

export type CategoryProductBannerGroup = {
  id: string;
  categoryId: string;
  categoryName?: string;
  categorySlug?: string;
  transition?: 'slide' | 'fade' | 'zoom' | 'flip' | 'coverflow' | string;
  rotationMs?: number;
  enabled?: boolean;
  slides: CategoryProductBannerSlide[];
};

/** Public site settings used by footer, contact, and business pages. */
export type StorefrontPublicSettings = {
  appDownload?: {
    storefrontAndroidUrl?: string;
    storefrontIosUrl?: string;
    adminAndroidUrl?: string;
    adminIosUrl?: string;
  };
  heroSlides?: unknown[];
  heroSlidesMid1?: unknown[];
  heroSlidesMid2?: unknown[];
  heroSlidesMid3?: unknown[];
  categoryProductBanners?: CategoryProductBannerGroup[];
  testimonials?: unknown[];
  trustBadges?: unknown[];
  storefrontPopups?: unknown[];
  frequentlySearched?: unknown[];
  homepageEdits?: unknown[];
  featuredProductIds?: string[];
  bestDealsProductIds?: string[];
  newArrivalsProductIds?: string[];
  defaultBannerRotationMs?: number;
  testimonialCarouselMs?: number;
  showProductReviews?: boolean;
  useDisplayOrderBoost?: boolean;
  testimonialStatsLabel?: string;
  supportEmail?: string;
  supportPhone?: string;
  contactAddress?: string;
  businessInquiryEmail?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  twitterUrl?: string;
  youtubeUrl?: string;
  threadsUrl?: string;
  logoDarkUrl?: string;
  logoLightUrl?: string;
  faviconUrl?: string;
  legalName?: string;
  registeredAddress?: string;
  tradeLicenseNo?: string;
  tinNumber?: string;
  onlinePaymentsEnabled?: boolean;
  paymentNotice?: string;
  taxPolicy?: {
    vatRatePercent: number;
    vatRate: number;
    priceInclusive: boolean;
    showVatOnCheckout?: boolean;
    taxType?: string;
  };
  gatewayFeePolicy?: {
    provider?: string;
    feeRatePercent: number;
    feeRate: number;
    passThroughToCustomer: boolean;
  };
};

export function settingsHaveContent(s: StorefrontPublicSettings | null | undefined): boolean {
  if (!s || typeof s !== 'object') return false;
  if (Array.isArray(s.heroSlides) && s.heroSlides.length > 0) return true;
  if (Array.isArray(s.testimonials) && s.testimonials.length > 0) return true;
  if (Array.isArray(s.trustBadges) && s.trustBadges.length > 0) return true;
  if (String(s.facebookUrl || s.instagramUrl || s.youtubeUrl || s.supportEmail || '').trim()) return true;
  return false;
}

export async function fetchStorefrontSettings(): Promise<StorefrontPublicSettings> {
  const data = await fetchStorefrontJson<StorefrontPublicSettings>(
    `${STOREFRONT_API_URL}/api/storefront/settings`,
    30,
    ['storefront-settings'],
  );
  return data && typeof data === 'object' ? data : {};
}

export async function fetchFlashDealsPage(locale: string, saleId?: string | null): Promise<FlashPagePayload | null> {
  const qs = new URLSearchParams({ lang: locale });
  if (saleId) qs.set('sale', saleId);
  return fetchStorefrontJson<FlashPagePayload>(
    `${STOREFRONT_API_URL}/api/flash-sales/page?${qs.toString()}`,
    30,
    ['flash-sales'],
  );
}

/** Active flash sale for the sticky mini-bar (SSR so old phones see it before hydration). */
export async function fetchActiveFlashSaleMeta(locale: string): Promise<FlashSaleMeta | null> {
  const data = await fetchStorefrontJson<FlashActivePayload>(
    `${STOREFRONT_API_URL}/api/flash-sales/active?lang=${encodeURIComponent(locale)}`,
    30,
    ['flash-sales'],
  );
  const sale = data?.sale ?? data?.campaigns?.[0]?.sale ?? null;
  if (!sale?.id || !sale?.ends_at) return null;
  if (new Date(sale.ends_at).getTime() <= Date.now()) return null;
  return sale;
}
