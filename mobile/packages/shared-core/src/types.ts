export type Locale = 'en' | 'bn';
export type UserMode = 'retail' | 'wholesale';
export type BloomTier = 'Bronze' | 'Silver' | 'Gold';

export interface MobileReleaseInfo {
  app: 'store' | 'admin';
  runtimeVersion: string;
  otaVersion: string;
  minVersion: string;
  latestVersion: string;
  forceUpdate: boolean;
  releaseNotesEn: string;
  releaseNotesBn: string;
  bundleUrl: string | null;
  playStoreUrl: string | null;
  appStoreUrl: string | null;
  checksum: string | null;
}

export interface TaxPolicy {
  vatRatePercent: number;
  vatRate: number;
  priceInclusive: boolean;
  showVatOnCheckout?: boolean;
  taxType: string;
}

export interface MobileBootstrapConfig {
  brand: {
    name: string;
    nameBn: string;
    pointsNameEn: string;
    pointsNameBn: string;
    currency: string;
    symbol: string;
    webUrl: string;
    supportEmail: string;
    adminEmail?: string;
    systemEmail?: string;
    theme: {
      storefrontTheme: 'light-only';
      canvas: string;
      surface: string;
      ink: string;
      cta: string;
      ctaPressed: string;
      gold: string;
      goldInk: string;
      border: string;
    };
  };
  maintenanceMode: boolean;
  fcmEnabled: boolean;
  store: MobileReleaseInfo;
  admin: MobileReleaseInfo;
  checkout: {
    codOnly: boolean;
    codLimit: number;
    freeShippingThreshold: number;
    baseShippingFee: number;
    onlinePaymentsEnabled: boolean;
    paymentNoticeEn: string;
    paymentNoticeBn: string;
    taxPolicy: TaxPolicy;
    gatewayFeePolicy: {
      enabled: boolean;
      passThroughToCustomer: boolean;
      feePercent: number;
    };
  };
  features: {
    blog: boolean;
    trustBadges: boolean;
    verifiedWholesaleMode: boolean;
    googleAuth: boolean;
    facebookAuth: boolean;
    whatsapp: boolean;
    storefrontDarkMode: boolean;
  };
  serverTime: string;
}

export interface CustomerUser {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  userType: UserMode;
  accountStatus?: string;
  preferredLang?: Locale;
  profileImage?: string | null;
  lifetimeSpend?: number;
}

export interface AdminUserProfile {
  id: number;
  name: string;
  username: string;
  email: string;
  role: string;
  profileImage?: string | null;
  twoFaEnabled?: boolean;
}

export interface TierBand {
  minQty: number;
  maxQty: number | null;
  discountPct: number;
  price?: number | null;
}

export interface ProductPricingTier {
  price: number;
  compareAt?: number | null;
  tier1MinQty?: number | null;
  tier1Discount?: number | null;
  tier2MinQty?: number | null;
  tier2Discount?: number | null;
  tier3MinQty?: number | null;
  tier3Discount?: number | null;
  tierBands?: TierBand[] | null;
}

export interface TrustBadgeBrief {
  id: string;
  slug: string;
  nameEn: string;
  nameBn?: string;
  descriptionEn?: string;
  descriptionBn?: string;
  iconType?: string;
  iconKey?: string;
  iconUrl?: string | null;
  color?: string | null;
  productCount?: number;
}

export interface ProductItem {
  id: string;
  slug?: string | null;
  title: string;
  titleEn?: string;
  titleBn?: string;
  description?: string | null;
  primaryImage?: string | null;
  images?: Array<{
    id: string | number;
    url: string;
    mediaType?: string;
    isPrimary?: boolean;
    colorKey?: string | null;
  }>;
  retailPrice?: number | null;
  wholesalePrice?: number | null;
  pricing?: {
    retail: ProductPricingTier | null;
    wholesale: ProductPricingTier | null;
  };
  moq: number;
  stock: number;
  sku?: string | null;
  brandDetail?: { id: string; nameEn: string; nameBn?: string; slug: string; logoUrl?: string | null } | null;
  category?: { id: string; nameEn: string; nameBn?: string; icon?: string | null } | null;
  tags?: string[];
  trustBadges?: TrustBadgeBrief[];
  blogPosts?: BlogPostSummary[];
  ratingAvg?: number | null;
  reviewCount?: number;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isBestRated?: boolean;
  variants?: Array<{
    id: string;
    sku?: string | null;
    name: string;
    stock: number;
    priceOverride?: number | null;
    compareAtPrice?: number | null;
    attributes?: Record<string, string>;
  }>;
  specifications?: Record<string, string> | null;
  attributes?: Record<string, string> | null;
}

export interface BlogGroupBrief {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  nameBn?: string;
  description?: string;
  coverImageUrl?: string | null;
  color?: string;
  postCount?: number;
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  titleBn?: string;
  excerpt: string;
  coverImageUrl?: string | null;
  isPinned: boolean;
  readingTimeMin: number;
  videoCount?: number;
  productCount?: number;
  commentCount?: number;
  authorName?: string;
  publishedAt: string;
  groups: BlogGroupBrief[];
  linkedProducts?: Array<{
    id: string;
    title: string;
    imageUrl?: string | null;
    retailPrice?: number | null;
  }>;
}

export interface BlogPostDetail extends BlogPostSummary {
  contentHtml: string;
  commentsEnabled?: boolean;
  products: ProductItem[];
}

export interface BlogCommentItem {
  id: string;
  authorName: string;
  avatarUrl?: string | null;
  isAdminReply: boolean;
  isOwner: boolean;
  body: string;
  createdAt: string;
  replies: Array<{
    id: string;
    authorName: string;
    isAdminReply: boolean;
    body: string;
    createdAt: string;
  }>;
}

export interface CartItemLocal {
  productId: string;
  variantId?: string | null;
  title: string;
  imageUrl?: string | null;
  qty: number;
  unitPrice: number;
  moq: number;
  stock: number;
  pricing?: ProductItem['pricing'];
}
