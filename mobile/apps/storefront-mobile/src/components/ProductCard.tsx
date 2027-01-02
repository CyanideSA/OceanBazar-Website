import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ShieldCheck, Plus } from 'lucide-react-native';
import {
  formatBdt,
  optimizeCloudinaryUrl,
  type ProductItem,
} from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { useStoreApp } from '../stores/useStoreApp';

interface ProductCardProps {
  product: ProductItem;
  compact?: boolean;
}

export function ProductCard({ product, compact = false }: ProductCardProps) {
  const { locale, shoppingMode, addToCart } = useStoreApp();
  const isBn = locale === 'bn';
  const showWholesale = shoppingMode === 'wholesale' && product.wholesalePrice != null;
  const displayPrice = showWholesale ? product.wholesalePrice : product.retailPrice;
  const compareAt = product.pricing?.retail?.compareAt;
  const imageUri = optimizeCloudinaryUrl(product.primaryImage, 500);
  const outOfStock = (product.stock ?? 0) <= 0;

  const handleQuickAdd = () => {
    if (outOfStock) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCart(product, showWholesale ? Math.max(1, product.moq || 1) : 1);
  };

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={[styles.card, compact && styles.cardCompact]}
    >
      <View style={styles.imageBox}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.img} contentFit="cover" transition={200} />
        ) : (
          <View style={styles.imgFallback}>
            <Text style={styles.fallbackText}>Blooming Buy</Text>
          </View>
        )}

        <View style={styles.topBadges}>
          {showWholesale ? (
            <BadgePill label={`MOQ ${product.moq || 1}`} tone="magenta" />
          ) : product.wholesalePrice != null ? (
            <BadgePill label={isBn ? 'হোলসেল আছে' : 'Wholesale'} tone="gold" />
          ) : null}
          {outOfStock ? <BadgePill label={isBn ? 'স্টক শেষ' : 'Out of Stock'} tone="danger" /> : null}
        </View>
      </View>

      <View style={styles.body}>
        {product.trustBadges && product.trustBadges.length > 0 ? (
          <View style={styles.trustRow}>
            <ShieldCheck size={12} color={STOREFRONT_COLORS.success} />
            <Text style={styles.trustText} numberOfLines={1}>
              {isBn
                ? product.trustBadges[0].nameBn || product.trustBadges[0].nameEn
                : product.trustBadges[0].nameEn}
            </Text>
          </View>
        ) : null}

        <Text
          numberOfLines={2}
          style={[
            styles.title,
            {
              fontFamily: getFontFamily(locale, 'bold'),
              lineHeight: getLineHeight(locale, 13),
            },
          ]}
        >
          {product.title}
        </Text>

        <View style={styles.priceRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.price}>{formatBdt(displayPrice, locale)}</Text>
            {!showWholesale && compareAt && displayPrice && compareAt > displayPrice ? (
              <Text style={styles.compareAt}>{formatBdt(compareAt, locale)}</Text>
            ) : null}
          </View>

          <Pressable
            onPress={handleQuickAdd}
            disabled={outOfStock}
            accessibilityLabel={isBn ? 'কার্টে যোগ করুন' : 'Add to cart'}
            style={({ pressed }) => [
              styles.addBtn,
              outOfStock && { opacity: 0.35 },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <Plus size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  cardCompact: {
    width: 172,
    flex: 0,
  },
  imageBox: {
    aspectRatio: 1,
    width: '100%',
    backgroundColor: STOREFRONT_COLORS.canvas,
    position: 'relative',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  imgFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    fontSize: 11,
    fontWeight: '700',
    color: STOREFRONT_COLORS.goldInk,
  },
  topBadges: {
    position: 'absolute',
    top: 8,
    left: 8,
    gap: 4,
  },
  body: {
    padding: 10,
    gap: 6,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustText: {
    fontSize: 10,
    fontWeight: '600',
    color: STOREFRONT_COLORS.success,
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: STOREFRONT_COLORS.plum,
    minHeight: 34,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  price: {
    fontSize: 15,
    fontWeight: '800',
    color: STOREFRONT_COLORS.cta,
  },
  compareAt: {
    fontSize: 11,
    color: STOREFRONT_COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  addBtn: {
    height: TOUCH_MIN - 10,
    width: TOUCH_MIN - 10,
    borderRadius: 19,
    backgroundColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
