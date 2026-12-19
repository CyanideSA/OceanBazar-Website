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
import {
  ArrowRight,
  Bell,
  Flame,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Zap,
} from 'lucide-react-native';
import {
  normalizeMediaUrl,
  optimizeCloudinaryUrl,
  type BlogPostSummary,
  type ProductItem,
  type TrustBadgeBrief,
} from '@bloomingbuy/shared-core';
import {
  BadgePill,
  getFontFamily,
  getLineHeight,
  RADIUS,
  SectionHeader,
  STOREFRONT_COLORS,
  TOUCH_MIN,
} from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import { WholesaleModeSwitcher } from '../../src/components/WholesaleModeSwitcher';
import { ProductCard } from '../../src/components/ProductCard';
import { HomeBlogCarousel } from '../../src/components/HomeBlogCarousel';

const SCREEN_WIDTH = Dimensions.get('window').width;
const HERO_WIDTH = SCREEN_WIDTH - 24;
const BRAND_LOGO = require('../../assets/bloomingbuy-logo.png');

function parseAspectRatio(raw?: string | number | null, fallback = 8 / 3): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0.3 && raw < 5) return raw;
  const s = String(raw || '').trim();
  const m = /^(\d+(?:\.\d+)?)\s*[/:\-]\s*(\d+(?:\.\d+)?)$/.exec(s);
  if (m) {
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (w > 0 && h > 0) return Math.max(0.65, Math.min(3.2, w / h));
  }
  return fallback;
}

function navigateInternalLink(url?: string | null) {
  const raw = String(url || '').trim();
  if (!raw) {
    router.push('/(tabs)/shop');
    return;
  }
  const prodMatch = /\/products?\/([A-Za-z0-9_-]{6,})/i.exec(raw);
  if (prodMatch) {
    router.push(`/product/${prodMatch[1]}`);
    return;
  }
  if (raw.includes('/blog')) {
    router.push('/(tabs)/blog');
    return;
  }
  if (raw.includes('/wholesale')) {
    router.push('/wholesale-apply');
    return;
  }
  if (raw.includes('/chat')) {
    router.push('/chat');
    return;
  }
  router.push('/(tabs)/shop');
}

