import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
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
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  Heart,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react-native';
import {
  calculateProductPrice,
  formatBdt,
  optimizeCloudinaryUrl,
  parseTierBands,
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

const IMG_WIDTH = Dimensions.get('window').width;

/** Cleanly converts HTML product descriptions into readable multi-paragraph plain text (preserving Bangla UTF-8 & emojis). */
function formatDescription(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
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

  const product = productQ.data?.product ?? (productQ.data as any)?.id ? (productQ.data as any) : null;
  const resolvedProduct = productQ.data?.product || product;

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [wished, setWished] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const reviewMut = useMutation({
    mutationFn: () =>
      storefrontApi.submitReview({
        productId: String(resolvedProduct?.id),
        rating: reviewRating,
        comment: reviewComment.trim(),
      }),
    onSuccess: () => {
      setReviewComment('');
      Alert.alert(isBn ? 'ধন্যবাদ!' : 'Thank You!', isBn ? 'আপনার রিভিউ জমা হয়েছে।' : 'Your review has been submitted.');
      void qc.invalidateQueries({ queryKey: ['product', id, locale] });
    },
    onError: (err: any) => Alert.alert('Review Error', err?.response?.data?.error || 'Could not submit review.'),
  });

  const wishMut = useMutation({
    mutationFn: () => storefrontApi.toggleWishlist(String(resolvedProduct?.id)),
    onSuccess: () => setWished((w) => !w),
    onError: () => {
      if (!user) router.push('/auth');
    },
  });

  const cleanDesc = useMemo(() => formatDescription(resolvedProduct?.description), [resolvedProduct?.description]);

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

  const activeVariant = (resolvedProduct.variants || []).find((v: any) => v.id === selectedVariantId) || null;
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
  const compareAt = Number(resolvedProduct.pricing?.retail?.compareAt || 0);
  const discountPct = compareAt > displayPrice && displayPrice > 0
    ? Math.round(((compareAt - displayPrice) / compareAt) * 100)
    : 0;

  const wholesaleBands = parseTierBands(resolvedProduct.pricing?.wholesale);
  const images = (resolvedProduct.images || []).filter((img: any) => img.mediaType !== 'video');
  const gallery =
    images.length > 0
      ? images
      : resolvedProduct.primaryImage
      ? [{ id: 'p', url: resolvedProduct.primaryImage }]
      : [];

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

  const reviewsList: any[] = Array.isArray(resolvedProduct.reviews) ? resolvedProduct.reviews : [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 118 }}>
        {/* Full-bleed Product Gallery with Floating Wishlist & Share */}
        <View style={{ position: 'relative' }}>
          <FlatList
            data={gallery}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item: any, i) => String(item.id || i)}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / IMG_WIDTH);
              setActiveSlide(idx);
            }}
            renderItem={({ item }: any) => (
              <Image
                source={{ uri: optimizeCloudinaryUrl(item.url, 960) }}
                style={styles.heroImg}
                contentFit="cover"
              />
            )}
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
              {gallery.map((_: any, idx: number) => (
                <View key={idx} style={[styles.dot, idx === activeSlide && styles.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          {/* Brand & Stock Header */}
          <View style={styles.metaTopRow}>
            {resolvedProduct.brandDetail ? (
              <Text style={styles.brand}>
                {isBn
                  ? resolvedProduct.brandDetail.nameBn || resolvedProduct.brandDetail.nameEn
                  : resolvedProduct.brandDetail.nameEn}
              </Text>
            ) : (
              <Text style={styles.brand}>BLOOMING BUY</Text>
            )}
            <BadgePill
              label={
                effectiveStock > 0
                  ? isBn ? `স্টকে আছে (${effectiveStock})` : `In Stock (${effectiveStock})`
                  : isBn ? 'স্টক শেষ' : 'Out of Stock'
              }
              tone={effectiveStock > 0 ? 'success' : 'gold'}
            />
          </View>

          <Text
            style={[
              styles.title,
              { fontFamily: getFontFamily(locale, 'heading'), lineHeight: getLineHeight(locale, 22) },
            ]}
          >
            {resolvedProduct.title}
          </Text>

          {/* Rating & SKU */}
          <View style={styles.ratingRow}>
            <Star size={14} color="#D97706" fill="#D97706" />
            <Text style={styles.ratingText}>
              {resolvedProduct.ratingAvg ? Number(resolvedProduct.ratingAvg).toFixed(1) : '5.0'} (
              {resolvedProduct.reviewCount || reviewsList.length || 0} {isBn ? 'রিভিউ' : 'reviews'})
            </Text>
            {resolvedProduct.sku ? <Text style={styles.skuText}>· SKU: {resolvedProduct.sku}</Text> : null}
          </View>

          {/* Price & Wholesale Mode */}
          <View style={styles.priceBox}>
            <Text style={styles.price}>{formatBdt(displayPrice, locale)}</Text>
            {compareAt > displayPrice ? (
              <Text style={styles.compareAt}>{formatBdt(compareAt, locale)}</Text>
            ) : null}
            {isWholesaleMode ? (
              <BadgePill label={`Wholesale · MOQ ${resolvedProduct.moq || 1}`} tone="magenta" />
            ) : resolvedProduct.wholesalePrice != null ? (
              <BadgePill label={isBn ? 'হোলসেল রেট উপলব্ধ' : 'Wholesale available'} tone="gold" />
            ) : null}
          </View>

          {/* Delivery & Authenticity Promise Bar */}
          <View style={styles.promiseBox}>
            <View style={styles.promiseItem}>
              <Truck size={16} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.promiseText}>
                {isBn
                  ? 'ক্যাশ অন ডেলিভারি · চেকআউটে লাইভ কুরিয়ার চার্জ'
                  : 'Cash on Delivery · Live Courier Fee at Checkout'}
              </Text>
            </View>
            <View style={styles.promiseItem}>
              <CheckCircle2 size={16} color={STOREFRONT_COLORS.success} />
              <Text style={styles.promiseText}>
                {isBn ? '১০০% অরিজিনাল পণ্য ও সহজ রিটার্ন গ্যারান্টি' : '100% Authentic Guaranteed · Easy Returns'}
              </Text>
            </View>
          </View>

          {/* Product-Linked Trust Badges */}
          {resolvedProduct.trustBadges && resolvedProduct.trustBadges.length > 0 ? (
            <View style={styles.trustWrap}>
              {resolvedProduct.trustBadges.map((tb: any) => (
                <View key={tb.id} style={styles.trustPill}>
                  <ShieldCheck size={15} color={STOREFRONT_COLORS.success} />
                  <Text style={styles.trustText}>{isBn ? tb.nameBn || tb.nameEn : tb.nameEn}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Variants */}
          {resolvedProduct.variants && resolvedProduct.variants.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>{isBn ? 'ভ্যারিয়েন্ট বাছুন' : 'Select Variant'}</Text>
              <View style={styles.variantRow}>
                {resolvedProduct.variants.map((v: any) => {
                  const active = selectedVariantId === v.id;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => setSelectedVariantId(v.id)}
                      style={[styles.variantChip, active && styles.variantChipActive]}
                    >
                      <Text style={[styles.variantText, active && styles.variantTextActive]}>{v.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Wholesale Tier Table */}
          {isWholesaleMode && wholesaleBands.length > 0 ? (
            <View style={styles.tierCard}>
              <Text style={styles.blockTitle}>
                {isBn ? 'হোলসেল টিয়ার প্রাইস (১-ট্যাপে সিলেক্ট)' : 'Wholesale Tier Pricing (Tap to select)'}
              </Text>
              <View style={styles.tierGrid}>
                {wholesaleBands.map((b, i) => (
                  <Pressable key={i} onPress={() => setQty(b.minQty)} style={styles.tierPill}>
                    <Text style={styles.tierQty}>
                      {b.minQty}
                      {b.maxQty ? `–${b.maxQty}` : '+'} pcs
                    </Text>
                    <Text style={styles.tierDisc}>
                      {b.price ? formatBdt(b.price, locale) : `-${b.discountPct}%`}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Full Formatted Description (Preserving Bangla & Emojis) */}
          {cleanDesc ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>{isBn ? 'পণ্যের বিবরণ' : 'Product Description'}</Text>
              <Text style={[styles.descText, { lineHeight: getLineHeight(locale, 14) }]}>{cleanDesc}</Text>
            </View>
          ) : null}

          {/* Specifications & Attributes */}
          {resolvedProduct.specifications && Object.keys(resolvedProduct.specifications).length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>{isBn ? 'স্পেসিফিকেশন' : 'Specifications'}</Text>
              {Object.entries(resolvedProduct.specifications).map(([k, v]) => (
                <View key={k} style={styles.specRow}>
                  <Text style={styles.specKey}>{k}</Text>
                  <Text style={styles.specVal}>{String(v)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Tags (clickable to Shop search!) */}
          {Array.isArray(resolvedProduct.tags) && resolvedProduct.tags.length > 0 ? (
            <View style={styles.tagsWrap}>
              {resolvedProduct.tags.slice(0, 8).map((tag: string) => (
                <Pressable
                  key={tag}
                  onPress={() => router.push({ pathname: '/(tabs)/shop', params: { q: tag } })}
                  style={styles.tagChip}
                >
                  <Text style={styles.tagText}>#{tag}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Bidirectional Blooming Blog Section */}
          {resolvedProduct.blogPosts && resolvedProduct.blogPosts.length > 0 ? (
            <View style={styles.blogBlock}>
              <View style={styles.blogHeader}>
                <BookOpen size={18} color={STOREFRONT_COLORS.cta} />
                <Text style={styles.blockTitle}>
                  {isBn ? 'ব্লুমিং ব্লগে এই পণ্য' : 'Featured in Blooming Blog'}
                </Text>
              </View>
              {resolvedProduct.blogPosts.map((bp: any) => (
                <Pressable key={bp.id} onPress={() => router.push(`/blog/${bp.slug}`)} style={styles.blogCard}>
                  <Text style={styles.blogTitle} numberOfLines={2}>
                    {isBn ? bp.titleBn || bp.title : bp.titleEn || bp.title}
                  </Text>
                  <Text style={styles.blogLink}>{isBn ? 'পোস্ট ও ভিডিও দেখুন →' : 'Read Story & Watch →'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Customer Reviews & Write Review */}
          <View style={styles.block}>
            <Text style={styles.blockTitle}>
              {isBn ? `কাস্টমার রিভিউ (${reviewsList.length})` : `Customer Reviews (${reviewsList.length})`}
            </Text>
            {reviewsList.length === 0 ? (
              <Text style={styles.muted}>
                {isBn ? 'এখনও কোনো রিভিউ নেই — প্রথম রিভিউ দিন!' : 'No reviews yet — be the first to review!'}
              </Text>
            ) : (
              reviewsList.slice(0, 5).map((r: any, idx: number) => (
                <View key={r.id || idx} style={styles.reviewItem}>
                  <View style={styles.metaTopRow}>
                    <Text style={styles.reviewAuthor}>{r.user?.name || r.authorName || 'Customer'}</Text>
                    <Text style={styles.reviewStars}>{'★'.repeat(Math.max(1, Math.min(5, Number(r.rating || 5))))}</Text>
                  </View>
                  <Text style={styles.reviewBody}>{r.comment || r.body}</Text>
                </View>
              ))
            )}

            {user ? (
              <View style={styles.writeReview}>
                <View style={styles.starsPicker}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Pressable key={s} onPress={() => setReviewRating(s)}>
                      <Star
                        size={22}
                        color="#D97706"
                        fill={s <= reviewRating ? '#D97706' : 'none'}
                      />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  placeholder={isBn ? 'আপনার অভিজ্ঞতা লিখুন…' : 'Write your review…'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  multiline
                  style={styles.reviewInput}
                />
                <LuxuryButton
                  label={isBn ? 'রিভিউ জমা দিন' : 'Submit Review'}
                  variant="outline"
                  loading={reviewMut.isPending}
                  disabled={!reviewComment.trim()}
                  onPress={() => reviewMut.mutate()}
                  locale={locale}
                />
              </View>
            ) : (
              <Pressable onPress={() => router.push('/auth')} style={styles.signInReviewBtn}>
                <Text style={styles.signInReviewText}>
                  {isBn ? 'রিভিউ দিতে সাইন ইন করুন →' : 'Sign in to write a review →'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Thumb-Zone CTA Bar */}
      <View style={styles.stickyBar}>
        <View style={styles.qtyBox}>
          <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}>
            <Minus size={16} color={STOREFRONT_COLORS.plum} />
          </Pressable>
          <Text style={styles.qtyNum}>{qty}</Text>
          <Pressable
            onPress={() => setQty((q) => Math.min(Math.max(1, effectiveStock), q + 1))}
            style={styles.qtyBtn}
          >
            <Plus size={16} color={STOREFRONT_COLORS.plum} />
          </Pressable>
        </View>

        <LuxuryButton
          label={isBn ? 'কার্টে যোগ' : 'Add to Bag'}
          variant="outline"
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(false)}
          locale={locale}
          style={{ flex: 1 }}
        />
        <LuxuryButton
          label={
            effectiveStock <= 0
              ? isBn ? 'স্টক শেষ' : 'Out of Stock'
              : isBn ? 'এখনই কিনুন' : 'Buy Now'
          }
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(true)}
          locale={locale}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.canvas, padding: 24, gap: 14 },
  errTitle: { fontSize: 16, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  heroImg: { width: IMG_WIDTH, aspectRatio: 1, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  floatingActions: { position: 'absolute', top: 14, right: 14, gap: 10 },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  discountRibbon: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: STOREFRONT_COLORS.plum,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  discountText: { color: '#F2E4C6', fontSize: 12, fontWeight: '800' },
  dots: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotActive: { width: 20, backgroundColor: STOREFRONT_COLORS.plum },
  body: { padding: 16, gap: 14 },
  metaTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brand: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase', color: STOREFRONT_COLORS.goldInk },
  title: { fontSize: 22, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  ratingText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.textSecondary },
  skuText: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  priceBox: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  price: { fontSize: 28, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  compareAt: { fontSize: 16, color: STOREFRONT_COLORS.textMuted, textDecorationLine: 'line-through', fontWeight: '600' },
  promiseBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 12,
    gap: 8,
  },
  promiseItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  promiseText: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary, fontWeight: '600', flex: 1 },
  trustWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: STOREFRONT_COLORS.successBg,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  trustText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.success },
  block: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 10,
  },
  blockTitle: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  descText: { fontSize: 14, color: STOREFRONT_COLORS.textPrimary },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  variantChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  variantText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  variantTextActive: { color: '#FFFFFF' },
  tierCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    padding: 14,
    gap: 10,
  },
  tierGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tierPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  tierQty: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tierDisc: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  specKey: { fontSize: 13, color: STOREFRONT_COLORS.textMuted, fontWeight: '600' },
  specVal: { fontSize: 13, color: STOREFRONT_COLORS.textPrimary, fontWeight: '700' },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: {
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagText: { fontSize: 12, color: STOREFRONT_COLORS.plum, fontWeight: '600' },
  blogBlock: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 10,
  },
  blogHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blogCard: {
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 12,
    gap: 4,
  },
  blogTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  blogLink: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  muted: { fontSize: 13, color: STOREFRONT_COLORS.textMuted },
  reviewItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
    gap: 4,
  },
  reviewAuthor: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  reviewStars: { fontSize: 13, color: '#D97706' },
  reviewBody: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
  writeReview: { gap: 10, marginTop: 4 },
  starsPicker: { flexDirection: 'row', gap: 8 },
  reviewInput: {
    minHeight: 72,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 12,
    fontSize: 13.5,
    color: STOREFRONT_COLORS.textPrimary,
    textAlignVertical: 'top',
  },
  signInReviewBtn: { paddingVertical: 6 },
  signInReviewText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: STOREFRONT_COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    height: TOUCH_MIN,
    paddingHorizontal: 4,
  },
  qtyBtn: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  qtyNum: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum, minWidth: 22, textAlign: 'center' },
});
