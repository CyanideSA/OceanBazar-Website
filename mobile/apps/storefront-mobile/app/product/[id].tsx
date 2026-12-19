import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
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
  Heart,
  MessageCircleQuestion,
  Minus,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Tag,
  Truck,
  X,
} from 'lucide-react-native';
import {
  calculateProductPrice,
  formatBdt,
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
  STOREFRONT_COLORS,
  TOUCH_MIN,
} from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import { ProductCard } from '../../src/components/ProductCard';

const IMG_WIDTH = Dimensions.get('window').width;

type TabKey = 'description' | 'specs' | 'attributes' | 'tags' | 'reviews' | 'qa';

type DescBlock = { type: 'text'; text: string } | { type: 'image'; url: string };

/** Splits HTML description into text blocks + inline image blocks so embedded product media renders natively! */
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

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { locale, shoppingMode, user, addToCart } = useStoreApp();
  const isBn = locale === 'bn';

  const productQ = useQuery({
    queryKey: ['product', id, locale],
    queryFn: () => storefrontApi.product(String(id), locale),
    enabled: Boolean(id),
  });

  const resolvedProduct: any = productQ.data?.product || ((productQ.data as any)?.id ? productQ.data : null);

  const relatedQ = useQuery({
    queryKey: ['related-products', resolvedProduct?.categoryId, locale],
    queryFn: () =>
      storefrontApi.products({
        limit: 8,
        lang: locale,
        ...(resolvedProduct?.categoryId ? { category: resolvedProduct.categoryId } : { collection: 'featured' }),
      }),
    enabled: Boolean(resolvedProduct?.id),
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

  const reviewMut = useMutation({
    mutationFn: () =>
      storefrontApi.submitReview({
        productId: String(resolvedProduct?.id),
        rating: reviewRating,
        title: reviewTitle.trim() || undefined,
        comment: reviewComment.trim(),
      }),
    onSuccess: () => {
      setReviewTitle('');
      setReviewComment('');
      Alert.alert(isBn ? 'ধন্যবাদ!' : 'Thank You!', isBn ? 'আপনার রিভিউ জমা হয়েছে।' : 'Your review has been submitted.');
      void qc.invalidateQueries({ queryKey: ['product', id, locale] });
    },
    onError: (err: any) => Alert.alert('Review Error', err?.response?.data?.error || 'Could not submit review.'),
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
      Alert.alert(isBn ? 'প্রশ্ন জমা হয়েছে' : 'Question Submitted', isBn ? 'আমাদের টিম শীঘ্রই উত্তর দেবে।' : 'Our team will answer your question shortly.');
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
  const isWholesaleMode = shoppingMode === 'wholesale' && user?.userType === 'wholesale';

  const calc = calculateProductPrice(
    isWholesaleMode ? 'wholesale' : 'retail',
    resolvedProduct.pricing,
    qty,
    resolvedProduct.moq || 1,
    activeVariant?.priceOverride ?? null,
  );
  const displayPrice = calc.unitPrice || Number(resolvedProduct.retailPrice || 0);
  const compareAt = Number(activeVariant?.compareAtPrice || resolvedProduct.pricing?.retail?.compareAt || 0);
  const discountPct = compareAt > displayPrice && displayPrice > 0
    ? Math.round(((compareAt - displayPrice) / compareAt) * 100)
    : 0;

  const retailBands = parseTierBands(resolvedProduct.pricing?.retail);
  const wholesaleBands = parseTierBands(resolvedProduct.pricing?.wholesale);

  // Combine images + videos into a single swipeable media gallery (exact Web parity!)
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

  const banners: any[] = Array.isArray(resolvedProduct.banners) ? resolvedProduct.banners : [];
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
  const reviewsList: any[] = Array.isArray(resolvedProduct.reviews) ? resolvedProduct.reviews : [];
  const qaItems: any[] = Array.isArray(qaQ.data?.qa) ? qaQ.data.qa : [];
  const blogPosts: any[] = Array.isArray(resolvedProduct.blogPosts) ? resolvedProduct.blogPosts : [];
  const relatedProducts: ProductItem[] = (relatedQ.data?.products || []).filter((p) => p.id !== resolvedProduct.id).slice(0, 8);

  const handleSelectOptionValue = (optName: string, valLabel: string) => {
    const next = { ...selectedOptions, [optName]: valLabel };
    setSelectedOptions(next);
    const hit = variants.find((v: any) => {
      const attrs = v.attributes || {};
      return Object.entries(next).every(([k, val]) => String(attrs[k] || '').toLowerCase() === val.toLowerCase());
    });
    if (hit) setSelectedVariantId(hit.id);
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
    { key: 'reviews', label: isBn ? 'রিভিউ' : 'Reviews', count: Number(resolvedProduct.reviewCount || reviewsList.length) || undefined },
    { key: 'qa', label: 'Q&A', count: qaItems.length || undefined },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* 1. Full Media Gallery (Images + Videos + Fullscreen Zoom) */}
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
            <Pressable onPress={handleShare} style={styles.iconCircle} accessibilityLabel="Share">
              <Share2 size={19} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          {discountPct > 0 ? (
            <View style={styles.discountRibbon}>
              <Text style={styles.discountText}>-{discountPct}% OFF</Text>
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
          {/* 2. Brand, Stock, Title, Rating, SKU, Price */}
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

          <View style={styles.ratingRow}>
            <Star size={15} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
            <Text style={styles.ratingText}>
              {Number(resolvedProduct.ratingAvg || 4.9).toFixed(1)} ({resolvedProduct.reviewCount || reviewsList.length || 0}{' '}
              {isBn ? 'রিভিউ' : 'reviews'})
            </Text>
            {resolvedProduct.sku ? <Text style={styles.skuText}>· SKU: {activeVariant?.sku || resolvedProduct.sku}</Text> : null}
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatBdt(displayPrice, locale)}</Text>
            {compareAt > displayPrice ? (
              <Text style={styles.compareAt}>{formatBdt(compareAt, locale)}</Text>
            ) : null}
            {isWholesaleMode ? <BadgePill label="WHOLESALE RATE" tone="magenta" /> : null}
          </View>

          {/* 3. Trust Guarantee Strip + Product-Linked Trust Badges */}
          <View style={styles.guaranteeRow}>
            <View style={styles.guaranteeItem}>
              <Truck size={15} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.guaranteeText}>{isBn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery'}</Text>
            </View>
            <View style={styles.guaranteeItem}>
              <ShieldCheck size={15} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.guaranteeText}>{isBn ? '১০০% অরিজিনাল' : '100% Authentic'}</Text>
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

          {/* 4. Options & Variants Selector (Color Swatches + Pills — Exact Web Parity) */}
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
                            {val.hex ? (
                              <View style={[styles.colorDot, { backgroundColor: val.hex }]} />
                            ) : null}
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
                        {v.label || v.nameEn || v.sku}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* 5. Tiered Pricing Table (Retail & Wholesale — Exact Web Parity) */}
          {(retailBands.length > 0 || (isWholesaleMode && wholesaleBands.length > 0)) ? (
            <View style={styles.cardBox}>
              <Text style={styles.secLabel}>
                {isWholesaleMode
                  ? isBn ? 'হোলসেল টিয়ার প্রাইসিং' : 'Wholesale Tiered Pricing'
                  : isBn ? 'বেশি কিনলে আরও ছাড় (টিয়ার প্রাইসিং)' : 'Volume Tier Pricing'}
              </Text>
              {(isWholesaleMode && wholesaleBands.length > 0 ? wholesaleBands : retailBands).map((b, i) => (
                <View key={i} style={styles.tierRow}>
                  <Text style={styles.tierQty}>
                    {b.minQty}{b.maxQty ? ` – ${b.maxQty}` : '+'} {isBn ? 'পিস' : 'pcs'}
                  </Text>
                  <BadgePill label={`-${b.discountPct}% OFF`} tone="gold" />
                </View>
              ))}
            </View>
          ) : null}

          {/* 6. Quantity Stepper */}
          <View style={styles.qtyRow}>
            <Text style={styles.secLabel}>{isBn ? 'পরিমাণ' : 'Quantity'}</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => setQty((q) => Math.max(resolvedProduct.moq || 1, q - 1))}
                style={styles.stepBtn}
              >
                <Minus size={16} color={STOREFRONT_COLORS.plum} />
              </Pressable>
              <Text style={styles.qtyVal}>{qty}</Text>
              <Pressable
                onPress={() => setQty((q) => Math.min(Math.max(1, effectiveStock), q + 1))}
                style={styles.stepBtn}
              >
                <Plus size={16} color={STOREFRONT_COLORS.plum} />
              </Pressable>
            </View>
          </View>

          {/* 7. Product Banners (if uploaded in Media section!) */}
          {banners.length > 0 ? (
            <View style={{ gap: 10 }}>
              {banners.map((bn: any, i: number) => {
                const url = normalizeMediaUrl(typeof bn === 'string' ? bn : bn.url);
                if (!url) return null;
                return (
                  <Image
                    key={i}
                    source={{ uri: optimizeCloudinaryUrl(url, 960) }}
                    style={styles.productBannerImg}
                    contentFit="cover"
                  />
                );
              })}
            </View>
          ) : null}

          {/* 8. EXACT 6 WEB PRODUCT DETAIL TABS (Description · Specs · Attributes · Tags · Reviews · Q&A) */}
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
                        <Text
                          key={i}
                          style={[styles.descText, { lineHeight: getLineHeight(locale, 14.5) }]}
                        >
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

              {activeTab === 'reviews' && (
                <View style={{ gap: 12 }}>
                  {reviewsList.length > 0 ? (
                    reviewsList.map((rv: any, i: number) => (
                      <View key={rv.id || i} style={styles.reviewCard}>
                        <View style={styles.metaTopRow}>
                          <Text style={styles.reviewAuthor}>{rv.user?.name || rv.authorName || 'Verified Customer'}</Text>
                          <View style={{ flexDirection: 'row', gap: 2 }}>
                            {Array.from({ length: Number(rv.rating || 5) }).map((_, s) => (
                              <Star key={s} size={12} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
                            ))}
                          </View>
                        </View>
                        {rv.title ? <Text style={styles.reviewTitle}>{rv.title}</Text> : null}
                        <Text style={styles.descText}>{rv.comment || rv.body}</Text>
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
                          <Text style={styles.emptyTab}>{isBn ? 'উত্তরের অপেক্ষায়…' : 'Awaiting Blooming Buy answer…'}</Text>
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
                      disabled={!qaQuestion.trim()}
                      onPress={() => qaMut.mutate()}
                    />
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* 9. Linked Blooming Blog Posts */}
          {blogPosts.length > 0 ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.sectionHeading}>
                {isBn ? 'সম্পর্কিত ব্লুমিং ব্লগ পোস্ট' : 'Featured in Blooming Blog'}
              </Text>
              {blogPosts.map((bp: any) => (
                <Pressable key={bp.id} onPress={() => router.push(`/blog/${bp.slug}`)} style={styles.blogRow}>
                  {bp.coverImageUrl ? (
                    <Image source={{ uri: optimizeCloudinaryUrl(bp.coverImageUrl, 240) }} style={styles.blogThumb} contentFit="cover" />
                  ) : (
                    <View style={[styles.blogThumb, { alignItems: 'center', justifyContent: 'center' }]}>
                      <BookOpen size={18} color={STOREFRONT_COLORS.plum} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.blogTitle} numberOfLines={2}>{bp.title || bp.titleEn}</Text>
                    <Text style={styles.blogLink}>{isBn ? 'পোস্ট পড়ুন →' : 'Read guide →'}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* 10. Related / You May Also Like Products */}
          {relatedProducts.length > 0 ? (
            <View style={{ gap: 10, marginTop: 6 }}>
              <Text style={styles.sectionHeading}>
                {isBn ? 'আপনার আরও পছন্দ হতে পারে' : 'You May Also Like'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {relatedProducts.map((rp) => (
                  <ProductCard key={rp.id} product={rp} compact />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky Add to Bag + Buy Now Bar */}
      <View style={styles.stickyBar}>
        <LuxuryButton
          label={isBn ? 'ব্যাগে যোগ করুন' : 'Add to Bag'}
          variant="outline"
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(false)}
          style={{ flex: 1 }}
        />
        <LuxuryButton
          label={isBn ? 'এখনই কিনুন' : 'Buy Now'}
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(true)}
          style={{ flex: 1 }}
        />
      </View>

      {/* Fullscreen Image Zoom Modal */}
      <Modal visible={Boolean(zoomImg)} transparent animationType="fade">
        <View style={styles.zoomOverlay}>
          <Pressable onPress={() => setZoomImg(null)} style={styles.zoomClose}>
            <X size={24} color="#FFFFFF" />
          </Pressable>
          {zoomImg ? (
            <Image source={{ uri: optimizeCloudinaryUrl(zoomImg, 1440) }} style={{ width: IMG_WIDTH, height: IMG_WIDTH * 1.15 }} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: STOREFRONT_COLORS.canvas },
  errTitle: { fontSize: 16, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  heroImg: { width: IMG_WIDTH, height: IMG_WIDTH * 0.92, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  floatingActions: { position: 'absolute', top: 14, right: 14, gap: 10 },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(250,248,244,0.94)',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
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
  discountText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  dots: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotActive: { width: 20, backgroundColor: STOREFRONT_COLORS.plum },
  thumbStrip: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  thumbItem: { borderRadius: 10, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  thumbItemActive: { borderColor: STOREFRONT_COLORS.plum },
  thumbImg: { width: 58, height: 58 },
  body: { padding: 16, gap: 12 },
  metaTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brand: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1, color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  title: { fontSize: 21, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  ratingText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  skuText: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  price: { fontSize: 26, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  compareAt: { fontSize: 16, color: STOREFRONT_COLORS.textMuted, textDecorationLine: 'line-through' },
  guaranteeRow: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.lg,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  guaranteeItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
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
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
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
  secLabel: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  variantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  variantChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  colorDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: '#FFFFFF' },
  variantText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tierRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  tierQty: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  stepBtn: { width: TOUCH_MIN, height: 40, alignItems: 'center', justifyContent: 'center' },
  qtyVal: { minWidth: 32, textAlign: 'center', fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  productBannerImg: { width: '100%', aspectRatio: 16 / 6, borderRadius: RADIUS.lg, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  tabsContainer: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  tabBar: { padding: 10, gap: 8, borderBottomWidth: 1, borderColor: STOREFRONT_COLORS.border },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  tabPillActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  tabPillText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tabContent: { padding: 14 },
  descText: { fontSize: 14, color: STOREFRONT_COLORS.textPrimary },
  inlineDescImg: { width: '100%', height: 220, borderRadius: RADIUS.md, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  emptyTab: { fontSize: 13, color: STOREFRONT_COLORS.textMuted, fontStyle: 'italic' },
  kvTable: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: STOREFRONT_COLORS.border, overflow: 'hidden' },
  kvRow: { flexDirection: 'row', padding: 10, backgroundColor: STOREFRONT_COLORS.canvas },
  kvBorder: { borderBottomWidth: 1, borderColor: STOREFRONT_COLORS.border },
  kvKey: { width: '42%', fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  kvVal: { flex: 1, fontSize: 12.5, color: STOREFRONT_COLORS.textPrimary },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  tagChipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  reviewCard: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    gap: 4,
  },
  reviewAuthor: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  reviewTitle: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  formBox: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderColor: STOREFRONT_COLORS.border },
  input: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: STOREFRONT_COLORS.plum,
  },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  blogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  blogThumb: { width: 64, height: 64, borderRadius: RADIUS.md, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  blogTitle: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  blogLink: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta, marginTop: 4 },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderTopWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10,4,14,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});