export default function HomeScreen() {
  const { locale, setLocale } = useStoreApp();
  const isBn = locale === 'bn';
  const heroRef = useRef<FlatList<any>>(null);
  const testimonialRef = useRef<FlatList<any>>(null);
  const [heroIdx, setHeroIdx] = useState(0);
  const [testiIdx, setTestiIdx] = useState(0);

  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: storefrontApi.settings });
  const catsQ = useQuery({
    queryKey: ['categories', locale],
    queryFn: () => storefrontApi.categories(locale),
  });
  const topBrandsQ = useQuery({
    queryKey: ['top-brands'],
    queryFn: () => storefrontApi.topBrands().catch(() => ({ brands: [] })),
  });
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

  const heroSlides: Array<Record<string, any>> = Array.isArray(settingsQ.data?.heroSlides)
    ? settingsQ.data.heroSlides
        .filter((s: any) => s && s.enabled !== false && (s.mobileImageUrl || s.imageUrl))
        .sort((a: any, b: any) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
    : [];

  const testimonials: Array<Record<string, any>> = Array.isArray(settingsQ.data?.testimonials)
    ? settingsQ.data.testimonials.filter((x: any) => x?.enabled !== false)
    : [];

  // Auto-slide Hero Banners
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const ms = Math.max(3500, Number(settingsQ.data?.defaultBannerRotationMs) || 6000);
    const t = setInterval(() => {
      setHeroIdx((prev) => {
        const next = (prev + 1) % heroSlides.length;
        heroRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, ms);
    return () => clearInterval(t);
  }, [heroSlides.length, settingsQ.data?.defaultBannerRotationMs]);

  // Auto-slide Customer Testimonials (just like Web mobile marquee)
  useEffect(() => {
    if (testimonials.length <= 1) return;
    const ms = Math.max(3500, Number(settingsQ.data?.testimonialCarouselMs) || 5500);
    const t = setInterval(() => {
      setTestiIdx((prev) => {
        const next = (prev + 1) % testimonials.length;
        testimonialRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, ms);
    return () => clearInterval(t);
  }, [testimonials.length, settingsQ.data?.testimonialCarouselMs]);

  const frequentlySearched: Array<any> = Array.isArray(settingsQ.data?.frequentlySearched)
    ? settingsQ.data.frequentlySearched
    : [];
  const homepageEdits: Array<any> = Array.isArray(settingsQ.data?.homepageEdits)
    ? settingsQ.data.homepageEdits
    : [];
  const categories: Array<any> = Array.isArray(catsQ.data?.categories)
    ? catsQ.data.categories
    : Array.isArray(catsQ.data)
      ? catsQ.data
      : [];
  const topBrands: Array<any> = Array.isArray(topBrandsQ.data?.brands)
    ? topBrandsQ.data.brands
    : Array.isArray(topBrandsQ.data)
      ? topBrandsQ.data
      : [];
  const trustBadges: TrustBadgeBrief[] = badgesQ.data?.badges || [];
  const blogPosts: BlogPostSummary[] = blogQ.data?.posts || [];
  const flashCampaigns: any[] = Array.isArray(flashQ.data?.campaigns) ? flashQ.data.campaigns : [];

  const refreshing = featuredQ.isRefetching || settingsQ.isRefetching;
  const onRefresh = () => {
    void Promise.all([
      settingsQ.refetch(),
      catsQ.refetch(),
      topBrandsQ.refetch(),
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
      {/* Sticky Luxury Header — Actual Blooming Buy Logo + Notifications + Language */}
      <View style={styles.header}>
        <Image source={BRAND_LOGO} style={{ width: 148, height: 40 }} contentFit="contain" />
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => router.push('/notifications')}
            style={styles.iconBtn}
            accessibilityLabel="Notifications"
          >
            <Bell size={18} color={STOREFRONT_COLORS.plum} />
          </Pressable>
          <Pressable
            onPress={() => setLocale(isBn ? 'en' : 'bn', true)}
            style={styles.langPill}
            accessibilityRole="button"
          >
            <Text style={styles.langText}>{isBn ? 'EN' : 'বাংলা'}</Text>
          </Pressable>
        </View>
      </View>

      {/* Auto-unlocked ONLY for Admin-verified Wholesale accounts */}
      <WholesaleModeSwitcher />

      {/* Search Trigger */}
      <Pressable onPress={() => router.push('/(tabs)/shop')} style={styles.searchBar}>
        <Search size={17} color={STOREFRONT_COLORS.plum} />
        <Text style={styles.searchPlaceholder} numberOfLines={1}>
          {isBn ? 'স্কিনকেয়ার, নেইলস, শিট মাস্ক বা ব্র্যান্ড খুঁজুন…' : 'Search skincare, press-on nails, sheet masks…'}
        </Text>
      </Pressable>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={STOREFRONT_COLORS.plum} />}
      >
        {/* 1. FULL-VISIBLE AUTO-SLIDING HERO BANNERS (100% Uncropped Aspect Ratio + Interactive Overlays) */}
        {heroSlides.length > 0 ? (
          <View style={styles.heroWrap}>
            <FlatList
              ref={heroRef}
              data={heroSlides}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(s, i) => String(s.id || i)}
              getItemLayout={(_, index) => ({ length: HERO_WIDTH, offset: HERO_WIDTH * index, index })}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / HERO_WIDTH);
                if (idx >= 0 && idx < heroSlides.length) setHeroIdx(idx);
              }}
              renderItem={({ item }) => {
                const useMobile = Boolean(item.mobileImageUrl);
                const imgUrl = optimizeCloudinaryUrl(useMobile ? item.mobileImageUrl : item.imageUrl, 1280);
                const ratio = useMobile
                  ? parseAspectRatio(item.mobileAspectRatio, 4 / 5)
                  : parseAspectRatio(item.aspectRatio, 8 / 3);
                const overlays: any[] = Array.isArray(item.overlays) ? item.overlays : [];

                return (
                  <Pressable
                    onPress={() => navigateInternalLink(item.linkUrl || item.ctaHref)}
                    style={[styles.heroCard, { width: HERO_WIDTH, aspectRatio: ratio }]}
                  >
                    <Image
                      source={{ uri: imgUrl }}
                      style={StyleSheet.absoluteFill}
                      contentFit="contain"
                      transition={200}
                    />
                    {/* Render admin-configured overlay buttons cleanly at exact % coordinates */}
                    {overlays.map((ov: any, oIdx: number) => {
                      const label = isBn
                        ? ov.textBn || ov.textEn || ov.text || ''
                        : ov.textEn || ov.text || ov.textBn || '';
                      if (!label) return null;
                      const xPct = Math.max(4, Math.min(82, Number(ov.x ?? 10)));
                      const yPct = Math.max(8, Math.min(82, Number(ov.y ?? 70)));
                      const isOutline = ov.style === 'outline' || ov.style === 'ghost';
                      return (
                        <Pressable
                          key={oIdx}
                          onPress={() => navigateInternalLink(ov.href || ov.linkUrl || item.linkUrl)}
                          style={[
                            styles.heroOverlayBtn,
                            {
                              left: `${xPct}%`,
                              top: `${yPct}%`,
                              borderRadius: ov.style === 'square' ? 6 : ov.style === 'rounded' ? 12 : 999,
                              backgroundColor: isOutline
                                ? 'rgba(250,248,244,0.92)'
                                : ov.bgColor || STOREFRONT_COLORS.plum,
                              borderWidth: isOutline ? 1.5 : 0,
                              borderColor: STOREFRONT_COLORS.plum,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.heroOverlayText,
                              { color: isOutline ? STOREFRONT_COLORS.plum : ov.textColor || '#FFFFFF' },
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </Pressable>
                );
              }}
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

        {/* 2. WEB-PARITY EDITORIAL PROMO CARDS (Flash Deals · Trending Now · Top Rated) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.promoRow}>
          {[
            {
              tag: isBn ? 'ফ্ল্যাশ ডিল' : 'Flash deals',
              title: isBn ? 'সীমিত সময়ের দাম' : 'Limited-time prices',
              bg: '#C23B22',
              accent: '#FF8A5B',
              icon: Zap,
              onPress: () => router.push('/(tabs)/shop'),
            },
            {
              tag: isBn ? 'এখন ট্রেন্ডিং' : 'Trending now',
              title: isBn ? 'সবচেয়ে জনপ্রিয়' : 'Most-clicked picks',
              bg: '#4B004B',
              accent: '#9D4EDD',
              icon: Flame,
              onPress: () => router.push({ pathname: '/(tabs)/shop', params: { collection: 'top-trending' } }),
            },
            {
              tag: isBn ? 'টপ রেটেড' : 'Top rated',
              title: isBn ? 'কাস্টমার ফেভারিট' : 'Customer favorites',
              bg: '#0E6B5C',
              accent: '#2EC4B6',
              icon: Sparkles,
              onPress: () => router.push({ pathname: '/(tabs)/shop', params: { collection: 'best-rated' } }),
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Pressable
                key={card.tag}
                onPress={card.onPress}
                style={[styles.promoCard, { backgroundColor: card.bg }]}
              >
                <View style={[styles.promoGlow, { backgroundColor: card.accent }]} />
                <View style={styles.promoTagRow}>
                  <Icon size={13} color="#FFF4E0" />
                  <Text style={styles.promoTag}>{card.tag}</Text>
                </View>
                <Text style={styles.promoTitle}>{card.title}</Text>
                <View style={styles.promoCta}>
                  <Text style={styles.promoCtaText}>{isBn ? 'কেনাকাটা করুন' : 'Shop now'}</Text>
                  <ArrowRight size={12} color="#FFFFFF" />
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 3. FREQUENTLY SEARCHED CHIPS (Live from Settings) */}
        {frequentlySearched.length > 0 ? (
          <View style={styles.freqWrap}>
            <Text style={styles.freqLabel}>{isBn ? 'সবচেয়ে বেশি খোঁজা হচ্ছে' : 'FREQUENTLY SEARCHED'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {frequentlySearched.slice(0, 14).map((term, i) => {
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
          </View>
        ) : null}

        {/* 4. SHOP BY CATEGORY (Visual Horizontal Cards) */}
        {categories.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? 'ক্যাটাগরি অনুযায়ী' : 'Browse by Category'}
              title={isBn ? 'শপ বাই ক্যাটাগরি' : 'Shop by Category'}
              actionLabel={isBn ? 'সব দেখুন' : 'All'}
              onActionPress={() => router.push('/(tabs)/shop')}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {categories.slice(0, 12).map((cat: any) => {
                const img = cat.imageUrl ? optimizeCloudinaryUrl(cat.imageUrl, 320) : '';
                const name = isBn ? cat.nameBn || cat.nameEn || cat.name : cat.nameEn || cat.name;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => router.push({ pathname: '/(tabs)/shop', params: { category: cat.slug || cat.id } })}
                    style={styles.catCard}
                  >
                    {img ? (
                      <Image source={{ uri: img }} style={styles.catImg} contentFit="cover" />
                    ) : (
                      <View style={[styles.catImg, styles.catFallback]}>
                        <Sparkles size={20} color={STOREFRONT_COLORS.plum} />
                      </View>
                    )}
                    <Text numberOfLines={2} style={styles.catName}>
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 5. SHOP THE EDIT (Live from Settings homepageEdits) */}
        {homepageEdits.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? 'কিউরেটেড এডিট' : 'Curated Spotlight'}
              title={isBn ? 'শপ দ্য এডিট' : 'Shop The Edit'}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {homepageEdits.slice(0, 8).map((ed: any, idx: number) => {
                const title = isBn ? ed.titleBn || ed.titleEn || ed.title : ed.titleEn || ed.title;
                const img = ed.imageUrl ? optimizeCloudinaryUrl(ed.imageUrl, 520) : '';
                return (
                  <Pressable
                    key={ed.id || idx}
                    onPress={() => navigateInternalLink(ed.href || ed.linkUrl)}
                    style={styles.editCard}
                  >
                    {img ? (
                      <Image source={{ uri: img }} style={styles.editImg} contentFit="cover" />
                    ) : null}
                    <View style={styles.editBody}>
                      <Text numberOfLines={2} style={styles.editTitle}>
                        {title || 'Blooming Edit'}
                      </Text>
                      <Text style={styles.editLink}>{isBn ? 'কালেকশন দেখুন →' : 'Explore Edit →'}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 6. TOP BRANDS ROW (Live from /api/products/top-brands) */}
        {topBrands.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? 'বিশ্বস্ত ব্র্যান্ডসমূহ' : 'Authentic Brands'}
              title={isBn ? 'টপ ব্র্যান্ডস' : 'Top Brands'}
              locale={locale}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {topBrands.slice(0, 12).map((b: any, i: number) => {
                const name = typeof b === 'string' ? b : isBn ? b.nameBn || b.nameEn || b.name : b.nameEn || b.name || b.brand;
                const logo = typeof b === 'object' && b.logoUrl ? normalizeMediaUrl(b.logoUrl) : '';
                if (!name) return null;
                return (
                  <Pressable
                    key={b.id || name || i}
                    onPress={() => router.push({ pathname: '/(tabs)/shop', params: { q: name } })}
                    style={styles.brandPillCard}
                  >
                    {logo ? (
                      <Image source={{ uri: logo }} style={styles.brandLogo} contentFit="contain" />
                    ) : null}
                    <Text style={styles.brandPillText} numberOfLines={1}>
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 7. LIVE FLASH DEALS CAROUSEL */}
        {flashCampaigns.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.flashBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Zap size={18} color={STOREFRONT_COLORS.goldInk} />
                <Text style={[styles.flashTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
                  {isBn ? 'ফ্ল্যাশ ডিলস — সীমিত সময়ের অফার' : 'Flash Deals — Limited Time'}
                </Text>
              </View>
              <BadgePill label="LIVE" tone="magenta" />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {(flashCampaigns[0]?.products || []).slice(0, 10).map((p: ProductItem) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 8. FEATURED · BEST RATED · TOP TRENDING RAILS */}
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
          ) : null,
        )}

        {/* 9. PRODUCT-LINKED TRUST BADGES */}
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
                  <Text style={styles.trustName}>{isBn ? b.nameBn || b.nameEn : b.nameEn}</Text>
                  <Text style={styles.trustCount}>
                    {b.productCount || 0} {isBn ? 'টি পণ্য' : 'products'}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 10. CUSTOMER TESTIMONIALS AUTO-SLIDING CAROUSEL (Matches Web HomeTestimonials) */}
        {testimonials.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              eyebrow={isBn ? 'আমাদের কাস্টমাররা বলছেন' : 'Loved by Our Customers'}
              title={isBn ? 'কাস্টমার রিভিউ' : 'Verified Customer Stories'}
              locale={locale}
            />
            <FlatList
              ref={testimonialRef}
              data={testimonials}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(_, idx) => String(idx)}
              contentContainerStyle={{ paddingHorizontal: 16 }}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / (SCREEN_WIDTH - 32));
                if (idx >= 0 && idx < testimonials.length) setTestiIdx(idx);
              }}
              renderItem={({ item: t }) => {
                const quote = isBn ? t.quoteBn || t.quote || t.quoteEn : t.quoteEn || t.quote || t.quoteBn;
                const rating = Math.min(5, Math.max(1, Number(t.rating || 5)));
                return (
                  <View style={[styles.testiCard, { width: SCREEN_WIDTH - 32 }]}>
                    <View style={styles.starsRow}>
                      {Array.from({ length: rating }).map((_, s) => (
                        <Star key={s} size={14} color={STOREFRONT_COLORS.goldInk} fill={STOREFRONT_COLORS.gold} />
                      ))}
                      <BadgePill label={isBn ? 'ভেরিফায়েড ক্রেতা' : 'Verified Buyer'} tone="success" />
                    </View>
                    <Text
                      style={[
                        styles.testiQuote,
                        { lineHeight: getLineHeight(locale, 14) },
                      ]}
                    >
                      “{quote}”
                    </Text>
                    <Text style={styles.testiAuthor}>— {t.name || 'Blooming Buy Customer'}</Text>
                  </View>
                );
              }}
            />
            {testimonials.length > 1 ? (
              <View style={styles.heroDots}>
                {testimonials.map((_, i) => (
                  <View key={i} style={[styles.dot, i === testiIdx && styles.dotActive]} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 11. BLOOMING BLOG AUTO-SLIDING CAROUSEL (With Fixed HTTPS Covers!) */}
        <HomeBlogCarousel posts={blogPosts} />

        {/* 12. LUXURY STOREFRONT CONCIERGE FOOTER */}
        <View style={styles.conciergeBox}>
          <Image source={BRAND_LOGO} style={{ width: 130, height: 36 }} contentFit="contain" />
          <Text style={styles.conciergeSub}>
            {isBn
              ? '১০০% অরিজিনাল বিউটি ও লাইফস্টাইল · সারাদেশে ক্যাশ অন ডেলিভারি'
              : '100% Authentic Beauty & Lifestyle · Nationwide Cash on Delivery'}
          </Text>
          <View style={styles.conciergeBtns}>
            <Pressable onPress={() => router.push('/track')} style={styles.conciergePill}>
              <Truck size={15} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.conciergeBtnText}>{isBn ? 'অর্ডার ট্র্যাক' : 'Track Order'}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/chat')} style={[styles.conciergePill, styles.conciergePillPrimary]}>
              <MessageCircle size={15} color="#FFFFFF" />
              <Text style={[styles.conciergeBtnText, { color: '#FFFFFF' }]}>{isBn ? 'লাইভ চ্যাট' : 'Live Support'}</Text>
            </Pressable>
          </View>
        </View>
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
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  searchPlaceholder: { fontSize: 13.5, color: STOREFRONT_COLORS.textMuted, flex: 1 },
  heroWrap: { paddingHorizontal: 12, marginBottom: 10 },
  heroCard: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    position: 'relative',
  },
  heroOverlayBtn: {
    position: 'absolute',
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  heroOverlayText: { fontSize: 11, fontWeight: '700' },
  heroDots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: STOREFRONT_COLORS.borderStrong },
  dotActive: { width: 22, backgroundColor: STOREFRONT_COLORS.plum },
  promoRow: { paddingHorizontal: 16, paddingVertical: 8, gap: 10 },
  promoCard: {
    width: 196,
    borderRadius: RADIUS.xl,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
    gap: 4,
  },
  promoGlow: {
    position: 'absolute',
    right: -24,
    top: -24,
    width: 90,
    height: 90,
    borderRadius: 45,
    opacity: 0.35,
  },
  promoTagRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  promoTag: { fontSize: 11, fontWeight: '700', color: '#FFF4E0' },
  promoTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  promoCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  promoCtaText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  freqWrap: { marginTop: 8, gap: 6 },
  freqLabel: {
    paddingHorizontal: 16,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    color: STOREFRONT_COLORS.textMuted,
  },
  chipsRow: { paddingHorizontal: 16, gap: 8 },
  searchChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  searchChipText: { fontSize: 12.5, fontWeight: '600', color: STOREFRONT_COLORS.plum },
  section: { marginTop: 20 },
  hRail: { paddingHorizontal: 16, gap: 12 },
  catCard: {
    width: 92,
    alignItems: 'center',
    gap: 6,
  },
  catImg: {
    width: 76,
    height: 76,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  catFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.goldTint },
  catName: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum, textAlign: 'center' },
  editCard: {
    width: 210,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  editImg: { width: '100%', height: 116, backgroundColor: STOREFRONT_COLORS.surfaceSubtle },
  editBody: { padding: 12, gap: 4 },
  editTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  editLink: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  brandPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  brandLogo: { width: 26, height: 26, borderRadius: 6 },
  brandPillText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  flashBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  flashTitle: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  trustCard: {
    width: 156,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    gap: 6,
  },
  trustName: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  trustCount: { fontSize: 11.5, color: STOREFRONT_COLORS.textSecondary },
  testiCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  testiQuote: { fontSize: 13.5, color: STOREFRONT_COLORS.textPrimary, fontStyle: 'italic' },
  testiAuthor: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  conciergeBox: {
    margin: 16,
    marginTop: 8,
    marginBottom: 32,
    padding: 20,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    gap: 8,
  },
  conciergeSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center' },
  conciergeBtns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  conciergePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  conciergePillPrimary: { backgroundColor: STOREFRONT_COLORS.plum },
  conciergeBtnText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
