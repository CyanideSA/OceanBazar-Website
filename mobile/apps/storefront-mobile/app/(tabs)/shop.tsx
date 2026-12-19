import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react-native';
import { RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import { WholesaleModeSwitcher } from '../../src/components/WholesaleModeSwitcher';
import { ProductCard } from '../../src/components/ProductCard';

export default function ShopScreen() {
  const params = useLocalSearchParams<{ q?: string; trustBadge?: string; category?: string }>();
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';

  const [search, setSearch] = useState(params.q || '');
  const [selectedCategory, setSelectedCategory] = useState(params.category || '');
  const [selectedTrustBadge, setSelectedTrustBadge] = useState(params.trustBadge || '');

  const categoriesQ = useQuery({
    queryKey: ['categories', locale],
    queryFn: () => storefrontApi.categories(locale),
  });

  const productsQ = useQuery({
    queryKey: ['catalog', locale, search, selectedCategory, selectedTrustBadge],
    queryFn: () =>
      storefrontApi.products({
        lang: locale,
        limit: 40,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(selectedCategory ? { category: selectedCategory } : {}),
        ...(selectedTrustBadge ? { trustBadge: selectedTrustBadge } : {}),
      }),
  });

  const categories: Array<{ id: string; nameEn: string; nameBn?: string }> = Array.isArray(categoriesQ.data?.categories)
    ? categoriesQ.data.categories
    : Array.isArray(categoriesQ.data)
    ? categoriesQ.data
    : [];
  const products = productsQ.data?.products || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <WholesaleModeSwitcher />

      <View style={styles.searchWrap}>
        <Search size={18} color={STOREFRONT_COLORS.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={isBn ? 'পণ্য, ট্যাগ বা ব্র্যান্ড খুঁজুন…' : 'Search products, tags, or brands…'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
          returnKeyType="search"
        />
        {search ? (
          <Pressable onPress={() => setSearch('')} style={styles.clearBtn} accessibilityLabel="Clear">
            <X size={16} color={STOREFRONT_COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Category Filter Strip */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catStrip}>
          <Pressable
            onPress={() => {
              setSelectedCategory('');
              setSelectedTrustBadge('');
            }}
            style={[styles.catChip, !selectedCategory && !selectedTrustBadge && styles.catChipActive]}
          >
            <Text style={[styles.catText, !selectedCategory && !selectedTrustBadge && styles.catTextActive]}>
              {isBn ? 'সব পণ্য' : 'All'}
            </Text>
          </Pressable>
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedCategory(active ? '' : cat.id)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>
                  {isBn ? cat.nameBn || cat.nameEn : cat.nameEn}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {productsQ.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
        </View>
      ) : (
        <FlatList
          data={products}
          numColumns={2}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.colWrap}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>
                {isBn ? 'কোনো পণ্য পাওয়া যায়নি।' : 'No matching products found.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => <ProductCard product={item} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  searchWrap: {
    marginHorizontal: 16,
    marginTop: 8,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  input: { flex: 1, fontSize: 14, color: STOREFRONT_COLORS.textPrimary, paddingVertical: 8 },
  clearBtn: { padding: 6 },
  catStrip: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  catChip: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  catChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  catText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  catTextActive: { color: '#FFFFFF' },
  grid: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  colWrap: { gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 14, color: STOREFRONT_COLORS.textMuted },
});
