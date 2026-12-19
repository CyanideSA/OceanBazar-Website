import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck, Star, Zap } from 'lucide-react-native';
import { optimizeCloudinaryUrl, type BlogPostSummary, type ProductItem, type TrustBadgeBrief } from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, RADIUS, SectionHeader, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import { WholesaleModeSwitcher } from '../../src/components/WholesaleModeSwitcher';
import { ProductCard } from '../../src/components/ProductCard';
import { HomeBlogCarousel } from '../../src/components/HomeBlogCarousel';

const HERO_WIDTH = Dimensions.get('window').width - 32;

export default function HomeScreen() {
  const { locale, setLocale } = useStoreApp();
  const isBn = locale === 'bn';
  const heroRef = useRef<FlatList<any>>(null);
  const [heroIdx, setHeroIdx] = useState(0);

  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: storefrontApi.settings });
  const featuredQ = useQuery({
    queryKey: ['products', 'featured', locale],
    queryFn: () => storefrontApi.products({ collection: 'featured', limit: 10, lang: locale }),
  });
  const bestRatedQ = useQuery({
    queryKey: ['products', 'best-rated', locale],
    queryFn: () => storefrontApi.products({ collection: 'best-rated', limit: 10, lang: locale }),
  });
  const trendingQ = useQuery({
    queryKey: ['products', 'top-trending', locale],
    queryFn: () => storefrontApi.products({ collection: 'top-trending', limit: 10, lang: locale }),
  });
  const flashQ = useQuery({
    queryKey: ['flash-sales', locale],
    queryFn: () => storefrontApi.flashSales(locale),
  });
  const badgesQ = useQuery({ queryKey: ['trust-badges'], queryFn: storefrontApi.trustBadges });
  const blogQ = useQuery({
    queryKey: ['blog-slideshow', locale],
    queryFn: () => storefrontApi.blogSlideshow(locale, 8),
  });

  const heroSlides: Array<{ id?: string; imageUrl?: string; mobileImageUrl?: string; title?: string; linkUrl?: string }> =
    Array.isArray(settingsQ.data?.heroSlides)
      ? settingsQ.data.heroSlides.filter((s: any) => s && s.enabled !== false && (s.mobileImageUrl || s.imageUrl))
      : [];

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = setInterval(() => {
      setHeroIdx((prev) => {
        const next = (prev + 1) % heroSlides.length;
        heroRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 5500);
    return () => clearInterval(t);
  }, [heroSlides.length]);

  const testimonials: Array<{ name?: string; quote?: string; quoteEn?: string; quoteBn?: string; rating?: number }> =
    Array.isArray(settingsQ.data?.testimonials) ? settingsQ.data.testimonials.filter((x: any) => x?.enabled !== false) : [];
  const frequentlySearched: Array<string | { label?: string; labelEn?: string; labelBn?: string }> =
    Array.isArray(settingsQ.data?.frequentlySearched) ? settingsQ.data.frequentlySearched : [];
  const trustBadges: TrustBadgeBrief[] = badgesQ.data?.badges || [];
  const blogPosts: BlogPostSummary[] = blogQ.data?.posts || [];
  const flashCampaigns: any[] = Array.isArray(flashQ.data?.campaigns) ? flashQ.data.campaigns : [];

  const refreshing = featuredQ.isRefetching || settingsQ.isRefetching;
  const onRefresh = () => {
    void Promise.all([
      settingsQ.refetch(),
      featuredQ.refetch(),
      bestRatedQ.refetch(),
      trendingQ.refetch(),
      flashQ.refetch(),
      badgesQ.refetch(),
      blogQ.refetch(),
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Sticky Luxury Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandName}>Blooming Buy</Text>
          <Text style={styles.brandTag}>{isBn ? 'কোয়ালিটি ও ইন্টিগ্রিটি' : 'Quality & Integrity'}</Text>
        </View>
        <Pressable
          onPress={() => setLocale(isBn ? 'en' : 'bn', true)}
          style={styles.langPill}
          accessibilityRole="button"
        >
          <Text style={styles.langText}>{isBn ? 'EN' : 'বাংলা'}</Text>
        </Pressable>
      </View>

      {/* Auto-unlocked ONLY for Admin-verified Wholesale accounts */}
      <WholesaleModeSwitcher />

      {/* Search Trigger */}
      <Pressable onPress={() => router.push('/(tabs)/shop')} style={styles.searchBar}>
        <Search size={18} color={STOREFRONT_COLORS.textMuted} />
        <Text style={styles.searchPlaceholder}>
          {isBn ? 'স্কিনকেয়ার, নেইলস, শিট মাস্ক বা ব্র্যান্ড খুঁজুন…' : 'Search skincare, press-on nails, sheet masks…'}
        </Text>
      </Pressable>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={STOREFRONT_COLORS.plum} />}
      >
        {/* Hero Slideshow */}
        {heroSlides.length > 0 ? (
          <View style={styles.heroWrap}>
            <FlatList
              ref={heroRef}
              data={heroSlides}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(s, i) => s.id || String(i)}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / HERO_WIDTH);
                if (idx >= 0 && idx < heroSlides.length) setHeroIdx(idx);
              }}
              renderItem={({ item }) => (
                <Pressable onPress={() => router.push('/(tabs)/shop')} style={styles.heroCard}>
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(item.mobileImageUrl || item.imageUrl, 960) }}
                    style={styles.heroImg}
                    contentFit="cover"
                  />
                </Pressable>
              )}
            />
            {heroSlides.length > 1 ? (
              <View style={styles.heroDots}>
                {heroSlides.map((_, i) => (
                  <View key={i} style={[styles.dot, i === heroIdx && styles.dotActive]} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Frequently Searched Chips */}
        {frequentlySearched.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {frequentlySearched.slice(0, 12).map((term, i) => {
              const label =
                typeof term === 'string'
                  ? term
                  : isBn
                  ? term.labelBn || term.labelEn || term.label || ''
                  : term.labelEn || term.label || term.labelBn || '';
              if (!label) return null;
              return (
                <Pressable
                  key={i}
                  onPress={() => router.push({ pathname: '/(tabs)/shop', params: { q: label } })}
                  style={styles.searchChip}
                >
                  <Text style={styles.searchChipText}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Live Flash Deals Banner */}
        {flashCampaigns.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.flashHeader}>
              <Zap size={18} color={STOREFRONT_COLORS.goldInk} />
              <Text style={[styles.flashTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
                {isBn ? 'ফ্ল্যাশ ডিলস — সীমিত সময়ের অফার' : 'Flash Deals — Limited Time'}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {(flashCampaigns[0]?.products || []).slice(0, 8).map((p: ProductItem) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Featured, Best Rated, Trending Rails */}
        {[
          {
            eyebrow: isBn ? 'কিউরেটেড কালেকশন' : 'Curated Picks',
            title: isBn ? 'ফিচার্ড পণ্য' : 'Featured Products',
            products: featuredQ.data?.products || [],
          },
          {
            eyebrow: isBn ? 'কাস্টমারদের প্রিয়' : 'Customer Favorites',
            title: isBn ? 'বেস্ট রেটেড' : 'Best Rated',
            products: bestRatedQ.data?.products || [],
          },
          {
            eyebrow: isBn ? 'এখন সবচেয়ে জনপ্রিয়' : 'Trending in Bangladesh',
            title: isBn ? 'টপ ট্রেন্ডিং' : 'Top Trending',
            products: trendingQ.data?.products || [],
          },
        ].map((rail) =>
          rail.products.length > 0 ? (
            <View key={rail.title} style={styles.section}>
              <SectionHeader
                eyebrow={rail.eyebrow}
                title={rail.title}
                actionLabel={isBn ? 'সব দেখুন' : 'See all'}
                onActionPress={() => router.push('/(tabs)/shop')}
                locale={locale}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
                {rail.products.map((p) => (
                  <ProductCard key={p.id} product={p} compact />
                ))}
              </ScrollView>
            </View>
          ) : null
        )}

        {/* Product-Linked Trust Badges */}
        {trustBadges.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? '১০০% অরিজিনাল গ্যারান্টি' : '100% Guaranteed Authenticity'}
              title={isBn ? 'বিশ্বাসের প্রতীক কালেকশন' : 'Shop by Trust Guarantee'}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {trustBadges.map((b) => (
                <Pressable
                  key={b.id}
                  onPress={() => router.push({ pathname: '/(tabs)/shop', params: { trustBadge: b.slug } })}
                  style={styles.trustCard}
                >
                  <ShieldCheck size={22} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.trustName} numberOfLines={2}>
                    {isBn ? b.nameBn || b.nameEn : b.nameEn}
                  </Text>
                  <BadgePill label={`${b.productCount || 0} ${isBn ? 'পণ্য' : 'items'}`} tone="gold" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Customer Testimonials */}
        {testimonials.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? 'আমাদের কাস্টমাররা বলছেন' : 'Loved by Our Customers'}
              title={isBn ? 'কাস্টমার রিভিউ' : 'Verified Reviews'}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {testimonials.slice(0, 8).map((tm, idx) => (
                <View key={idx} style={styles.testiCard}>
                  <View style={styles.starsRow}>
                    {Array.from({ length: Math.min(5, Math.max(1, Number(tm.rating) || 5)) }).map((_, si) => (
                      <Star key={si} size={13} color={STOREFRONT_COLORS.gold} fill={STOREFRONT_COLORS.gold} />
                    ))}
                  </View>
                  <Text
                    numberOfLines={4}
                    style={[styles.testiQuote, { lineHeight: getLineHeight(locale, 13) }]}
                  >
                    “{isBn ? tm.quoteBn || tm.quote || tm.quoteEn : tm.quoteEn || tm.quote || tm.quoteBn}”
                  </Text>
                  <Text style={styles.testiName}>{tm.name || 'Verified Customer'}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Auto-Sliding Blooming Blog Carousel at bottom of Home */}
        <HomeBlogCarousel posts={blogPosts} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  brandName: {
    fontSize: 22,
    fontWeight: '800',
    color: STOREFRONT_COLORS.plum,
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  brandTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: STOREFRONT_COLORS.goldInk,
  },
  langPill: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  searchBar: {
    marginHorizontal: 16,
    marginBottom: 10,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  searchPlaceholder: { fontSize: 13, color: STOREFRONT_COLORS.textMuted, flex: 1 },
  heroWrap: { paddingHorizontal: 16, marginTop: 4 },
  heroCard: {
    width: HERO_WIDTH,
    aspectRatio: 16 / 9,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  heroImg: { width: '100%', height: '100%' },
  heroDots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { height: 7, width: 7, borderRadius: 4, backgroundColor: STOREFRONT_COLORS.borderStrong },
  dotActive: { width: 22, backgroundColor: STOREFRONT_COLORS.plum },
  chipsRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  searchChip: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  searchChipText: { fontSize: 12, fontWeight: '600', color: STOREFRONT_COLORS.plum },
  section: { paddingHorizontal: 16, paddingTop: 18 },
  hRail: { gap: 12, paddingRight: 16 },
  flashHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  flashTitle: { fontSize: 19, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  trustCard: {
    width: 170,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 8,
  },
  trustName: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  testiCard: {
    width: 260,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.goldSoft,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 8,
  },
  starsRow: { flexDirection: 'row', gap: 3 },
  testiQuote: { fontSize: 13, color: STOREFRONT_COLORS.plum },
  testiName: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.goldInk },
});
