import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storeHttpClient } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function MobileAdsPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';

  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    storeHttpClient
      .get(`/ads-pages/${encodeURIComponent(String(slug || ''))}`)
      .then((res) => {
        if (!active) return;
        setPage(res.data?.adsPage || null);
        setProducts(res.data?.products || []);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [slug]);

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={STOREFRONT_COLORS.plum} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}><ArrowLeft size={22} color={STOREFRONT_COLORS.plum} /></Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{(isBn && page?.titleBn) || page?.titleEn || 'Campaign Deals'}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {page?.bannerUrl ? <Image source={{ uri: page.bannerUrl }} style={styles.banner} /> : null}
        <View style={styles.grid}>
          {products.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => router.push(`/product/${p.id}`)}
              style={styles.card}
            >
              {p.image ? <Image source={{ uri: p.image }} style={styles.img} /> : <View style={styles.img} />}
              <View style={{ padding: 10 }}>
                <Text style={styles.pTitle} numberOfLines={2}>{(isBn && p.titleBn) || p.titleEn}</Text>
                <Text style={styles.price}>{formatBdt(p.price)}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.ivory },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.ivory },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: '#E9DEC7' },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  scroll: { padding: 14, gap: 12, paddingBottom: 36 },
  banner: { width: '100%', height: 160, borderRadius: RADIUS.lg, backgroundColor: '#F5EEDF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  card: { width: '48%', backgroundColor: '#FFF', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#E9DEC7', overflow: 'hidden' },
  img: { width: '100%', aspectRatio: 1, backgroundColor: '#F5EEDF' },
  pTitle: { fontSize: 13, fontWeight: '700', color: '#1E1326' },
  price: { marginTop: 6, fontSize: 15, fontWeight: '900', color: STOREFRONT_COLORS.plum },
});
