import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Flame, Globe, ShoppingBag, Sparkles, Zap } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storeHttpClient } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import ButterflyBackdrop from '../../src/components/ButterflyBackdrop';

function useCountdownText(endsAt?: string | null) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return '';
  const diff = Math.max(0, new Date(endsAt).getTime() - tick);
  if (diff <= 0) return '';
  const sec = Math.floor(diff / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d > 0 ? `${d}d ` : ''}${pad(h)}h : ${pad(m)}m : ${pad(s)}s`;
}

export default function MobileAdsPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { locale, setLocale, cart, addToCart } = useStoreApp();
  const isBn = locale === 'bn';

  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<any>(null);
  const [flashSale, setFlashSale] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [flashOnly, setFlashOnly] = useState(false);

  useEffect(() => {
    let active = true;
    storeHttpClient
      .get(`/ads-pages/${encodeURIComponent(String(slug || ''))}`)
      .then((res) => {
        if (!active) return;
        setPage(res.data?.adsPage || null);
        setFlashSale(res.data?.flashSale || null);
        setProducts(res.data?.products || []);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [slug]);

  const countdownText = useCountdownText(flashSale?.isLive ? flashSale.endsAt : null);
  const bagCount = cart.reduce((s, l) => s + l.qty, 0);
  const bagTotal = cart.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const hasFlashItems = products.some((p) => Boolean(p.flashSale));
  const shownProducts = flashOnly ? products.filter((p) => Boolean(p.flashSale)) : products;

  const quickAdd = (p: any, goCheckout: boolean) => {
    const pPrice = Number(p.price || 0);
    addToCart(
      {
        id: p.id,
        title: (isBn && p.titleBn) || p.titleEn,
        titleEn: p.titleEn,
        titleBn: p.titleBn || p.titleEn,
        primaryImage: p.image || null,
        retailPrice: pPrice,
        stock: p.stock || 50,
        moq: 1,
        pricing: { retail: { price: pPrice }, wholesale: null },
      } as any,
      1,
      p.defaultVariantId || null,
    );
    if (goCheckout) router.push('/checkout');
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={STOREFRONT_COLORS.plum} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ButterflyBackdrop />
      {flashSale?.isLive && countdownText ? (
        <View style={styles.flashRibbon}>
          <Zap size={14} color="#FDE047" />
          <Text style={styles.flashRibbonTxt} numberOfLines={1}>
            {flashSale.name} · {countdownText}
          </Text>
        </View>
      ) : null}

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}><ArrowLeft size={22} color="#FFFFFF" /></Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {(isBn && page?.titleBn) || page?.titleEn || 'Campaign Deals'}
        </Text>
        <Pressable onPress={() => setLocale(isBn ? 'en' : 'bn')} style={styles.langPill}>
          <Globe size={13} color="#4B004B" />
          <Text style={styles.langPillTxt}>{isBn ? 'English' : 'বাংলা'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Colorful Campaign Hero */}
        <View style={styles.heroBanner}>
          <View style={styles.heroPill}>
            <Sparkles size={12} color="#FDE047" />
            <Text style={styles.heroPillTxt}>
              {flashSale ? (isBn ? '⚡ ফ্ল্যাশ ক্যাম্পেইন' : '⚡ Flash Campaign') : (isBn ? 'বিশেষ ক্যাম্পেইন অফার' : 'Curated Deals')}
            </Text>
          </View>
          <Text style={styles.heroTitle}>{(isBn && page?.titleBn) || page?.titleEn}</Text>
          {(isBn ? page?.subtitleBn || page?.subtitleEn : page?.subtitleEn) ? (
            <Text style={styles.heroSub}>{isBn ? page?.subtitleBn || page?.subtitleEn : page?.subtitleEn}</Text>
          ) : null}
          {page?.bannerUrl ? <Image source={{ uri: page.bannerUrl }} style={styles.banner} resizeMode="contain" /> : null}
        </View>

        {hasFlashItems ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setFlashOnly(false)}
              style={[styles.filterPill, !flashOnly && styles.filterPillActive]}
            >
              <Text style={[styles.filterTxt, !flashOnly && styles.filterTxtActive]}>
                {isBn ? `সব পণ্য (${products.length})` : `All Deals (${products.length})`}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFlashOnly(true)}
              style={[styles.filterPill, flashOnly && styles.filterPillFlash]}
            >
              <Zap size={12} color={flashOnly ? '#FFFFFF' : '#E11D48'} />
              <Text style={[styles.filterTxt, flashOnly && styles.filterTxtActive]}>
                {isBn ? 'শুধু ফ্ল্যাশ ডিল' : 'Flash Deals Only'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.grid}>
          {shownProducts.map((p) => {
            const disc = p.compareAt && p.compareAt > p.price
              ? Math.round(((p.compareAt - p.price) / p.compareAt) * 100)
              : p.flashSale?.discountPct || 0;
            return (
              <View key={p.id} style={styles.card}>
                <Pressable
                  onPress={() => router.push(p.landingPageSlug ? `/lp/${p.landingPageSlug}` : `/product/${p.id}`)}
                  style={{ position: 'relative' }}
                >
                  {p.image ? <Image source={{ uri: p.image }} style={styles.img} resizeMode="contain" /> : <View style={styles.img} />}
                  {p.flashSale ? (
                    <View style={styles.flashBadge}>
                      <Flame size={10} color="#FFFFFF" />
                      <Text style={styles.flashBadgeTxt}>FLASH</Text>
                    </View>
                  ) : null}
                  {disc > 0 ? (
                    <View style={styles.discBadge}>
                      <Text style={styles.discBadgeTxt}>-{disc}%</Text>
                    </View>
                  ) : null}
                </Pressable>

                <View style={{ padding: 10, gap: 6, flex: 1 }}>
                  <Text style={styles.pTitle} numberOfLines={2}>{(isBn && p.titleBn) || p.titleEn}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                    <Text style={styles.price}>{formatBdt(p.price, locale)}</Text>
                    {p.compareAt && p.compareAt > p.price ? (
                      <Text style={styles.compare}>{formatBdt(p.compareAt, locale)}</Text>
                    ) : null}
                  </View>
                  <View style={styles.btnRow}>
                    <Pressable onPress={() => quickAdd(p, true)} style={styles.buyBtn}>
                      <Text style={styles.buyBtnTxt}>{isBn ? 'কিনুন' : 'Buy Now'}</Text>
                    </Pressable>
                    <Pressable onPress={() => quickAdd(p, false)} style={styles.bagBtn}>
                      <ShoppingBag size={14} color="#4B004B" />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {bagCount > 0 ? (
        <Pressable onPress={() => router.push('/checkout')} style={styles.bottomBar}>
          <View>
            <Text style={styles.bottomCount}>{isBn ? `ব্যাগে ${bagCount}টি পণ্য` : `${bagCount} items in bag`}</Text>
            <Text style={styles.bottomTotal}>{formatBdt(bagTotal, locale)}</Text>
          </View>
          <View style={styles.bottomCta}>
            <Text style={styles.bottomCtaTxt}>{isBn ? 'চেকআউট করুন →' : 'Checkout →'}</Text>
          </View>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF6FA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF6FA' },
  flashRibbon: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#E11D48', paddingVertical: 7, paddingHorizontal: 12 },
  flashRibbonTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#4B004B' },
  headerTitle: { flex: 1, fontSize: 15.5, fontWeight: '800', color: '#FFFFFF' },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  langPillTxt: { fontSize: 11.5, fontWeight: '800', color: '#4B004B' },
  scroll: { padding: 14, gap: 14, paddingBottom: 92 },
  heroBanner: { backgroundColor: '#6B0F5A', borderRadius: RADIUS.xl, padding: 18, gap: 8, elevation: 4 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  heroPillTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', lineHeight: 28 },
  heroSub: { fontSize: 13, color: '#FCE7F3', lineHeight: 19 },
  banner: { width: '100%', height: 150, borderRadius: RADIUS.lg, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  filterPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6D6C0' },
  filterPillActive: { backgroundColor: '#4B004B', borderColor: '#4B004B' },
  filterPillFlash: { backgroundColor: '#E11D48', borderColor: '#E11D48' },
  filterTxt: { fontSize: 12, fontWeight: '800', color: '#4B004B' },
  filterTxtActive: { color: '#FFFFFF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  card: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#F3D4E4', overflow: 'hidden', elevation: 2 },
  img: { width: '100%', aspectRatio: 1, backgroundColor: '#FAF8F4' },
  flashBadge: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#E11D48', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  flashBadgeTxt: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '900' },
  discBadge: { position: 'absolute', top: 8, right: 8, backgroundColor: '#4B004B', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  discBadgeTxt: { color: '#FDE68A', fontSize: 10, fontWeight: '900' },
  pTitle: { fontSize: 12.5, fontWeight: '800', color: '#1E1326', lineHeight: 17 },
  price: { fontSize: 15.5, fontWeight: '900', color: '#C8237D' },
  compare: { fontSize: 11, color: '#9A8CA6', textDecorationLine: 'line-through' },
  btnRow: { flexDirection: 'row', gap: 6, marginTop: 'auto', paddingTop: 4 },
  buyBtn: { flex: 1, backgroundColor: '#4B004B', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  buyBtnTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  bagBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#FAF0FF', borderWidth: 1, borderColor: '#E2C6EE', alignItems: 'center', justifyContent: 'center' },
  bottomBar: { position: 'absolute', left: 12, right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#4B004B', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, elevation: 6 },
  bottomCount: { color: '#FDE68A', fontSize: 11, fontWeight: '700' },
  bottomTotal: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  bottomCta: { backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12 },
  bottomCtaTxt: { color: '#4B004B', fontSize: 13, fontWeight: '900' },
});
