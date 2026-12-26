import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  GitCompare,
  Heart,
  MessageCircleQuestion,
  Minus,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  ThumbsUp,
  Truck,
  X,
} from 'lucide-react-native';
import {
  calculateProductPrice,
  formatBdt,
  FREE_SHIPPING_THRESHOLD_DEFAULT,
  normalizeMediaUrl,
  optimizeCloudinaryUrl,
  parseTierBands,
  type ProductItem,
} from '@bloomingbuy/shared-core';
import {
  BadgePill,
  getFontFamily,
  getLineHeight,
  LuxuryButton,
  RADIUS,
  SectionHeader,
  STOREFRONT_COLORS,
  TOUCH_MIN,
} from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { MAX_COMPARE_ITEMS, useStoreApp } from '../../src/stores/useStoreApp';
import { ProductCard } from '../../src/components/ProductCard';
import { CompareDock } from '../../src/components/CompareDock';

const SCREEN_WIDTH = Dimensions.get('window').width;
const IMG_WIDTH = SCREEN_WIDTH;
const BANNER_WIDTH = SCREEN_WIDTH - 32;

type TabKey = 'description' | 'specs' | 'attributes' | 'tags' | 'reviews' | 'qa';
type DescBlock = { type: 'text'; text: string } | { type: 'image'; url: string };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseDescriptionBlocks(raw?: string | null): DescBlock[] {
  if (!raw) return [];
  const blocks: DescBlock[] = [];
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  const pushText = (chunk: string) => {
    const clean = chunk
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&nbsp;/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (clean) blocks.push({ type: 'text', text: clean });
  };

  while ((m = imgRegex.exec(raw)) !== null) {
    if (m.index > lastIdx) pushText(raw.slice(lastIdx, m.index));
    const url = normalizeMediaUrl(m[1]);
    if (url) blocks.push({ type: 'image', url });
    lastIdx = imgRegex.lastIndex;
  }
  if (lastIdx < raw.length) pushText(raw.slice(lastIdx));
  return blocks;
}

