import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { GitCompare, Star, Trash2, X } from 'lucide-react-native';
import { formatBdt, optimizeCloudinaryUrl } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

const COL_W = 164;

export default function CompareProductsScreen() {
  const { locale, compareIds, removeCompare, clearCompare, addToCart } = useStoreApp();
  const isBn = locale === 'bn';

  const settingsQ = useQuery({
    queryKey: ['settings'],
    queryFn: storefrontApi.settings,
    staleTime: 60_000,
  });
  const showProductReviews = Boolean(settingsQ.data?.showProductReviews);

  const compareQ = useQuery({
    queryKey: ['products-compare', compareIds.join(','), locale],
    queryFn: () => storefrontApi.compareProducts(compareIds, locale),
    enabled: compareIds.length >= 1,
  });

  const products: any[] = Array.isArray(compareQ.data?.products) ? compareQ.data.products : [];

  // Dynamically union all specification keys across compared products (exact Web /compare parity)
  const specKeys = Array.from(
    new Set(
      products.flatMap((p) => {
        const s = p?.specifications;
        if (!s || typeof s !== 'object') return [];
        return Object.keys(s).filter((k) => !k.startsWith('__ob_'));
      }),
    ),
  );

  if (compareIds.length === 0) {
    return (
      <SafeAreaView style={styles.center}>
        <GitCompare size={40} color={STOREFRONT_COLORS.plum} />
        <Text style={styles.emptyTitle}>
          {isBn ? 'তুলনার তালিকায় কোনো পণ্য নেই' : 'No Products to Compare'}
        </Text>
        <Text style={styles.emptySub}>
          {isBn
            ? 'যেকোনো পণ্যের পেজে গিয়ে "তুলনা করুন" বাটনে ট্যাপ করুন (সর্বোচ্চ ৪টি)।'
            : 'Tap "Compare" on up to 4 products to see price, rating, and specifications side-by-side.'}
        </Text>
        <LuxuryButton label={isBn ? 'পণ্য দেখুন' : 'Browse Products'} onPress={() => router.push('/(tabs)/shop')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>
          {isBn ? `পণ্য তুলনা (${products.length})` : `Compare Products (${products.length})`}
        </Text>
        <Pressable onPress={clearCompare} style={styles.clearAllBtn}>
          <Trash2 size={14} color={STOREFRONT_COLORS.danger} />
          <Text style={styles.clearAllText}>{isBn ? 'সব মুছুন' : 'Clear All'}</Text>
        </Pressable>
      </View>

      {compareQ.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 14 }}>
            <View>
              {/* Product Header Cards */}
              <View style={styles.row}>
                <View style={styles.labelCell}>
                  <Text style={styles.labelText}>{isBn ? 'পণ্য' : 'Product'}</Text>
                </View>
                {products.map((p) => {
                  const img = p.primaryImage || p.images?.[0]?.url || '';
                  return (
                    <View key={p.id} style={styles.valCard}>
                      <Pressable onPress={() => removeCompare(p.id)} style={styles.removeCircle}>
                        <X size={13} color={STOREFRONT_COLORS.plum} />
                      </Pressable>
                      <Pressable onPress={() => router.push(`/product/${p.id}`)} style={{ gap: 6 }}>
                        {img ? (
                          <Image source={{ uri: optimizeCloudinaryUrl(img, 360) }} style={styles.prodImg} contentFit="cover" />
                        ) : (
                          <View style={[styles.prodImg, { backgroundColor: STOREFRONT_COLORS.surfaceSubtle }]} />
                        )}
                        <Text numberOfLines={2} style={styles.prodTitle}>{p.title}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {/* Price Row */}
              <View style={styles.row}>
                <View style={styles.labelCell}>
                  <Text style={styles.labelText}>{isBn ? 'মূল্য' : 'Price'}</Text>
                </View>
                {products.map((p) => {
                  const price = Number(p.retailPrice ?? p.pricing?.retail?.price ?? 0);
                  const compareAt = Number(p.pricing?.retail?.compareAt ?? 0);
                  return (
                    <View key={p.id} style={styles.valCell}>
                      <Text style={styles.priceVal}>{formatBdt(price, locale)}</Text>
                      {compareAt > price ? (
                        <Text style={styles.strikeVal}>{formatBdt(compareAt, locale)}</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>

              {/* Brand Row */}
              <View style={styles.row}>
                <View style={styles.labelCell}>
                  <Text style={styles.labelText}>{isBn ? 'ব্র্যান্ড' : 'Brand'}</Text>
                </View>
                {products.map((p) => (
                  <View key={p.id} style={styles.valCell}>
                    <Text style={styles.valText}>
                      {p.brandDetail?.nameEn || p.brand || 'Blooming Buy'}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Rating Row (controlled by Admin CRM Settings -> Show Product Reviews) */}
              {showProductReviews ? (
                <View style={styles.row}>
                  <View style={styles.labelCell}>
                    <Text style={styles.labelText}>{isBn ? 'রেটিং' : 'Rating'}</Text>
                  </View>
                  {products.map((p) => (
                    <View key={p.id} style={styles.valCell}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Star size={14} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
                        <Text style={styles.valText}>
                          {Number(p.ratingAvg || 0).toFixed(1)} ({p.reviewCount || 0})
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Stock Row */}
              <View style={styles.row}>
                <View style={styles.labelCell}>
                  <Text style={styles.labelText}>{isBn ? 'স্টক' : 'Stock'}</Text>
                </View>
                {products.map((p) => (
                  <View key={p.id} style={styles.valCell}>
                    <BadgePill
                      label={Number(p.stock || 0) > 0 ? (isBn ? 'স্টকে আছে' : 'In Stock') : (isBn ? 'স্টক শেষ' : 'Out of Stock')}
                      tone={Number(p.stock || 0) > 0 ? 'success' : 'danger'}
                    />
                  </View>
                ))}
              </View>

              {/* Dynamic Specifications */}
              {specKeys.map((k) => (
                <View key={k} style={styles.row}>
                  <View style={styles.labelCell}>
                    <Text style={styles.labelText}>{k}</Text>
                  </View>
                  {products.map((p) => (
                    <View key={p.id} style={styles.valCell}>
                      <Text style={styles.valText}>{String(p.specifications?.[k] ?? '—')}</Text>
                    </View>
                  ))}
                </View>
              ))}

              {/* Action Buttons Row */}
              <View style={styles.row}>
                <View style={styles.labelCell}>
                  <Text style={styles.labelText}>{isBn ? 'অ্যাকশন' : 'Action'}</Text>
                </View>
                {products.map((p) => (
                  <View key={p.id} style={styles.valCell}>
                    <LuxuryButton
                      label={isBn ? 'কার্টে যোগ করুন' : 'Add to Cart'}
                      disabled={Number(p.stock || 0) <= 0}
                      onPress={() => {
                        addToCart(p, 1, null);
                        router.push('/(tabs)/cart');
                      }}
                      style={{ minHeight: 38, paddingHorizontal: 10 }}
                    />
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  emptySub: { fontSize: 13.5, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  topTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  clearAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  clearAllText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.danger },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: STOREFRONT_COLORS.border },
  labelCell: {
    width: 104,
    padding: 10,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: STOREFRONT_COLORS.border,
  },
  labelText: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  valCard: {
    width: COL_W,
    padding: 10,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: STOREFRONT_COLORS.border,
    position: 'relative',
  },
  removeCircle: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodImg: { width: '100%', height: 112, borderRadius: RADIUS.md },
  prodTitle: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  valCell: {
    width: COL_W,
    padding: 10,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: STOREFRONT_COLORS.border,
    justifyContent: 'center',
    gap: 3,
  },
  priceVal: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  strikeVal: { fontSize: 12, color: STOREFRONT_COLORS.textMuted, textDecorationLine: 'line-through' },
  valText: { fontSize: 12.5, color: STOREFRONT_COLORS.textPrimary, fontWeight: '600' },
});
