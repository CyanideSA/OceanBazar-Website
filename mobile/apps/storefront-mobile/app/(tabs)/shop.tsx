import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronRight,
  Clock,
  Flame,
  LayoutGrid,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react-native';
import { formatBdt, optimizeCloudinaryUrl } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import { WholesaleModeSwitcher } from '../../src/components/WholesaleModeSwitcher';
import { ProductCard } from '../../src/components/ProductCard';
import { CompareDock } from '../../src/components/CompareDock';

const SORT_OPTIONS = [
  { key: 'createdAt_desc', labelEn: 'Newest', labelBn: 'নতুন আগে' },
  { key: 'price_asc', labelEn: 'Price: Low to High', labelBn: 'দাম: কম থেকে বেশি' },
  { key: 'price_desc', labelEn: 'Price: High to Low', labelBn: 'দাম: বেশি থেকে কম' },
  { key: 'rating_desc', labelEn: 'Top Rated', labelBn: 'সর্বোচ্চ রেটিং' },
  { key: 'popular', labelEn: 'Most Popular', labelBn: 'সবচেয়ে জনপ্রিয়' },
] as const;

const PRICE_PRESETS = [
  { labelEn: 'Under ৳1,000', labelBn: '৳১,০০০ এর নিচে', min: '', max: '1000' },
  { labelEn: '৳1,000 – ৳3,000', labelBn: '৳১,০০০ – ৳৩,০০০', min: '1000', max: '3000' },
  { labelEn: '৳3,000 – ৳5,000', labelBn: '৳৩,০০০ – ৳৫,০০০', min: '3000', max: '5000' },
  { labelEn: '৳5,000 – ৳8,000', labelBn: '৳৫,০০০ – ৳৮,০০০', min: '5000', max: '8000' },
  { labelEn: '৳8,000 & above', labelBn: '৳৮,০০০ এর উপরে', min: '8000', max: '' },
];

const COLLECTIONS = [
  { key: 'featured', labelEn: 'Featured Picks', labelBn: 'ফিচার্ড পণ্য' },
  { key: 'best-rated', labelEn: 'Best Rated', labelBn: 'বেস্ট রেটেড' },
  { key: 'most-sold', labelEn: 'Most Sold', labelBn: 'সর্বাধিক বিক্রিত' },
  { key: 'top-trending', labelEn: 'Top Trending', labelBn: 'টপ ট্রেন্ডিং' },
];

