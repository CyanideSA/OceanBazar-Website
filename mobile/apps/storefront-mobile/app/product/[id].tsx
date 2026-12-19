import React, { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Minus, Plus, ShieldCheck } from 'lucide-react-native';
import {
  calculateProductPrice,
  formatBdt,
  optimizeCloudinaryUrl,
  parseTierBands,
} from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, LuxuryButton, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';

const IMG_WIDTH = Dimensions.get('window').width;

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale, shoppingMode, user, addToCart } = useStoreApp();
  const isBn = locale === 'bn';

  const productQ = useQuery({
    queryKey: ['product', id, locale],
    queryFn: () => storefrontApi.product(String(id), locale),
    enabled: Boolean(id),
  });

  const product = productQ.data?.product;
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  if (productQ.isLoading || !product) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
      </View>
    );
  }

  const activeVariant = (product.variants || []).find((v) => v.id === selectedVariantId) || null;
  const effectiveStock = activeVariant ? activeVariant.stock : product.stock;
  const isWholesaleMode = shoppingMode === 'wholesale' && user?.userType === 'wholesale';
  const calc = calculateProductPrice(
    isWholesaleMode ? 'wholesale' : 'retail',
    product.pricing,
    qty,
    product.moq || 1,
    activeVariant?.priceOverride ?? null
  );
  const wholesaleBands = parseTierBands(product.pricing?.wholesale);
  const images = (product.images || []).filter((img) => img.mediaType !== 'video');
  const gallery = images.length > 0 ? images : product.primaryImage ? [{ id: 'p', url: product.primaryImage }] : [];

  const handleAdd = (buyNow = false) => {
    if (effectiveStock <= 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCart(product, qty, selectedVariantId);
    if (buyNow) router.push('/checkout');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
        {/* Full-bleed Product Gallery */}
        <FlatList
          data={gallery}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item, i) => String(item.id || i)}
          renderItem={({ item }) => (
            <Image
              source={{ uri: optimizeCloudinaryUrl(item.url, 960) }}
              style={styles.heroImg}
              contentFit="cover"
            />
          )}
        />

        <View style={styles.body}>
          {product.brandDetail ? (
            <Text style={styles.brand}>
              {isBn ? product.brandDetail.nameBn || product.brandDetail.nameEn : product.brandDetail.nameEn}
            </Text>
          ) : null}

          <Text
            style={[
              styles.title,
              { fontFamily: getFontFamily(locale, 'heading'), lineHeight: getLineHeight(locale, 22) },
            ]}
          >
            {product.title}
          </Text>

          {/* Price & Mode Display */}
          <View style={styles.priceBox}>
            <Text style={styles.price}>{formatBdt(calc.unitPrice || product.retailPrice, locale)}</Text>
            {isWholesaleMode ? (
              <BadgePill label={`Wholesale · MOQ ${product.moq || 1}`} tone="magenta" />
            ) : product.wholesalePrice != null ? (
              <BadgePill
                label={isBn ? 'হোলসেল রেট উপলব্ধ' : 'Wholesale pricing available'}
                tone="gold"
              />
            ) : null}
          </View>

          {/* Product-Linked Trust Badges */}
          {product.trustBadges && product.trustBadges.length > 0 ? (
            <View style={styles.trustWrap}>
              {product.trustBadges.map((tb) => (
                <View key={tb.id} style={styles.trustPill}>
                  <ShieldCheck size={15} color={STOREFRONT_COLORS.success} />
                  <Text style={styles.trustText}>{isBn ? tb.nameBn || tb.nameEn : tb.nameEn}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Variants */}
          {product.variants && product.variants.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>{isBn ? 'ভ্যারিয়েন্ট বাছুন' : 'Select Variant'}</Text>
              <View style={styles.variantRow}>
                {product.variants.map((v) => {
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

          {/* Wholesale Tier Table (shown prominently in Wholesale mode) */}
          {isWholesaleMode && wholesaleBands.length > 0 ? (
            <View style={styles.tierCard}>
              <Text style={styles.blockTitle}>
                {isBn ? 'হোলসেল টিয়ার প্রাইস (১-ট্যাপে সিলেক্ট করুন)' : 'Wholesale Tier Pricing (Tap to select)'}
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

          {/* Specifications */}
          {product.specifications && Object.keys(product.specifications).length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>{isBn ? 'স্পেসিফিকেশন' : 'Specifications'}</Text>
              {Object.entries(product.specifications).map(([k, v]) => (
                <View key={k} style={styles.specRow}>
                  <Text style={styles.specKey}>{k}</Text>
                  <Text style={styles.specVal}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Bidirectional Blooming Blog Section */}
          {product.blogPosts && product.blogPosts.length > 0 ? (
            <View style={styles.blogBlock}>
              <View style={styles.blogHeader}>
                <BookOpen size={18} color={STOREFRONT_COLORS.cta} />
                <Text style={styles.blockTitle}>
                  {isBn ? 'ব্লুমিং ব্লগে এই পণ্য' : 'Featured in Blooming Blog'}
                </Text>
              </View>
              {product.blogPosts.map((bp) => (
                <Pressable key={bp.id} onPress={() => router.push(`/blog/${bp.slug}`)} style={styles.blogCard}>
                  <Text style={styles.blogTitle} numberOfLines={2}>{bp.title}</Text>
                  <Text style={styles.blogLink}>{isBn ? 'পোস্ট ও ভিডিও দেখুন →' : 'Read Story & Watch →'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky Thumb-Zone CTA Bar */}
      <View style={styles.stickyBar}>
        <View style={styles.qtyBox}>
          <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}>
            <Minus size={16} color={STOREFRONT_COLORS.plum} />
          </Pressable>
          <Text style={styles.qtyNum}>{qty}</Text>
          <Pressable onPress={() => setQty((q) => Math.min(Math.max(1, effectiveStock), q + 1))} style={styles.qtyBtn}>
            <Plus size={16} color={STOREFRONT_COLORS.plum} />
          </Pressable>
        </View>

        <LuxuryButton
          label={isBn ? 'কার্টে যোগ' : 'Add to Cart'}
          variant="outline"
          disabled={effectiveStock <= 0}
          onPress={() => handleAdd(false)}
          locale={locale}
          style={{ flex: 1 }}
        />
        <LuxuryButton
          label={effectiveStock <= 0 ? (isBn ? 'স্টক শেষ' : 'Out of Stock') : isBn ? 'এখনই কিনুন' : 'Buy Now'}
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.canvas },
  heroImg: { width: IMG_WIDTH, aspectRatio: 1, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  body: { padding: 16, gap: 14 },
  brand: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase', color: STOREFRONT_COLORS.goldInk },
  title: { fontSize: 22, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  priceBox: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  price: { fontSize: 26, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  trustWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: STOREFRONT_COLORS.successBg,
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
  blockTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  variantChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  variantText: { fontSize: 13, fontWeight: '600', color: STOREFRONT_COLORS.plum },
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
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tierQty: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tierDisc: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  specKey: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  specVal: { fontSize: 12, fontWeight: '600', color: STOREFRONT_COLORS.plum },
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
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 12,
    gap: 4,
  },
  blogTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  blogLink: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderTopWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    height: TOUCH_MIN,
    paddingHorizontal: 4,
  },
  qtyBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  qtyNum: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum, minWidth: 22, textAlign: 'center' },
});