function ProductVideoSlide({ uri }: { uri: string }) {
  const player = useVideoPlayer(normalizeMediaUrl(uri), (p) => {
    p.loop = true;
    p.muted = true;
  });
  return (
    <View style={[styles.heroImg, { backgroundColor: '#120816', justifyContent: 'center' }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />
    </View>
  );
}

function kvEntries(obj: unknown): Array<[string, string]> {
  if (!obj) return [];
  if (Array.isArray(obj)) {
    return obj
      .map((row: any): [string, string] => [String(row?.key || row?.name || '').trim(), String(row?.value ?? '').trim()])
      .filter(([k, v]) => k.length > 0 && v.length > 0);
  }
  if (typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>)
      .filter(([k, v]) => k && !k.startsWith('__ob_') && v != null && String(v).trim().length > 0)
      .map(([k, v]): [string, string] => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
  }
  return [];
}

/** Build display tier rows from either tierBands[] or legacy tier1/tier2/tier3 columns (exact Web PricingBlock parity) */
function buildDisplayTierRows(tierObj: any, basePrice: number) {
  if (!tierObj || !basePrice) return [];
  const bands = parseTierBands(tierObj);
  if (bands.length > 0) {
    const rows: Array<{ label: string; minQty: number; maxQty: number | null; discountPct: number; unitPrice: number }> = [];
    if (bands[0].minQty > 1) {
      rows.push({
        label: bands[0].minQty === 2 ? '1' : `1 – ${bands[0].minQty - 1}`,
        minQty: 1,
        maxQty: bands[0].minQty - 1,
        discountPct: 0,
        unitPrice: basePrice,
      });
    }
    for (const b of bands) {
      const unit = b.price != null && Number.isFinite(b.price) ? round2(b.price) : round2(basePrice * (1 - b.discountPct / 100));
      rows.push({
        label: b.maxQty != null ? `${b.minQty} – ${b.maxQty}` : `${b.minQty}+`,
        minQty: b.minQty,
        maxQty: b.maxQty,
        discountPct: b.discountPct,
        unitPrice: unit,
      });
    }
    return rows;
  }

  const legacy = [
    { min: Number(tierObj.tier1MinQty || 0), disc: Number(tierObj.tier1Discount || 0) },
    { min: Number(tierObj.tier2MinQty || 0), disc: Number(tierObj.tier2Discount || 0) },
    { min: Number(tierObj.tier3MinQty || 0), disc: Number(tierObj.tier3Discount || 0) },
  ].filter((x) => x.min > 0 && x.disc > 0).sort((a, b) => a.min - b.min);

  if (legacy.length === 0) return [];
  const rows: Array<{ label: string; minQty: number; maxQty: number | null; discountPct: number; unitPrice: number }> = [];
  if (legacy[0].min > 1) {
    rows.push({
      label: legacy[0].min === 2 ? '1' : `1 – ${legacy[0].min - 1}`,
      minQty: 1,
      maxQty: legacy[0].min - 1,
      discountPct: 0,
      unitPrice: basePrice,
    });
  }
  legacy.forEach((t, idx) => {
    const nextMin = legacy[idx + 1]?.min;
    rows.push({
      label: nextMin ? `${t.min} – ${nextMin - 1}` : `${t.min}+`,
      minQty: t.min,
      maxQty: nextMin ? nextMin - 1 : null,
      discountPct: t.disc,
      unitPrice: round2(basePrice * (1 - t.disc / 100)),
    });
  });
  return rows;
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const {
    locale,
    shoppingMode,
    user,
    addToCart,
    compareIds,
    toggleCompare,
    recentlyViewed,
    trackRecentlyViewed,
  } = useStoreApp();
  const isBn = locale === 'bn';

  const bannerRef = useRef<FlatList<any>>(null);
  const [bannerIdx, setBannerIdx] = useState(0);

  const productQ = useQuery({
    queryKey: ['product', id, locale],
    queryFn: () => storefrontApi.product(String(id), locale),
    enabled: Boolean(id),
  });

  const resolvedProduct: any = productQ.data?.product || ((productQ.data as any)?.id ? productQ.data : null);

  // Track Recently Viewed automatically on mount (exact Web useTrackRecentlyViewed parity)
  useEffect(() => {
    if (!resolvedProduct?.id) return;
    const price = Number(resolvedProduct.retailPrice ?? resolvedProduct.pricing?.retail?.price ?? 0);
    const img =
      resolvedProduct.primaryImage ||
      (Array.isArray(resolvedProduct.images) ? resolvedProduct.images[0]?.url : null) ||
      null;
    trackRecentlyViewed({
      id: String(resolvedProduct.id),
      title: String(resolvedProduct.title || ''),
      image: img ? normalizeMediaUrl(img) : null,
      price,
    });
  }, [resolvedProduct?.id, resolvedProduct?.title, resolvedProduct?.retailPrice, resolvedProduct?.primaryImage, trackRecentlyViewed]);

  // Web-Parity Related Sections (3 distinct queries: Similar in Category, More Products For You, Featured Picks)
  const similarQ = useQuery({
    queryKey: ['pdp-similar', resolvedProduct?.categoryId, resolvedProduct?.id, locale],
    queryFn: () =>
      storefrontApi.products({
        limit: 8,
        lang: locale,
        excludeId: String(resolvedProduct.id),
        ...(resolvedProduct?.categoryId ? { category: resolvedProduct.categoryId } : {}),
      }),
    enabled: Boolean(resolvedProduct?.id),
  });

  const moreForYouQ = useQuery({
    queryKey: ['pdp-more', resolvedProduct?.id, locale],
    queryFn: () =>
      storefrontApi.products({
        limit: 8,
        lang: locale,
        excludeId: String(resolvedProduct.id),
      }),
    enabled: Boolean(resolvedProduct?.id),
  });

  const featuredPicksQ = useQuery({
    queryKey: ['pdp-featured', resolvedProduct?.id, locale],
    queryFn: () =>
      storefrontApi.products({
        collection: 'featured',
        limit: 8,
        lang: locale,
        excludeId: String(resolvedProduct.id),
      }),
    enabled: Boolean(resolvedProduct?.id),
  });

  const [reviewSort, setReviewSort] = useState<'newest' | 'helpful' | 'highest' | 'lowest'>('newest');
  const [reviewFilterStar, setReviewFilterStar] = useState<number | undefined>(undefined);

  const settingsQ = useQuery({
    queryKey: ['settings'],
    queryFn: storefrontApi.settings,
    staleTime: 60_000,
  });
  const showProductReviews = Boolean(settingsQ.data?.showProductReviews);

  const reviewsQ = useQuery({
    queryKey: ['product-reviews', resolvedProduct?.id, reviewSort, reviewFilterStar],
    queryFn: () =>
      storefrontApi
        .productReviews(String(resolvedProduct.id), {
          sort: reviewSort,
          rating: reviewFilterStar,
          limit: 20,
        })
        .catch(() => ({ reviews: [] })),
    enabled: Boolean(resolvedProduct?.id) && showProductReviews,
  });

  const qaQ = useQuery({
    queryKey: ['product-qa', resolvedProduct?.id],
    queryFn: () => storefrontApi.qaList(String(resolvedProduct.id)).catch(() => ({ qa: [] })),
    enabled: Boolean(resolvedProduct?.id),
  });

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [wished, setWished] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('description');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [qaQuestion, setQaQuestion] = useState('');

  // Auto-rotate product banners every 6s (exact Web ProductBannerCarousel parity)
  const banners: any[] = Array.isArray(resolvedProduct?.banners)
    ? resolvedProduct.banners.filter((b: any) => b && (b.imageUrl || b.url))
    : [];

  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => {
      setBannerIdx((prev) => {
        const next = (prev + 1) % banners.length;
        bannerRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 6000);
    return () => clearInterval(t);
  }, [banners.length]);

  const reviewMut = useMutation({
    mutationFn: () =>
      storefrontApi.submitReview({
        productId: String(resolvedProduct?.id),
        rating: reviewRating,
        title: reviewTitle.trim() || undefined,
        body: reviewComment.trim(),
        comment: reviewComment.trim(),
        lang: locale,
      }),
    onSuccess: () => {
      setReviewTitle('');
      setReviewComment('');
      Alert.alert(
        isBn ? 'ধন্যবাদ!' : 'Thank You!',
        isBn ? 'আপনার রিভিউ জমা হয়েছে এবং অনুমোদনের পর প্রদর্শিত হবে।' : 'Your review has been submitted.',
      );
      void qc.invalidateQueries({ queryKey: ['product-reviews', resolvedProduct?.id] });
      void qc.invalidateQueries({ queryKey: ['product', id, locale] });
    },
    onError: (err: any) => Alert.alert('Review Error', err?.response?.data?.error || 'Could not submit review.'),
  });

  const helpfulMut = useMutation({
    mutationFn: (revId: string) => storefrontApi.markReviewHelpful(revId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['product-reviews', resolvedProduct?.id] }),
  });

  const qaMut = useMutation({
    mutationFn: () =>
      storefrontApi.qaAsk(String(resolvedProduct?.id), {
        question: qaQuestion.trim(),
        askerName: user?.name || undefined,
        askerEmail: user?.email || undefined,
      }),
    onSuccess: () => {
      setQaQuestion('');
      Alert.alert(
        isBn ? 'প্রশ্ন জমা হয়েছে' : 'Question Submitted',
        isBn ? 'আমাদের টিম শীঘ্রই উত্তর দেবে।' : 'Our team will answer your question shortly.',
      );
      void qc.invalidateQueries({ queryKey: ['product-qa', resolvedProduct?.id] });
    },
    onError: (err: any) => Alert.alert('Q&A Error', err?.response?.data?.error || 'Could not submit question.'),
  });

  const wishMut = useMutation({
    mutationFn: () => storefrontApi.toggleWishlist(String(resolvedProduct?.id)),
    onSuccess: () => setWished((w) => !w),
    onError: () => {
      if (!user) router.push('/auth');
    },
  });

  const descBlocks = useMemo(() => parseDescriptionBlocks(resolvedProduct?.description), [resolvedProduct?.description]);

  if (productQ.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
      </View>
    );
  }

  if (productQ.isError || !resolvedProduct) {
    return (
      <View style={styles.center}>
        <Text style={styles.errTitle}>{isBn ? 'পণ্যটি লোড করা যায়নি' : 'Could not load product'}</Text>
        <LuxuryButton label={isBn ? 'আবার চেষ্টা করুন' : 'Retry'} onPress={() => void productQ.refetch()} />
      </View>
    );
  }

  const variants: any[] = Array.isArray(resolvedProduct.variants) ? resolvedProduct.variants : [];
  const options: any[] = Array.isArray(resolvedProduct.options) ? resolvedProduct.options : [];
  const activeVariant = variants.find((v: any) => v.id === selectedVariantId) || null;
  const effectiveStock = Number(activeVariant ? activeVariant.stock : resolvedProduct.stock ?? 0);

  // Wholesale is STRICTLY hidden unless the signed-in user is an admin-approved wholesale member!
  const isApprovedWholesaleUser = user?.userType === 'wholesale';
  const wholesaleAvailable = isApprovedWholesaleUser && Boolean(resolvedProduct.pricing?.wholesale);
  const moq = Math.max(1, Number(resolvedProduct.moq || 1));
  const isWholesaleActive = wholesaleAvailable && (shoppingMode === 'wholesale' || qty >= moq) && qty >= moq;

  const retailHardMax = Math.min(
    Number(resolvedProduct.pricing?.retail?.tier3MinQty || 25),
    Math.max(1, effectiveStock),
  );
  const maxAllowedQty = isApprovedWholesaleUser ? Math.max(1, effectiveStock) : Math.max(1, retailHardMax);

  const calc = calculateProductPrice(
    isWholesaleActive ? 'wholesale' : 'retail',
    resolvedProduct.pricing,
    qty,
    moq,
    activeVariant?.priceOverride ?? null,
  );

  const baseRetailPrice = Number(activeVariant?.priceOverride ?? resolvedProduct.pricing?.retail?.price ?? resolvedProduct.retailPrice ?? 0);
  const baseWholesalePrice = Number(activeVariant?.priceOverride ?? resolvedProduct.pricing?.wholesale?.price ?? resolvedProduct.wholesalePrice ?? baseRetailPrice);
  const activeBasePrice = isWholesaleActive ? baseWholesalePrice : baseRetailPrice;

  const displayPrice = calc.unitPrice || baseRetailPrice;
  const lineTotal = round2(displayPrice * qty);

  const rawCompareAt = Number(activeVariant?.compareAtPrice || resolvedProduct.pricing?.retail?.compareAt || 0);
  const previousUnitPrice =
    rawCompareAt > displayPrice ? rawCompareAt : calc.discountPct > 0 && activeBasePrice > displayPrice ? activeBasePrice : 0;
  const previousLineTotal = previousUnitPrice > 0 ? round2(previousUnitPrice * qty) : 0;
  const totalSavings = previousLineTotal > lineTotal ? round2(previousLineTotal - lineTotal) : 0;
  const discountPctRibbon = previousUnitPrice > displayPrice && displayPrice > 0
    ? Math.round(((previousUnitPrice - displayPrice) / previousUnitPrice) * 100)
    : calc.discountPct;

  const activeTierObj = isWholesaleActive ? resolvedProduct.pricing?.wholesale : resolvedProduct.pricing?.retail;
  const tierRows = buildDisplayTierRows(activeTierObj, activeBasePrice);

  const orderCount = Number(resolvedProduct.orderCount ?? 0);
  const inCompare = compareIds.includes(String(resolvedProduct.id));

  // Media gallery (images + videos)
  const rawImages: any[] = Array.isArray(resolvedProduct.images) ? resolvedProduct.images : [];
  const gallery: Array<{ id: string; url: string; isVideo: boolean }> = rawImages.length > 0
    ? rawImages.map((img: any, i: number) => ({
        id: String(img.id || i),
        url: normalizeMediaUrl(typeof img === 'string' ? img : img.url),
        isVideo: String(img.mediaType || img.assetType || '').toLowerCase() === 'video' || /\.(mp4|mov|webm)(\?|$)/i.test(String(img.url || '')),
      }))
    : resolvedProduct.primaryImage
      ? [{ id: 'p', url: normalizeMediaUrl(resolvedProduct.primaryImage), isVideo: false }]
      : [];

  const specEntries = kvEntries(resolvedProduct.specifications);
  const attrEntries = [
    ...kvEntries(resolvedProduct.attributes),
    ...kvEntries(resolvedProduct.attributesExtra),
  ];
  const tagsList: Array<{ id?: any; name: string }> = Array.isArray(resolvedProduct.tags)
    ? resolvedProduct.tags
        .map((t: any) => ({
          id: t?.id,
          name: typeof t === 'string' ? t : (isBn ? t?.nameBn || t?.name_bn || t?.nameEn || t?.name_en || t?.name : t?.nameEn || t?.name_en || t?.name || ''),
        }))
        .filter((t: any) => t.name)
    : [];
  const trustBadges: any[] = Array.isArray(resolvedProduct.trustBadges) ? resolvedProduct.trustBadges : [];
  const reviewsList: any[] = Array.isArray(reviewsQ.data?.reviews) && reviewsQ.data.reviews.length > 0
    ? reviewsQ.data.reviews
    : Array.isArray(resolvedProduct.reviews)
      ? resolvedProduct.reviews
      : [];
  const qaItems: any[] = Array.isArray(qaQ.data?.qa) ? qaQ.data.qa : [];
  const blogPosts: any[] = Array.isArray(resolvedProduct.blogPosts) ? resolvedProduct.blogPosts : [];

  const otherRecentlyViewed = recentlyViewed.filter((r) => r.id !== String(resolvedProduct.id)).slice(0, 6);
  const similarProducts: ProductItem[] = (similarQ.data?.products || []).filter((p) => p.id !== resolvedProduct.id).slice(0, 8);
  const moreForYouProducts: ProductItem[] = (moreForYouQ.data?.products || []).filter((p) => p.id !== resolvedProduct.id).slice(0, 8);
  const featuredPicks: ProductItem[] = (featuredPicksQ.data?.products || []).filter((p) => p.id !== resolvedProduct.id).slice(0, 8);

  const handleSelectOptionValue = (optName: string, valLabel: string) => {
    const next = { ...selectedOptions, [optName]: valLabel };
    setSelectedOptions(next);
    const hit = variants.find((v: any) => {
      const attrs = v.attributes || {};
      return Object.entries(next).every(([k, val]) => String(attrs[k] || '').toLowerCase() === val.toLowerCase());
    });
    if (hit) setSelectedVariantId(hit.id);
  };

  const handleComparePress = () => {
    const res = toggleCompare(String(resolvedProduct.id));
    if (res.full) {
      Alert.alert(
        isBn ? 'তুলনা তালিকা পূর্ণ' : 'Compare List Full',
        isBn
          ? `সর্বোচ্চ ${MAX_COMPARE_ITEMS}টি পণ্য তুলনা করা যায়। আগে একটি মুছুন।`
          : `Compare list is full (max ${MAX_COMPARE_ITEMS}). Remove an item first.`,
      );
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleAdd = (buyNow = false) => {
    if (effectiveStock <= 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCart(resolvedProduct, qty, selectedVariantId);
    if (buyNow) {
      router.push('/checkout');
    } else {
      Alert.alert(
        isBn ? 'কার্টে যোগ হয়েছে' : 'Added to Bag',
        `${resolvedProduct.title} × ${qty}`,
        [
          { text: isBn ? 'আরও দেখুন' : 'Keep Shopping', style: 'cancel' },
          { text: isBn ? 'কার্ট দেখুন' : 'View Cart', onPress: () => router.push('/(tabs)/cart') },
        ],
      );
    }
  };

  const handleShare = () => {
    void Share.share({
      message: `${resolvedProduct.title} — ${formatBdt(displayPrice, locale)} on Blooming Buy\nhttps://bloomingbuy.shop/${locale}/products/${resolvedProduct.id}`,
    });
  };

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'description', label: isBn ? 'বিবরণ' : 'Description' },
    { key: 'specs', label: isBn ? 'স্পেসিফিকেশন' : 'Specs', count: specEntries.length || undefined },
    { key: 'attributes', label: isBn ? 'বৈশিষ্ট্য' : 'Attributes', count: attrEntries.length || undefined },
    { key: 'tags', label: isBn ? 'ট্যাগ' : 'Tags', count: tagsList.length || undefined },
    ...(showProductReviews
      ? [{ key: 'reviews' as TabKey, label: isBn ? 'রিভিউ' : 'Reviews', count: Number(resolvedProduct.reviewCount || reviewsList.length) || undefined }]
      : []),
    { key: 'qa', label: 'Q&A', count: qaItems.length || undefined },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 150 }}>
        {/* 1. MEDIA GALLERY (Images + Videos + Fullscreen Zoom) */}
        <View style={{ position: 'relative' }}>
          <FlatList
            data={gallery}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / IMG_WIDTH);
              setActiveSlide(idx);
            }}
            renderItem={({ item }) =>
              item.isVideo ? (
                <ProductVideoSlide uri={item.url} />
              ) : (
                <Pressable onPress={() => setZoomImg(item.url)}>
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(item.url, 1080) }}
                    style={styles.heroImg}
                    contentFit="cover"
                  />
                </Pressable>
              )
            }
          />

          <View style={styles.floatingActions}>
            <Pressable
              onPress={() => (user ? wishMut.mutate() : router.push('/auth'))}
              style={styles.iconCircle}
              accessibilityLabel="Wishlist"
            >
              <Heart
                size={20}
                color={wished ? STOREFRONT_COLORS.danger : STOREFRONT_COLORS.plum}
                fill={wished ? STOREFRONT_COLORS.danger : 'none'}
              />
            </Pressable>
            <Pressable
              onPress={handleComparePress}
              style={[styles.iconCircle, inCompare && { backgroundColor: STOREFRONT_COLORS.plum }]}
              accessibilityLabel="Compare"
            >
              <GitCompare size={19} color={inCompare ? '#FFFFFF' : STOREFRONT_COLORS.plum} />
            </Pressable>
            <Pressable onPress={handleShare} style={styles.iconCircle} accessibilityLabel="Share">
              <Share2 size={19} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          {discountPctRibbon > 0 ? (
            <View style={styles.discountRibbon}>
              <Text style={styles.discountText}>-{discountPctRibbon}% OFF</Text>
            </View>
          ) : null}

          {gallery.length > 1 ? (
            <View style={styles.dots}>
              {gallery.map((g, idx) => (
                <View key={g.id} style={[styles.dot, idx === activeSlide && styles.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        {/* Thumbnail Strip */}
        {gallery.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbStrip}>
            {gallery.map((g, i) => (
              <Pressable
                key={g.id}
                onPress={() => setActiveSlide(i)}
                style={[styles.thumbItem, i === activeSlide && styles.thumbItemActive]}
              >
                {g.isVideo ? (
                  <View style={[styles.thumbImg, { backgroundColor: '#240826', alignItems: 'center', justifyContent: 'center' }]}>
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                  </View>
                ) : (
                  <Image source={{ uri: optimizeCloudinaryUrl(g.url, 180) }} style={styles.thumbImg} contentFit="cover" />
                )}
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.body}>
          {/* 2. BRAND, STOCK, TITLE, RATING + ORDER COUNT + COMPARE ACTION */}
          <View style={styles.metaTopRow}>
            <Text style={styles.brand}>
              {resolvedProduct.brandDetail
                ? isBn
                  ? resolvedProduct.brandDetail.nameBn || resolvedProduct.brandDetail.nameEn
                  : resolvedProduct.brandDetail.nameEn
                : resolvedProduct.brand || 'BLOOMING BUY'}
            </Text>
            <BadgePill
              label={
                effectiveStock > 0
                  ? isBn ? `স্টকে আছে (${effectiveStock})` : `In Stock (${effectiveStock})`
                  : isBn ? 'স্টক শেষ' : 'Out of Stock'
              }
              tone={effectiveStock > 0 ? 'success' : 'danger'}
            />
          </View>

          <Text
            style={[
              styles.title,
              { fontFamily: getFontFamily(locale, 'heading'), lineHeight: getLineHeight(locale, 23) },
            ]}
          >
            {resolvedProduct.title}
          </Text>

          {/* Rating (Admin CRM toggle) + Divider + Order Count */}
          <View style={styles.ratingOrderRow}>
            {showProductReviews ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Star size={15} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
                  <Text style={styles.ratingText}>
                    {Number(resolvedProduct.ratingAvg || 0).toFixed(1)} ({resolvedProduct.reviewCount || reviewsList.length || 0})
                  </Text>
                </View>
                <View style={styles.vertDiv} />
              </>
            ) : null}
            <Text style={styles.orderCountText}>
              {isBn ? 'অর্ডার: ' : 'Orders: '}
              <Text style={styles.orderCountNum}>{orderCount.toLocaleString()}</Text>
            </Text>
            {resolvedProduct.sku ? (
              <>
                <View style={styles.vertDiv} />
                <Text style={styles.skuText}>SKU: {activeVariant?.sku || resolvedProduct.sku}</Text>
              </>
            ) : null}
          </View>

          {/* Actions Strip: Wishlist + Compare + Share */}
          <View style={styles.actionsBar}>
            <Pressable
              onPress={handleComparePress}
              style={[styles.actionChip, inCompare && styles.actionChipActive]}
            >
              <GitCompare size={14} color={inCompare ? '#FFFFFF' : STOREFRONT_COLORS.plum} />
              <Text style={[styles.actionChipText, inCompare && { color: '#FFFFFF' }]}>
                {inCompare
                  ? isBn ? 'তুলনায় যুক্ত ✓' : 'In Compare ✓'
                  : isBn ? 'তুলনা করুন' : 'Compare'}
              </Text>
            </Pressable>
            <Pressable onPress={() => (user ? wishMut.mutate() : router.push('/auth'))} style={styles.actionChip}>
              <Heart
                size={14}
                color={wished ? STOREFRONT_COLORS.danger : STOREFRONT_COLORS.plum}
                fill={wished ? STOREFRONT_COLORS.danger : 'none'}
              />
              <Text style={styles.actionChipText}>
                {wished ? (isBn ? 'সেভ করা হয়েছে' : 'Saved') : (isBn ? 'উইশলিস্ট' : 'Wishlist')}
              </Text>
            </Pressable>
            <Pressable onPress={handleShare} style={styles.actionChip}>
              <Share2 size={14} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.actionChipText}>{isBn ? 'শেয়ার' : 'Share'}</Text>
            </Pressable>
          </View>

          {/* 3. OPTIONS & VARIANTS SELECTOR */}
          {options.length > 0 ? (
            <View style={styles.cardBox}>
              {options.map((opt: any) => {
                const optName = isBn ? opt.nameBn || opt.nameEn : opt.nameEn;
                const vals: any[] = Array.isArray(opt.values) ? opt.values : [];
                return (
                  <View key={opt.id || optName} style={{ gap: 8 }}>
                    <Text style={styles.secLabel}>{optName}</Text>
                    <View style={styles.pillWrap}>
                      {vals.map((val: any) => {
                        const vLabel = isBn ? val.valueBn || val.valueEn : val.valueEn;
                        const active = selectedOptions[optName] === vLabel;
                        return (
                          <Pressable
                            key={val.id || vLabel}
                            onPress={() => handleSelectOptionValue(optName, vLabel)}
                            style={[styles.variantChip, active && styles.variantChipActive]}
                          >
                            {val.hex ? <View style={[styles.colorDot, { backgroundColor: val.hex }]} /> : null}
                            <Text style={[styles.variantText, active && { color: '#FFFFFF' }]}>{vLabel}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : variants.length > 0 ? (
            <View style={styles.cardBox}>
              <Text style={styles.secLabel}>{isBn ? 'ভ্যারিয়েন্ট নির্বাচন করুন' : 'Select Variant'}</Text>
              <View style={styles.pillWrap}>
                {variants.map((v: any) => {
                  const active = selectedVariantId === v.id;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => setSelectedVariantId(active ? null : v.id)}
                      style={[styles.variantChip, active && styles.variantChipActive]}
                    >
                      <Text style={[styles.variantText, active && { color: '#FFFFFF' }]}>
                        {v.label || v.name || v.nameEn || v.sku}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* 4. COMPLEX PRICING CRITERIA MODEL + "YOU SAVE ৳..." (Exact Web PricingBlock Parity!) */}
          {/* NOTE: Retail/Wholesale labels are ONLY shown if the customer is an admin-approved wholesale member */}
          <View
            style={[
              styles.pricingCard,
              isWholesaleActive && styles.pricingCardWholesale,
            ]}
          >
            {/* Quantity Stepper Row above price */}
            <View style={styles.qtyRowInner}>
              <View>
                <Text style={styles.secLabel}>{isBn ? 'পরিমাণ' : 'Quantity'}</Text>
                {wholesaleAvailable && !isWholesaleActive ? (
                  <Text style={styles.moqHint}>
                    {isBn ? `(হোলসেল শুরু ${moq}+ পিস থেকে)` : `(Wholesale starts from ${moq}+)`}
                  </Text>
                ) : null}
              </View>
              <View style={styles.stepper}>
                <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.stepBtn}>
                  <Minus size={16} color={STOREFRONT_COLORS.plum} />
                </Pressable>
                <TextInput
                  value={String(qty)}
                  onChangeText={(t) => {
                    const n = parseInt(t.replace(/[^\d]/g, ''), 10);
                    if (Number.isFinite(n) && n >= 1) setQty(Math.min(maxAllowedQty, n));
                    else if (t === '') setQty(1);
                  }}
                  keyboardType="number-pad"
                  style={styles.qtyInput}
                />
                <Pressable onPress={() => setQty((q) => Math.min(maxAllowedQty, q + 1))} style={styles.stepBtn}>
                  <Plus size={16} color={STOREFRONT_COLORS.plum} />
                </Pressable>
              </View>
            </View>

            {/* Active Mode / Volume Discount Badges */}
            <View style={styles.pricingBadgesRow}>
              {isApprovedWholesaleUser ? (
                <BadgePill
                  label={isWholesaleActive ? (isBn ? 'হোলসেল রেট' : 'Wholesale') : (isBn ? 'রিটেইল রেট' : 'Retail')}
                  tone={isWholesaleActive ? 'gold' : 'plum'}
                />
              ) : null}
              {calc.discountPct > 0 ? (
                <BadgePill
                  label={isBn ? `-${calc.discountPct}% ভলিউম ছাড়` : `-${calc.discountPct}% volume tier`}
                  tone="success"
                />
              ) : null}
            </View>

            {/* Unit Price Row */}
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatBdt(displayPrice, locale)}</Text>
              <Text style={styles.perUnit}>{isBn ? '/ পিস' : '/ unit'}</Text>
              {previousUnitPrice > displayPrice ? (
                <Text style={styles.compareAt}>{formatBdt(previousUnitPrice, locale)}</Text>
              ) : null}
            </View>

            {/* Total Box + "You save ৳..." (Exact Web PricingBlock Gradient Box) */}
            <View style={styles.totalSavingsBox}>
              <View style={styles.metaTopRow}>
                <Text style={styles.totalBoxLabel}>
                  {isBn ? `মোট (${qty}টি)` : `Total (${qty} ${qty === 1 ? 'item' : 'items'})`}
                </Text>
                <Text style={styles.totalBoxAmount}>{formatBdt(lineTotal, locale)}</Text>
              </View>
              {totalSavings > 0 ? (
                <View style={[styles.metaTopRow, { marginTop: 4 }]}>
                  <Text style={styles.youSaveText}>
                    {isBn
                      ? `আপনার সাশ্রয় ${formatBdt(totalSavings, locale)}`
                      : `You save ${formatBdt(totalSavings, locale)}`}
                  </Text>
                  <Text style={styles.prevTotalStrike}>{formatBdt(previousLineTotal, locale)}</Text>
                </View>
              ) : null}
            </View>

            {/* Interactive Volume Tier Pricing Table (Qty Range | Discount | Unit) */}
            {tierRows.length > 0 ? (
              <View style={styles.tierTable}>
                <View style={styles.tierTableHead}>
                  <Text style={[styles.tierHeadCell, { flex: 1.2 }]}>{isBn ? 'পরিমাণ' : 'Qty Range'}</Text>
                  <Text style={[styles.tierHeadCell, { flex: 0.9, textAlign: 'center' }]}>{isBn ? 'ছাড়' : 'Discount'}</Text>
                  <Text style={[styles.tierHeadCell, { flex: 1, textAlign: 'right' }]}>{isBn ? 'প্রতি পিস' : 'Unit'}</Text>
                </View>
                {tierRows.map((row, idx) => {
                  const isCurrentRow = qty >= row.minQty && (row.maxQty == null || qty <= row.maxQty);
                  return (
                    <Pressable
                      key={idx}
                      onPress={() => setQty(Math.min(maxAllowedQty, row.minQty))}
                      style={[styles.tierTableRow, isCurrentRow && styles.tierTableRowActive]}
                    >
                      <Text style={[styles.tierCell, { flex: 1.2 }, isCurrentRow && styles.tierCellActive]}>
                        {row.label} {isBn ? 'পিস' : 'pcs'}
                      </Text>
                      <Text
                        style={[
                          styles.tierCell,
                          { flex: 0.9, textAlign: 'center', color: row.discountPct > 0 ? STOREFRONT_COLORS.success : STOREFRONT_COLORS.textMuted },
                          isCurrentRow && { fontWeight: '800' },
                        ]}
                      >
                        {row.discountPct > 0 ? `-${row.discountPct}%` : '—'}
                      </Text>
                      <Text style={[styles.tierCell, { flex: 1, textAlign: 'right' }, isCurrentRow && styles.tierCellActive]}>
                        {formatBdt(row.unitPrice, locale)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* Wholesale MOQ Met Pill (Approved Wholesale Members Only) */}
            {isWholesaleActive ? (
              <View style={styles.moqMetBanner}>
                <Sparkles size={14} color={STOREFRONT_COLORS.goldInk} />
                <Text style={styles.moqMetText}>
                  {isBn ? 'MOQ পূরণ হয়েছে — হোলসেল মূল্য প্রযোজ্য' : 'Meets MOQ — wholesale price applies'}
                </Text>
              </View>
            ) : null}

            {/* Free Shipping Unlocked Banner */}
            {lineTotal >= FREE_SHIPPING_THRESHOLD_DEFAULT ? (
              <View style={styles.freeShipBanner}>
                <CheckCircle2 size={14} color={STOREFRONT_COLORS.success} />
                <Text style={styles.freeShipText}>
                  {isBn ? 'এই অর্ডারে ফ্রি ডেলিভারি আনলক হয়েছে!' : 'Free shipping + no service charge on this order'}
                </Text>
              </View>
            ) : null}
          </View>

          {/* 5. ORDER PROTECTION & TRUST BADGES */}
          <View style={styles.guaranteeRow}>
            <View style={styles.guaranteeItem}>
              <Truck size={15} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.guaranteeText}>{isBn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery'}</Text>
            </View>
            <View style={styles.guaranteeItem}>
              <ShieldCheck size={15} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.guaranteeText}>{isBn ? '১০০% অরিজিনাল গ্যারান্টি' : '100% Genuine Product'}</Text>
            </View>
          </View>

          {trustBadges.length > 0 ? (
            <View style={styles.pillWrap}>
              {trustBadges.map((b: any) => (
                <Pressable
                  key={b.id}
                  onPress={() => router.push({ pathname: '/(tabs)/shop', params: { trustBadge: b.slug } })}
                  style={styles.trustPill}
                >
                  <ShieldCheck size={13} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.trustPillText}>{isBn ? b.nameBn || b.nameEn : b.nameEn}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* 6. PRODUCT BANNER CAROUSEL (Auto-rotating 3:1 Web Parity!) */}
          {banners.length > 0 ? (
            <View style={{ gap: 8 }}>
              <FlatList
                ref={bannerRef}
                data={banners}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                keyExtractor={(b, i) => String(b.id || i)}
                getItemLayout={(_, index) => ({ length: BANNER_WIDTH, offset: BANNER_WIDTH * index, index })}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / BANNER_WIDTH);
                  if (idx >= 0 && idx < banners.length) setBannerIdx(idx);
                }}
                renderItem={({ item: bn }) => {
                  const url = normalizeMediaUrl(typeof bn === 'string' ? bn : bn.imageUrl || bn.url);
                  if (!url) return null;
                  return (
                    <Pressable
                      onPress={() => {
                        if (bn?.linkUrl) void Linking.openURL(String(bn.linkUrl));
                      }}
                      style={[styles.productBannerWrap, { width: BANNER_WIDTH }]}
                    >
                      <Image
                        source={{ uri: optimizeCloudinaryUrl(url, 960) }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    </Pressable>
                  );
                }}
              />
              {banners.length > 1 ? (
                <View style={styles.bannerDots}>
                  {banners.map((_, i) => (
                    <View key={i} style={[styles.bDot, i === bannerIdx && styles.bDotActive]} />
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* 7. 6 WEB PRODUCT DETAIL TABS (Description · Specs · Attributes · Tags · Reviews · Q&A) */}
          <View style={styles.tabsContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBar}>
              {tabs.map((t) => {
                const active = activeTab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setActiveTab(t.key)}
                    style={[styles.tabPill, active && styles.tabPillActive]}
                  >
                    <Text style={[styles.tabPillText, active && { color: '#FFFFFF' }]}>
                      {t.label}
                      {t.count ? ` (${t.count})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.tabContent}>
              {activeTab === 'description' && (
                <View style={{ gap: 10 }}>
                  {descBlocks.length > 0 ? (
                    descBlocks.map((blk, i) =>
                      blk.type === 'image' ? (
                        <Image
                          key={i}
                          source={{ uri: optimizeCloudinaryUrl(blk.url, 960) }}
                          style={styles.inlineDescImg}
                          contentFit="contain"
                        />
                      ) : (
                        <Text key={i} style={[styles.descText, { lineHeight: getLineHeight(locale, 14.5) }]}>
                          {blk.text}
                        </Text>
                      ),
                    )
                  ) : (
                    <Text style={styles.emptyTab}>
                      {isBn ? 'পণ্যের বিবরণ শীঘ্রই যুক্ত করা হবে।' : 'Product details will be added shortly.'}
                    </Text>
                  )}
                </View>
              )}

              {activeTab === 'specs' && (
                specEntries.length > 0 ? (
                  <View style={styles.kvTable}>
                    {specEntries.map(([k, v], i) => (
                      <View key={k} style={[styles.kvRow, i < specEntries.length - 1 && styles.kvBorder]}>
                        <Text style={styles.kvKey}>{k}</Text>
                        <Text style={styles.kvVal}>{v}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyTab}>{isBn ? 'কোনো স্পেসিফিকেশন নেই।' : 'No specifications listed yet.'}</Text>
                )
              )}

              {activeTab === 'attributes' && (
                attrEntries.length > 0 ? (
                  <View style={styles.kvTable}>
                    {attrEntries.map(([k, v], i) => (
                      <View key={k} style={[styles.kvRow, i < attrEntries.length - 1 && styles.kvBorder]}>
                        <Text style={styles.kvKey}>{k}</Text>
                        <Text style={styles.kvVal}>{v}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyTab}>{isBn ? 'কোনো অ্যাট্রিবিউট নেই।' : 'No key attributes listed yet.'}</Text>
                )
              )}

              {activeTab === 'tags' && (
                tagsList.length > 0 ? (
                  <View style={styles.pillWrap}>
                    {tagsList.map((tg, i) => (
                      <Pressable
                        key={tg.id || i}
                        onPress={() => router.push({ pathname: '/(tabs)/shop', params: { q: tg.name } })}
                        style={styles.tagChip}
                      >
                        <Tag size={12} color={STOREFRONT_COLORS.plum} />
                        <Text style={styles.tagChipText}>#{tg.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyTab}>{isBn ? 'কোনো ট্যাগ যুক্ত নেই।' : 'No tags attached yet.'}</Text>
                )
              )}

              {showProductReviews && activeTab === 'reviews' && (
                <View style={{ gap: 12 }}>
                  {/* Sort & Star Filter Pills (Web Parity) */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {(
                      [
                        ['newest', isBn ? 'নতুন' : 'Newest'],
                        ['helpful', isBn ? 'সহায়ক' : 'Most Helpful'],
                        ['highest', '⭐ Highest'],
                        ['lowest', '⭐ Lowest'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <Pressable
                        key={k}
                        onPress={() => setReviewSort(k)}
                        style={[styles.miniPill, reviewSort === k && styles.miniPillActive]}
                      >
                        <Text style={[styles.miniPillText, reviewSort === k && { color: '#FFFFFF' }]}>{lbl}</Text>
                      </Pressable>
                    ))}
                    {[5, 4, 3, 2, 1].map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => setReviewFilterStar(reviewFilterStar === st ? undefined : st)}
                        style={[styles.miniPill, reviewFilterStar === st && styles.miniPillActive]}
                      >
                        <Text style={[styles.miniPillText, reviewFilterStar === st && { color: '#FFFFFF' }]}>{st}★</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  {reviewsList.length > 0 ? (
                    reviewsList.map((rv: any, i: number) => (
                      <View key={rv.id || i} style={styles.reviewCard}>
                        <View style={styles.metaTopRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.reviewAuthor}>{rv.user?.name || rv.authorName || 'Customer'}</Text>
                            {rv.verifiedPurchase ? (
                              <BadgePill label={isBn ? 'ভেরিফায়েড' : 'Verified'} tone="success" />
                            ) : null}
                          </View>
                          <View style={{ flexDirection: 'row', gap: 2 }}>
                            {Array.from({ length: Number(rv.rating || 5) }).map((_, s) => (
                              <Star key={s} size={12} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
                            ))}
                          </View>
                        </View>
                        {rv.title ? <Text style={styles.reviewTitle}>{rv.title}</Text> : null}
                        <Text style={styles.descText}>{rv.body || rv.comment}</Text>
                        {rv.id ? (
                          <Pressable
                            onPress={() => (user ? helpfulMut.mutate(String(rv.id)) : router.push('/auth'))}
                            style={styles.helpfulBtn}
                          >
                            <ThumbsUp size={12} color={STOREFRONT_COLORS.plum} />
                            <Text style={styles.helpfulText}>
                              {isBn ? 'সহায়ক' : 'Helpful'} ({rv.helpfulCount || 0})
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyTab}>{isBn ? 'প্রথম রিভিউ দিন!' : 'Be the first to review this product!'}</Text>
                  )}

                  {/* Write Review Form */}
                  <View style={styles.formBox}>
                    <Text style={styles.secLabel}>{isBn ? 'রিভিউ লিখুন' : 'Write a Review'}</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Pressable key={n} onPress={() => setReviewRating(n)}>
                          <Star
                            size={24}
                            color={STOREFRONT_COLORS.goldInk}
                            fill={n <= reviewRating ? STOREFRONT_COLORS.gold : 'transparent'}
                          />
                        </Pressable>
                      ))}
                    </View>
                    <TextInput
                      value={reviewTitle}
                      onChangeText={setReviewTitle}
                      placeholder={isBn ? 'শিরোনাম (ঐচ্ছিক)' : 'Headline (optional)'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={styles.input}
                    />
                    <TextInput
                      value={reviewComment}
                      onChangeText={setReviewComment}
                      multiline
                      placeholder={isBn ? 'পণ্যটি সম্পর্কে আপনার অভিজ্ঞতা লিখুন…' : 'Share your experience with this product…'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={[styles.input, { minHeight: 74, textAlignVertical: 'top', paddingTop: 10 }]}
                    />
                    <LuxuryButton
                      label={user ? (isBn ? 'রিভিউ জমা দিন' : 'Submit Review') : (isBn ? 'রিভিউ দিতে সাইন ইন করুন' : 'Sign In to Review')}
                      loading={reviewMut.isPending}
                      onPress={() => {
                        if (!user) {
                          router.push('/auth');
                          return;
                        }
                        if (!reviewComment.trim()) return;
                        reviewMut.mutate();
                      }}
                    />
                  </View>
                </View>
              )}

              {activeTab === 'qa' && (
                <View style={{ gap: 12 }}>
                  {qaItems.length > 0 ? (
                    qaItems.map((q: any, i: number) => (
                      <View key={q.id || i} style={styles.reviewCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <MessageCircleQuestion size={15} color={STOREFRONT_COLORS.plum} />
                          <Text style={styles.reviewTitle}>Q: {q.question}</Text>
                        </View>
                        {q.answer ? (
                          <Text style={[styles.descText, { color: STOREFRONT_COLORS.plum }]}>
                            A (Blooming Buy): {q.answer}
                          </Text>
                        ) : (
                          <Text style={styles.emptyTab}>{isBn ? 'উত্তরের অপেক্ষায়…' : 'Awaiting answer from Blooming Buy…'}</Text>
                        )}
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyTab}>{isBn ? 'এখনও কোনো প্রশ্ন নেই। আপনার প্রশ্ন জিজ্ঞাসা করুন!' : 'No questions yet. Ask us anything!'}</Text>
                  )}

                  <View style={styles.formBox}>
                    <Text style={styles.secLabel}>{isBn ? 'প্রশ্ন জিজ্ঞাসা করুন' : 'Ask a Question'}</Text>
                    <TextInput
                      value={qaQuestion}
                      onChangeText={setQaQuestion}
                      placeholder={isBn ? 'এই পণ্যটি সম্পর্কে প্রশ্ন লিখুন…' : 'Ask about ingredients, shades, delivery…'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={styles.input}
                    />
                    <LuxuryButton
                      label={isBn ? 'প্রশ্ন পাঠান' : 'Submit Question'}
                      loading={qaMut.isPending}
                      disabled={qaQuestion.trim().length < 5}
                      onPress={() => qaMut.mutate()}
                    />
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* 8. LINKED BLOOMING BLOG POSTS */}
          {blogPosts.length > 0 ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>{isBn ? 'সম্পর্কিত ব্লুমিং ব্লগ' : 'Featured in Blooming Blog'}</Text>
              {blogPosts.map((bp: any) => (
                <Pressable
                  key={bp.id || bp.slug}
                  onPress={() => router.push(`/blog/${bp.slug}`)}
                  style={styles.blogRow}
                >
                  <BookOpen size={18} color={STOREFRONT_COLORS.plum} />
                  <Text numberOfLines={2} style={styles.blogTitle}>{bp.title}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* 9. RECENTLY VIEWED (Exact Web RecentlyViewedProducts Parity) */}
        {otherRecentlyViewed.length > 0 ? (
          <View style={styles.railSection}>
            <View style={styles.railHeaderRow}>
              <Clock size={16} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.railTitle}>{isBn ? 'সম্প্রতি দেখা পণ্য' : 'Recently Viewed'}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {otherRecentlyViewed.map((rv) => (
                <Pressable key={rv.id} onPress={() => router.push(`/product/${rv.id}`)} style={styles.recentCard}>
                  {rv.image ? (
                    <Image source={{ uri: optimizeCloudinaryUrl(rv.image, 360) }} style={styles.recentImg} contentFit="cover" />
                  ) : (
                    <View style={[styles.recentImg, { backgroundColor: STOREFRONT_COLORS.surfaceSubtle }]} />
                  )}
                  <Text numberOfLines={2} style={styles.recentTitle}>{rv.title}</Text>
                  <Text style={styles.recentPrice}>{formatBdt(rv.price, locale)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 10. SIMILAR IN THIS CATEGORY */}
        {similarProducts.length > 0 ? (
          <View style={styles.railSection}>
            <SectionHeader
              eyebrow={isBn ? 'একই ক্যাটাগরি' : 'Same Category'}
              title={isBn ? 'একই ধরনের আরও পণ্য' : 'Similar in This Category'}
              actionLabel={isBn ? 'সব দেখুন' : 'View all'}
              onActionPress={() =>
                router.push({
                  pathname: '/(tabs)/shop',
                  params: resolvedProduct?.categoryId ? { category: resolvedProduct.categoryId } : undefined,
                })
              }
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {similarProducts.map((p) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 11. MORE PRODUCTS FOR YOU */}
        {moreForYouProducts.length > 0 ? (
          <View style={styles.railSection}>
            <SectionHeader
              eyebrow={isBn ? 'আপনার জন্য বাছাইকৃত' : 'Curated For You'}
              title={isBn ? 'আপনার জন্য আরও পণ্য' : 'More Products For You'}
              actionLabel={isBn ? 'সব দেখুন' : 'View all'}
              onActionPress={() => router.push('/(tabs)/shop')}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {moreForYouProducts.map((p) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 12. FEATURED PICKS (Exact Web Rounded Muted Panel) */}
        {featuredPicks.length > 0 ? (
          <View style={styles.featuredWrap}>
            <SectionHeader
              eyebrow={isBn ? 'ব্লুমিং বাই স্পটলাইট' : 'Blooming Buy Spotlight'}
              title={isBn ? 'ফিচার্ড পিকস' : 'Featured Picks'}
              actionLabel={isBn ? 'সব দেখুন' : 'See all'}
              onActionPress={() => router.push({ pathname: '/(tabs)/shop', params: { collection: 'featured' } })}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {featuredPicks.map((p) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Compare Floating Dock (above sticky CTA bar) */}
      <CompareDock bottomOffset={86} />

      {/* Sticky Add to Cart + Buy Now Bar */}
      <View style={styles.stickyBar}>
        <LuxuryButton
          label={isBn ? 'কার্টে যোগ করুন' : 'Add to Cart'}
          variant="outline"
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(false)}
          style={{ flex: 1 }}
          locale={locale}
        />
        <LuxuryButton
          label={isBn ? 'এখনই কিনুন' : 'Buy Now'}
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(true)}
          style={{ flex: 1 }}
          locale={locale}
        />
      </View>

      {/* Fullscreen Image Zoom Modal */}
      <Modal visible={Boolean(zoomImg)} transparent animationType="fade" onRequestClose={() => setZoomImg(null)}>
        <View style={styles.zoomOverlay}>
          <Pressable onPress={() => setZoomImg(null)} style={styles.zoomClose}>
            <X size={24} color="#FFFFFF" />
          </Pressable>
          {zoomImg ? <Image source={{ uri: zoomImg }} style={styles.zoomImg} contentFit="contain" /> : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: STOREFRONT_COLORS.canvas },
  errTitle: { fontSize: 16, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  heroImg: { width: IMG_WIDTH, height: IMG_WIDTH * 0.96, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  floatingActions: { position: 'absolute', top: 14, right: 14, gap: 8 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  discountRibbon: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: STOREFRONT_COLORS.cta,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  discountText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotActive: { width: 20, backgroundColor: STOREFRONT_COLORS.plum },
  thumbStrip: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  thumbItem: { borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbItemActive: { borderColor: STOREFRONT_COLORS.plum },
  thumbImg: { width: 58, height: 58 },
  body: { padding: 16, gap: 14 },
  metaTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brand: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1, color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  title: { fontSize: 22, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  ratingOrderRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  ratingText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  vertDiv: { width: 1, height: 14, backgroundColor: STOREFRONT_COLORS.borderStrong },
  orderCountText: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary },
  orderCountNum: { fontWeight: '800', color: STOREFRONT_COLORS.plum },
  skuText: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  actionsBar: { flexDirection: 'row', gap: 8 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  actionChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  actionChipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  pricingCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: 'rgba(131, 2, 131, 0.28)',
    backgroundColor: '#FFFDFB',
    padding: 15,
    gap: 11,
  },
  pricingCardWholesale: {
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  qtyRowInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moqHint: { fontSize: 11, color: STOREFRONT_COLORS.goldInk, fontWeight: '600', marginTop: 2 },
  pricingBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  price: { fontSize: 28, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  perUnit: { fontSize: 12.5, color: STOREFRONT_COLORS.textMuted, fontWeight: '600' },
  compareAt: { fontSize: 15, color: STOREFRONT_COLORS.textMuted, textDecorationLine: 'line-through', marginLeft: 4 },
  totalSavingsBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(131, 2, 131, 0.2)',
    backgroundColor: '#FAF2FB',
    padding: 12,
  },
  totalBoxLabel: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  totalBoxAmount: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  youSaveText: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.success },
  prevTotalStrike: { fontSize: 12.5, color: STOREFRONT_COLORS.textMuted, textDecorationLine: 'line-through' },
  tierTable: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  tierTableHead: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  tierHeadCell: { fontSize: 11, fontWeight: '800', color: STOREFRONT_COLORS.textMuted, textTransform: 'uppercase' },
  tierTableRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  tierTableRowActive: { backgroundColor: '#F6E8F8' },
  tierCell: { fontSize: 12.5, color: STOREFRONT_COLORS.textPrimary, fontWeight: '600' },
  tierCellActive: { color: STOREFRONT_COLORS.plum, fontWeight: '800' },
  moqMetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 9,
    borderRadius: RADIUS.md,
    backgroundColor: '#FDF1D6',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  moqMetText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  freeShipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 9,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.successBg,
  },
  freeShipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.success },
  guaranteeRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  guaranteeItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  guaranteeText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  trustPillText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  cardBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 10,
  },
  secLabel: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase', letterSpacing: 0.4 },
  variantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  variantChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  colorDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(0,0,0,0.2)' },
  variantText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  stepBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  qtyInput: { width: 42, textAlign: 'center', fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum, paddingVertical: 0 },
  productBannerWrap: {
    aspectRatio: 3 / 1,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  bannerDots: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  bDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: STOREFRONT_COLORS.borderStrong },
  bDotActive: { width: 18, backgroundColor: STOREFRONT_COLORS.plum },
  tabsContainer: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  tabBar: { padding: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: STOREFRONT_COLORS.border },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  tabPillActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  tabPillText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tabContent: { padding: 14 },
  descText: { fontSize: 14, color: STOREFRONT_COLORS.textPrimary, lineHeight: 21 },
  inlineDescImg: { width: '100%', height: 220, borderRadius: RADIUS.md, backgroundColor: STOREFRONT_COLORS.canvas },
  emptyTab: { fontSize: 13, color: STOREFRONT_COLORS.textMuted, fontStyle: 'italic' },
  kvTable: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: STOREFRONT_COLORS.border, overflow: 'hidden' },
  kvRow: { flexDirection: 'row', padding: 10, gap: 10, backgroundColor: STOREFRONT_COLORS.canvas },
  kvBorder: { borderBottomWidth: 1, borderBottomColor: STOREFRONT_COLORS.border },
  kvKey: { flex: 1, fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  kvVal: { flex: 1.4, fontSize: 12.5, color: STOREFRONT_COLORS.textPrimary },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
  },
  tagChipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  miniPillActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  miniPillText: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  reviewCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 12,
    gap: 5,
  },
  reviewAuthor: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  reviewTitle: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  helpfulBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  helpfulText: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  formBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 12,
    gap: 10,
  },
  input: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: STOREFRONT_COLORS.textPrimary,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  blogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  blogTitle: { flex: 1, fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  railSection: { marginTop: 18, gap: 6 },
  railHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: 4 },
  railTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  hRail: { paddingHorizontal: 16, gap: 12 },
  recentCard: {
    width: 136,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
    paddingBottom: 10,
    gap: 6,
  },
  recentImg: { width: '100%', height: 116 },
  recentTitle: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum, paddingHorizontal: 8 },
  recentPrice: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.cta, paddingHorizontal: 8 },
  featuredWrap: {
    marginTop: 22,
    marginHorizontal: 12,
    paddingVertical: 16,
    borderRadius: RADIUS.xl,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  stickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: STOREFRONT_COLORS.border,
  },
  zoomOverlay: { flex: 1, backgroundColor: 'rgba(10, 4, 14, 0.94)', alignItems: 'center', justifyContent: 'center' },
  zoomClose: { position: 'absolute', top: 52, right: 20, zIndex: 10, padding: 10 },
  zoomImg: { width: IMG_WIDTH, height: IMG_WIDTH * 1.2 },
});