export default function ShopScreen() {
  const params = useLocalSearchParams<{
    q?: string;
    trustBadge?: string;
    category?: string;
    brand?: string;
    collection?: string;
  }>();
  const { locale, recentSearches, addRecentSearch, clearRecentSearches } = useStoreApp();
  const isBn = locale === 'bn';

  const [search, setSearch] = useState(params.q || '');
  const [debouncedSearch, setDebouncedSearch] = useState(params.q || '');
  const [searchFocused, setSearchFocused] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState(params.category || '');
  const [selectedBrands, setSelectedBrands] = useState<string[]>(params.brand ? [params.brand] : []);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [collection, setCollection] = useState(params.collection || '');
  const [selectedTrustBadge, setSelectedTrustBadge] = useState(params.trustBadge || '');
  const [sort, setSort] = useState<string>('createdAt_desc');

  // Modals: Web-Parity Multi-Level Categories Wizard + Customized Filter Drawer + Sort Picker
  const [catWizardOpen, setCatWizardOpen] = useState(false);
  const [activeParentCatId, setActiveParentCatId] = useState<string>('');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [showAllBrands, setShowAllBrands] = useState(false);

  // Sync incoming navigation params cleanly
  useEffect(() => {
    if (params.q !== undefined) {
      setSearch(params.q);
      setDebouncedSearch(params.q);
    }
    if (params.category !== undefined) setSelectedCategory(params.category);
    if (params.trustBadge !== undefined) setSelectedTrustBadge(params.trustBadge);
    if (params.collection !== undefined) setCollection(params.collection);
    if (params.brand !== undefined) setSelectedBrands(params.brand ? [params.brand] : []);
  }, [params.q, params.category, params.trustBadge, params.collection, params.brand]);

  // Debounce search query (250ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const filtersQ = useQuery({
    queryKey: ['product-filters', locale],
    queryFn: () => storefrontApi.productFilters(locale).catch(() => null),
  });

  const categoriesQ = useQuery({
    queryKey: ['categories-tree', locale],
    queryFn: () => storefrontApi.categories(locale),
  });

  const trustBadgesQ = useQuery({
    queryKey: ['trust-badges'],
    queryFn: storefrontApi.trustBadges,
  });

  const trendingQ = useQuery({
    queryKey: ['search-trending', locale],
    queryFn: () => storefrontApi.searchTrending(locale, 8).catch(() => ({ trending: [] })),
    enabled: searchFocused,
  });

  const suggestQ = useQuery({
    queryKey: ['search-suggest', debouncedSearch, locale],
    queryFn: () => storefrontApi.searchSuggest(debouncedSearch, locale, 8).catch(() => ({ suggestions: [] })),
    enabled: searchFocused && debouncedSearch.length >= 2,
  });

  const productsQ = useQuery({
    queryKey: [
      'catalog',
      locale,
      debouncedSearch,
      selectedCategory,
      selectedBrands.join(','),
      minPrice,
      maxPrice,
      minRating,
      collection,
      selectedTrustBadge,
      sort,
    ],
    queryFn: () =>
      storefrontApi.products({
        lang: locale,
        limit: 40,
        sort,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(selectedCategory ? { category: selectedCategory } : {}),
        ...(selectedBrands.length > 0 ? { brands: selectedBrands.join(',') } : {}),
        ...(minPrice ? { minPrice } : {}),
        ...(maxPrice ? { maxPrice } : {}),
        ...(minRating ? { rating: minRating } : {}),
        ...(collection ? { collection } : {}),
        ...(selectedTrustBadge ? { trustBadge: selectedTrustBadge } : {}),
      }),
  });

  // Full 3-level categories tree from /api/categories (or fallback from /products/filters)
  const categoryTree: Array<any> = useMemo(() => {
    const raw = Array.isArray(categoriesQ.data?.categories)
      ? categoriesQ.data.categories
      : Array.isArray(categoriesQ.data)
        ? categoriesQ.data
        : Array.isArray(filtersQ.data?.categories)
          ? filtersQ.data.categories
          : [];
    return raw;
  }, [categoriesQ.data, filtersQ.data]);

  const brandsList: Array<any> = useMemo(() => {
    return Array.isArray(filtersQ.data?.brands) ? filtersQ.data.brands : [];
  }, [filtersQ.data]);

  const trustBadges = trustBadgesQ.data?.badges || [];
  const products = productsQ.data?.products || [];
  const totalCount = productsQ.data?.pagination?.total ?? productsQ.data?.total ?? products.length;

  // Flatten lookup map for category names
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, { name: string; parentId?: string | null; node: any }>();
    const walk = (nodes: any[], parentId: string | null = null) => {
      for (const n of nodes) {
        const label = isBn ? n.nameBn || n.nameEn || n.name : n.nameEn || n.name || n.nameBn;
        map.set(String(n.id), { name: label, parentId, node: n });
        if (n.slug) map.set(String(n.slug), { name: label, parentId, node: n });
        if (Array.isArray(n.children)) walk(n.children, String(n.id));
      }
    };
    walk(categoryTree);
    return map;
  }, [categoryTree, isBn]);

  const activeParentNode = useMemo(() => {
    if (!activeParentCatId && categoryTree.length > 0) return categoryTree[0];
    return categoryTree.find((c) => String(c.id) === String(activeParentCatId)) || categoryTree[0] || null;
  }, [activeParentCatId, categoryTree]);

  const activeFilterCount =
    (selectedCategory ? 1 : 0) +
    selectedBrands.length +
    (minPrice || maxPrice ? 1 : 0) +
    (minRating ? 1 : 0) +
    (collection ? 1 : 0) +
    (selectedTrustBadge ? 1 : 0);

  const clearAllFilters = () => {
    setSelectedCategory('');
    setSelectedBrands([]);
    setMinPrice('');
    setMaxPrice('');
    setMinRating(null);
    setCollection('');
    setSelectedTrustBadge('');
    setSort('createdAt_desc');
  };

  const toggleBrand = (id: string) => {
    setSelectedBrands((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSearchSubmit = (qText?: string) => {
    const q = (qText ?? search).trim();
    setSearch(q);
    setDebouncedSearch(q);
    setSearchFocused(false);
    if (q.length >= 2) {
      addRecentSearch(q);
      void storefrontApi.searchLog(q);
    }
  };

  const activeCategoryLabel = selectedCategory ? categoryNameMap.get(selectedCategory)?.name || selectedCategory : '';
  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.key === sort)?.[isBn ? 'labelBn' : 'labelEn'] || (isBn ? 'নতুন আগে' : 'Newest');

  // Filter sidebar drill-down category parent resolution
  const selectedCatEntry = selectedCategory ? categoryNameMap.get(selectedCategory) : null;
  const drillParentNode = selectedCatEntry
    ? selectedCatEntry.parentId
      ? categoryTree.find((c) => String(c.id) === String(selectedCatEntry.parentId)) || selectedCatEntry.node
      : selectedCatEntry.node
    : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <WholesaleModeSwitcher />

      {/* 1. LIVE SEARCH BAR WITH AUTOCOMPLETE */}
      <View style={styles.searchWrap}>
        <Search size={18} color={STOREFRONT_COLORS.plum} />
        <TextInput
          value={search}
          onFocus={() => setSearchFocused(true)}
          onChangeText={setSearch}
          onSubmitEditing={() => handleSearchSubmit()}
          placeholder={isBn ? 'পণ্য, ট্যাগ বা ব্র্যান্ড খুঁজুন…' : 'Search products, tags, or brands…'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
          returnKeyType="search"
        />
        {search ? (
          <Pressable
            onPress={() => {
              setSearch('');
              setDebouncedSearch('');
            }}
            style={styles.clearBtn}
            accessibilityLabel="Clear search"
          >
            <X size={16} color={STOREFRONT_COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Autocomplete / Recent / Trending Dropdown Panel */}
      {searchFocused ? (
        <View style={styles.suggestBox}>
          <View style={styles.suggestHeader}>
            <Text style={styles.suggestTitle}>
              {debouncedSearch.length >= 2
                ? isBn ? 'সাজেশনসমূহ' : 'Suggestions'
                : isBn ? 'সাম্প্রতিক ও ট্রেন্ডিং সার্চ' : 'Recent & Trending Searches'}
            </Text>
            <Pressable onPress={() => setSearchFocused(false)}>
              <Text style={styles.suggestClose}>{isBn ? 'বন্ধ করুন' : 'Close'}</Text>
            </Pressable>
          </View>

          {debouncedSearch.length >= 2 ? (
            (suggestQ.data?.suggestions || []).length > 0 ? (
              (suggestQ.data?.suggestions || []).map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => {
                    setSearchFocused(false);
                    router.push(`/product/${s.id}`);
                  }}
                  style={styles.suggestRow}
                >
                  {s.image ? (
                    <Image source={{ uri: optimizeCloudinaryUrl(s.image, 120) }} style={styles.suggestImg} contentFit="cover" />
                  ) : (
                    <View style={[styles.suggestImg, { backgroundColor: STOREFRONT_COLORS.surfaceSubtle }]} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.suggestItemTitle}>{s.title}</Text>
                    {s.price ? (
                      <Text style={styles.suggestItemPrice}>{formatBdt(s.price, locale)}</Text>
                    ) : null}
                  </View>
                  <ChevronRight size={14} color={STOREFRONT_COLORS.textMuted} />
                </Pressable>
              ))
            ) : (
              <Pressable onPress={() => handleSearchSubmit()} style={styles.suggestRow}>
                <Search size={14} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.suggestItemTitle}>
                  {isBn ? `"${debouncedSearch}" খুঁজুন` : `Search for "${debouncedSearch}"`}
                </Text>
              </Pressable>
            )
          ) : (
            <View style={{ gap: 10 }}>
              {recentSearches.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <View style={styles.suggestHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Clock size={12} color={STOREFRONT_COLORS.textMuted} />
                      <Text style={styles.miniCap}>{isBn ? 'সাম্প্রতিক' : 'Recent'}</Text>
                    </View>
                    <Pressable onPress={clearRecentSearches}>
                      <Text style={styles.miniClear}>{isBn ? 'মুছুন' : 'Clear'}</Text>
                    </Pressable>
                  </View>
                  <View style={styles.wrapRow}>
                    {recentSearches.map((r) => (
                      <Pressable key={r} onPress={() => handleSearchSubmit(r)} style={styles.miniChip}>
                        <Text style={styles.miniChipText}>{r}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {(trendingQ.data?.trending || []).length > 0 ? (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Flame size={12} color={STOREFRONT_COLORS.goldInk} />
                    <Text style={styles.miniCap}>{isBn ? 'ট্রেন্ডিং' : 'Trending'}</Text>
                  </View>
                  <View style={styles.wrapRow}>
                    {(trendingQ.data?.trending || []).slice(0, 8).map((t) => (
                      <Pressable key={t} onPress={() => handleSearchSubmit(t)} style={styles.miniChip}>
                        <Text style={styles.miniChipText}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </View>
      ) : null}

      {/* 2. WEB-PARITY COMPLEX CATEGORIES WIZARD BUTTON + ADVANCED FILTERS + SORT BAR (Replaces old simple chips!) */}
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => {
            if (!activeParentCatId && categoryTree.length > 0) setActiveParentCatId(String(categoryTree[0].id));
            setCatWizardOpen(true);
          }}
          style={[styles.toolBtn, styles.catWizardBtn, selectedCategory && styles.toolBtnActive]}
        >
          <LayoutGrid size={15} color={selectedCategory ? '#FFFFFF' : STOREFRONT_COLORS.plum} />
          <Text numberOfLines={1} style={[styles.toolBtnText, selectedCategory && { color: '#FFFFFF' }]}>
            {activeCategoryLabel || (isBn ? 'ক্যাটাগরি' : 'Categories')}
          </Text>
          <ChevronRight size={14} color={selectedCategory ? '#FFFFFF' : STOREFRONT_COLORS.plum} />
        </Pressable>

        <Pressable
          onPress={() => setFilterDrawerOpen(true)}
          style={[styles.toolBtn, activeFilterCount > 0 && styles.toolBtnActive]}
        >
          <SlidersHorizontal size={15} color={activeFilterCount > 0 ? '#FFFFFF' : STOREFRONT_COLORS.plum} />
          <Text style={[styles.toolBtnText, activeFilterCount > 0 && { color: '#FFFFFF' }]}>
            {isBn ? 'ফিল্টার' : 'Filters'}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Text>
        </Pressable>

        <Pressable onPress={() => setSortModalOpen(true)} style={styles.toolBtn}>
          <ArrowUpDown size={14} color={STOREFRONT_COLORS.plum} />
          <Text numberOfLines={1} style={styles.toolBtnText}>
            {currentSortLabel}
          </Text>
        </Pressable>
      </View>

      {/* 3. ACTIVE FILTER CHIPS + RESULT COUNT */}
      <View style={styles.metaRow}>
        <Text style={styles.resultCount}>
          {productsQ.isLoading
            ? isBn ? 'খোঁজা হচ্ছে…' : 'Searching…'
            : isBn
              ? `${totalCount}টি পণ্য পাওয়া গেছে`
              : `${totalCount} products found`}
        </Text>
        {activeFilterCount > 0 ? (
          <Pressable onPress={clearAllFilters}>
            <Text style={styles.clearAllLink}>{isBn ? 'সব ফিল্টার মুছুন' : 'Clear filters'}</Text>
          </Pressable>
        ) : null}
      </View>

      {activeFilterCount > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeChipsRow}>
          {selectedCategory ? (
            <Pressable onPress={() => setSelectedCategory('')} style={styles.activePill}>
              <Text style={styles.activePillText}>{activeCategoryLabel}</Text>
              <X size={12} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          ) : null}
          {selectedBrands.map((bId) => {
            const bObj = brandsList.find((b) => String(b.id) === bId || b.slug === bId);
            const label = bObj ? (isBn ? bObj.nameBn || bObj.nameEn || bObj.name : bObj.nameEn || bObj.name) : bId;
            return (
              <Pressable key={bId} onPress={() => toggleBrand(bId)} style={styles.activePill}>
                <Text style={styles.activePillText}>{label}</Text>
                <X size={12} color={STOREFRONT_COLORS.plum} />
              </Pressable>
            );
          })}
          {(minPrice || maxPrice) ? (
            <Pressable
              onPress={() => {
                setMinPrice('');
                setMaxPrice('');
              }}
              style={styles.activePill}
            >
              <Text style={styles.activePillText}>
                ৳{minPrice || '0'} – {maxPrice ? `৳${maxPrice}` : '∞'}
              </Text>
              <X size={12} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          ) : null}
          {minRating ? (
            <Pressable onPress={() => setMinRating(null)} style={styles.activePill}>
              <Text style={styles.activePillText}>{minRating}★ & Up</Text>
              <X size={12} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          ) : null}
          {collection ? (
            <Pressable onPress={() => setCollection('')} style={styles.activePill}>
              <Text style={styles.activePillText}>
                {COLLECTIONS.find((c) => c.key === collection)?.[isBn ? 'labelBn' : 'labelEn'] || collection}
              </Text>
              <X size={12} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          ) : null}
          {selectedTrustBadge ? (
            <Pressable onPress={() => setSelectedTrustBadge('')} style={styles.activePill}>
              <ShieldCheck size={12} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.activePillText}>
                {trustBadges.find((b) => b.slug === selectedTrustBadge || b.id === selectedTrustBadge)?.nameEn || selectedTrustBadge}
              </Text>
              <X size={12} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      {/* 4. PRODUCT GRID */}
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
              <Text style={styles.emptyTitle}>
                {isBn ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found'}
              </Text>
              <Text style={styles.emptyText}>
                {isBn ? 'অন্য ফিল্টার বা কীওয়ার্ড দিয়ে চেষ্টা করুন।' : 'Try adjusting your filters or search keywords.'}
              </Text>
              {activeFilterCount > 0 ? (
                <LuxuryButton
                  label={isBn ? 'সব ফিল্টার রিসেট করুন' : 'Reset All Filters'}
                  variant="outline"
                  onPress={clearAllFilters}
                  style={{ marginTop: 12 }}
                />
              ) : null}
            </View>
          }
          renderItem={({ item }) => <ProductCard product={item} />}
        />
      )}

      <CompareDock bottomOffset={12} />

      {/* ═════════ MODAL 1: WEB-PARITY MULTI-LEVEL CATEGORIES WIZARD ═════════ */}
      <Modal visible={catWizardOpen} animationType="slide" onRequestClose={() => setCatWizardOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <LayoutGrid size={18} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.modalTitle}>{isBn ? 'সব ক্যাটাগরি' : 'Browse Categories'}</Text>
            </View>
            <Pressable onPress={() => setCatWizardOpen(false)} style={styles.closeCircle}>
              <X size={18} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          <View style={styles.wizardSplit}>
            {/* Left Parent Category Column */}
            <ScrollView style={styles.wizardLeft} showsVerticalScrollIndicator={false}>
              <Pressable
                onPress={() => {
                  setSelectedCategory('');
                  setCatWizardOpen(false);
                }}
                style={[styles.wizardParentBtn, !selectedCategory && styles.wizardParentSelected]}
              >
                <Text style={[styles.wizardParentText, !selectedCategory && { color: STOREFRONT_COLORS.plum, fontWeight: '800' }]}>
                  {isBn ? 'সব পণ্য' : 'All Products'}
                </Text>
              </Pressable>
              {categoryTree.map((parent) => {
                const isActive = String(activeParentNode?.id) === String(parent.id);
                const label = isBn ? parent.nameBn || parent.nameEn || parent.name : parent.nameEn || parent.name;
                return (
                  <Pressable
                    key={parent.id}
                    onPress={() => setActiveParentCatId(String(parent.id))}
                    style={[styles.wizardParentBtn, isActive && styles.wizardParentActive]}
                  >
                    <Text
                      numberOfLines={2}
                      style={[styles.wizardParentText, isActive && { color: STOREFRONT_COLORS.plum, fontWeight: '800' }]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Right Subcategory Cards Panel */}
            <ScrollView style={styles.wizardRight} contentContainerStyle={{ padding: 14, gap: 12 }}>
              {activeParentNode ? (
                <>
                  <Pressable
                    onPress={() => {
                      setSelectedCategory(String(activeParentNode.id));
                      setCatWizardOpen(false);
                    }}
                    style={styles.wizardViewAllCard}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.wizardViewAllTitle}>
                        {isBn
                          ? `${activeParentNode.nameBn || activeParentNode.nameEn} — সব পণ্য দেখুন`
                          : `View all in ${activeParentNode.nameEn || activeParentNode.name}`}
                      </Text>
                      <Text style={styles.wizardViewAllSub}>
                        {isBn ? 'এই ক্যাটাগরির সকল সাব-ক্যাটাগরিসহ' : 'Includes all subcategories'}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={STOREFRONT_COLORS.plum} />
                  </Pressable>

                  {Array.isArray(activeParentNode.children) && activeParentNode.children.length > 0 ? (
                    <View style={styles.subGrid}>
                      {activeParentNode.children.map((child: any) => {
                        const cLabel = isBn ? child.nameBn || child.nameEn || child.name : child.nameEn || child.name;
                        const subChildren: any[] = Array.isArray(child.children) ? child.children : [];
                        const isPicked = selectedCategory === String(child.id);
                        return (
                          <View key={child.id} style={[styles.subCard, isPicked && { borderColor: STOREFRONT_COLORS.plum }]}>
                            <Pressable
                              onPress={() => {
                                setSelectedCategory(String(child.id));
                                setCatWizardOpen(false);
                              }}
                              style={{ gap: 4 }}
                            >
                              <Text style={styles.subCardTitle}>{cLabel}</Text>
                            </Pressable>
                            {subChildren.length > 0 ? (
                              <View style={styles.leafWrap}>
                                {subChildren.map((leaf: any) => (
                                  <Pressable
                                    key={leaf.id}
                                    onPress={() => {
                                      setSelectedCategory(String(leaf.id));
                                      setCatWizardOpen(false);
                                    }}
                                    style={styles.leafPill}
                                  >
                                    <Text style={styles.leafText}>
                                      {isBn ? leaf.nameBn || leaf.nameEn : leaf.nameEn || leaf.name}
                                    </Text>
                                  </Pressable>
                                ))}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.emptyText}>
                      {isBn ? 'উপরে ট্যাপ করে এই ক্যাটাগরির সব পণ্য দেখুন।' : 'Tap above to explore all products in this category.'}
                    </Text>
                  )}
                </>
              ) : null}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* ═════════ MODAL 2: WEB-PARITY CUSTOMIZED ADVANCED FILTER DRAWER ═════════ */}
      <Modal visible={filterDrawerOpen} animationType="slide" onRequestClose={() => setFilterDrawerOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <SlidersHorizontal size={18} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.modalTitle}>
                {isBn ? 'কাস্টমাইজড ফিল্টার' : 'Filter Products'}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </Text>
            </View>
            <Pressable onPress={() => setFilterDrawerOpen(false)} style={styles.closeCircle}>
              <X size={18} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.filterBody}>
            {/* Section A: Categories Drill-Down (Exact Web ProductFilterSidebar) */}
            <View style={styles.filterSection}>
              <Text style={styles.filterTitle}>{isBn ? 'ক্যাটাগরি' : 'Category'}</Text>
              {drillParentNode ? (
                <View style={{ gap: 6 }}>
                  <Pressable onPress={() => setSelectedCategory('')} style={styles.backCatBtn}>
                    <ArrowLeft size={14} color={STOREFRONT_COLORS.plum} />
                    <Text style={styles.backCatText}>{isBn ? 'যেকোনো ক্যাটাগরি' : 'Any Category'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSelectedCategory(String(drillParentNode.id))}
                    style={[styles.filterOptionRow, selectedCategory === String(drillParentNode.id) && styles.filterOptionActive]}
                  >
                    <Text style={styles.filterOptionBold}>
                      {isBn ? drillParentNode.nameBn || drillParentNode.nameEn : drillParentNode.nameEn || drillParentNode.name}
                    </Text>
                  </Pressable>
                  {(drillParentNode.children || []).map((ch: any) => {
                    const active = selectedCategory === String(ch.id);
                    return (
                      <Pressable
                        key={ch.id}
                        onPress={() => setSelectedCategory(String(ch.id))}
                        style={[styles.filterOptionRow, { paddingLeft: 20 }, active && styles.filterOptionActive]}
                      >
                        <Text style={[styles.filterOptionText, active && { color: STOREFRONT_COLORS.plum, fontWeight: '800' }]}>
                          {isBn ? ch.nameBn || ch.nameEn : ch.nameEn || ch.name}
                        </Text>
                        {active ? <Check size={14} color={STOREFRONT_COLORS.plum} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.wrapRow}>
                  {categoryTree.map((cat) => (
                    <Pressable
                      key={cat.id}
                      onPress={() => setSelectedCategory(String(cat.id))}
                      style={styles.filterChip}
                    >
                      <Text style={styles.filterChipText}>
                        {isBn ? cat.nameBn || cat.nameEn : cat.nameEn || cat.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            {/* Section B: Customer Review (4★ & Up .. 1★ & Up) */}
            <View style={styles.filterSection}>
              <Text style={styles.filterTitle}>{isBn ? 'কাস্টমার রিভিউ' : 'Customer Review'}</Text>
              <View style={{ gap: 6 }}>
                {[4, 3, 2, 1].map((stars) => {
                  const active = minRating === stars;
                  return (
                    <Pressable
                      key={stars}
                      onPress={() => setMinRating(active ? null : stars)}
                      style={[styles.filterOptionRow, active && styles.filterOptionActive]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Star
                            key={i}
                            size={15}
                            color={i <= stars ? '#D97706' : STOREFRONT_COLORS.borderStrong}
                            fill={i <= stars ? '#F59E0B' : 'transparent'}
                          />
                        ))}
                        <Text style={[styles.filterOptionText, { marginLeft: 6 }]}>
                          {isBn ? `${stars}★ এবং তার উপরে` : `${stars}★ & Up`}
                        </Text>
                      </View>
                      {active ? <Check size={14} color={STOREFRONT_COLORS.plum} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Section C: Price Range (Min / Max + 5 Web Presets) */}
            <View style={styles.filterSection}>
              <Text style={styles.filterTitle}>{isBn ? 'দাম (BDT ৳)' : 'Price Range (BDT ৳)'}</Text>
              <View style={styles.priceInputRow}>
                <TextInput
                  value={minPrice}
                  onChangeText={(v) => setMinPrice(v.replace(/[^\d]/g, ''))}
                  keyboardType="number-pad"
                  placeholder={isBn ? 'সর্বনিম্ন ৳' : 'Min ৳'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.priceInput}
                />
                <Text style={{ color: STOREFRONT_COLORS.textMuted }}>—</Text>
                <TextInput
                  value={maxPrice}
                  onChangeText={(v) => setMaxPrice(v.replace(/[^\d]/g, ''))}
                  keyboardType="number-pad"
                  placeholder={isBn ? 'সর্বোচ্চ ৳' : 'Max ৳'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.priceInput}
                />
              </View>
              <View style={styles.wrapRow}>
                {PRICE_PRESETS.map((p) => {
                  const active = minPrice === p.min && maxPrice === p.max;
                  return (
                    <Pressable
                      key={p.labelEn}
                      onPress={() => {
                        if (active) {
                          setMinPrice('');
                          setMaxPrice('');
                        } else {
                          setMinPrice(p.min);
                          setMaxPrice(p.max);
                        }
                      }}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                    >
                      <Text style={[styles.filterChipText, active && { color: '#FFFFFF' }]}>
                        {isBn ? p.labelBn : p.labelEn}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Section D: Brands Multi-Select */}
            {brandsList.length > 0 ? (
              <View style={styles.filterSection}>
                <Text style={styles.filterTitle}>{isBn ? 'ব্র্যান্ডসমূহ' : 'Brands'}</Text>
                <View style={{ gap: 6 }}>
                  {(showAllBrands ? brandsList : brandsList.slice(0, 7)).map((b: any) => {
                    const bId = String(b.id);
                    const checked = selectedBrands.includes(bId);
                    return (
                      <Pressable
                        key={bId}
                        onPress={() => toggleBrand(bId)}
                        style={[styles.filterOptionRow, checked && styles.filterOptionActive]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                            {checked ? <Check size={12} color="#FFFFFF" /> : null}
                          </View>
                          <Text style={styles.filterOptionText}>
                            {isBn ? b.nameBn || b.nameEn || b.name : b.nameEn || b.name}
                          </Text>
                        </View>
                        {b.productCount != null ? (
                          <Text style={styles.miniCap}>({b.productCount})</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                  {brandsList.length > 7 ? (
                    <Pressable onPress={() => setShowAllBrands((s) => !s)} style={{ paddingVertical: 4 }}>
                      <Text style={styles.clearAllLink}>
                        {showAllBrands
                          ? isBn ? 'কম দেখুন' : 'See less'
                          : isBn ? `আরও দেখুন (${brandsList.length - 7})` : `See more (${brandsList.length - 7})`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Section E: Deals & Collections */}
            <View style={styles.filterSection}>
              <Text style={styles.filterTitle}>{isBn ? 'ডিল ও কালেকশন' : 'Deals & Collections'}</Text>
              <View style={styles.wrapRow}>
                {COLLECTIONS.map((col) => {
                  const active = collection === col.key;
                  return (
                    <Pressable
                      key={col.key}
                      onPress={() => setCollection(active ? '' : col.key)}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                    >
                      <Text style={[styles.filterChipText, active && { color: '#FFFFFF' }]}>
                        {isBn ? col.labelBn : col.labelEn}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Section F: Product-Linked Trust Guarantees */}
            {trustBadges.length > 0 ? (
              <View style={styles.filterSection}>
                <Text style={styles.filterTitle}>{isBn ? 'ট্রাস্ট গ্যারান্টি ব্যাজ' : 'Trust Guarantees'}</Text>
                <View style={styles.wrapRow}>
                  {trustBadges.map((tb) => {
                    const active = selectedTrustBadge === tb.slug;
                    return (
                      <Pressable
                        key={tb.id}
                        onPress={() => setSelectedTrustBadge(active ? '' : tb.slug)}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                      >
                        <Text style={[styles.filterChipText, active && { color: '#FFFFFF' }]}>
                          {isBn ? tb.nameBn || tb.nameEn : tb.nameEn}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.filterFooter}>
            <LuxuryButton
              label={isBn ? 'সব মুছুন' : 'Clear All'}
              variant="outline"
              onPress={clearAllFilters}
              style={{ flex: 1 }}
            />
            <LuxuryButton
              label={isBn ? `ফলাফল দেখুন (${totalCount})` : `Show Results (${totalCount})`}
              onPress={() => setFilterDrawerOpen(false)}
              style={{ flex: 1.4 }}
            />
          </View>
        </SafeAreaView>
      </Modal>

      {/* ═════════ MODAL 3: SORT PICKER ═════════ */}
      <Modal visible={sortModalOpen} transparent animationType="fade" onRequestClose={() => setSortModalOpen(false)}>
        <Pressable style={styles.sortOverlay} onPress={() => setSortModalOpen(false)}>
          <View style={styles.sortCard}>
            <Text style={styles.modalTitle}>{isBn ? 'সাজান' : 'Sort Products By'}</Text>
            {SORT_OPTIONS.map((opt) => {
              const active = sort === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => {
                    setSort(opt.key);
                    setSortModalOpen(false);
                  }}
                  style={[styles.filterOptionRow, active && styles.filterOptionActive]}
                >
                  <Text style={[styles.filterOptionText, active && { color: STOREFRONT_COLORS.plum, fontWeight: '800' }]}>
                    {isBn ? opt.labelBn : opt.labelEn}
                  </Text>
                  {active ? <Check size={16} color={STOREFRONT_COLORS.plum} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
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
  suggestBox: {
    marginHorizontal: 16,
    marginTop: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  suggestHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  suggestTitle: { fontSize: 11.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase' },
  suggestClose: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: STOREFRONT_COLORS.border,
  },
  suggestImg: { width: 38, height: 38, borderRadius: 8 },
  suggestItemTitle: { fontSize: 13, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary },
  suggestItemPrice: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  miniCap: { fontSize: 11, fontWeight: '700', color: STOREFRONT_COLORS.textMuted },
  miniClear: { fontSize: 11, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  miniChipText: { fontSize: 12, color: STOREFRONT_COLORS.plum, fontWeight: '600' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  catWizardBtn: { flex: 1.25, borderColor: STOREFRONT_COLORS.plum },
  toolBtnActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  toolBtnText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum, flexShrink: 1 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  resultCount: { fontSize: 12, fontWeight: '600', color: STOREFRONT_COLORS.textMuted },
  clearAllLink: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  activeChipsRow: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  activePillText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  grid: { paddingHorizontal: 16, paddingBottom: 88, gap: 12 },
  colWrap: { gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  emptyText: { fontSize: 13, color: STOREFRONT_COLORS.textMuted, textAlign: 'center' },
  modalSafe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  closeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: STOREFRONT_COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wizardSplit: { flex: 1, flexDirection: 'row' },
  wizardLeft: {
    width: '36%',
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderRightWidth: 1,
    borderRightColor: STOREFRONT_COLORS.border,
  },
  wizardParentBtn: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  wizardParentSelected: { backgroundColor: STOREFRONT_COLORS.goldTint },
  wizardParentActive: {
    backgroundColor: STOREFRONT_COLORS.surface,
    borderLeftWidth: 3.5,
    borderLeftColor: STOREFRONT_COLORS.plum,
  },
  wizardParentText: { fontSize: 12.5, fontWeight: '600', color: STOREFRONT_COLORS.textSecondary },
  wizardRight: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  wizardViewAllCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  wizardViewAllTitle: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  wizardViewAllSub: { fontSize: 11.5, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  subGrid: { gap: 10 },
  subCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 12,
    gap: 8,
  },
  subCardTitle: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  leafWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  leafPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  leafText: { fontSize: 11.5, fontWeight: '600', color: STOREFRONT_COLORS.textSecondary },
  filterBody: { padding: 16, gap: 20, paddingBottom: 30 },
  filterSection: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 10,
  },
  filterTitle: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase', letterSpacing: 0.4 },
  backCatBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  backCatText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  filterOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  filterOptionActive: { backgroundColor: STOREFRONT_COLORS.goldTint },
  filterOptionBold: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  filterOptionText: { fontSize: 13.5, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  filterChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  filterChipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  priceInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    fontSize: 14,
    color: STOREFRONT_COLORS.plum,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  filterFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  sortOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 8, 24, 0.5)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  sortCard: {
    borderRadius: RADIUS.xl,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 18,
    gap: 6,
  },
});
