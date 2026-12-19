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
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Play, Search } from 'lucide-react-native';
import { optimizeCloudinaryUrl, type BlogPostSummary } from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function BlogHubScreen() {
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const groupsQ = useQuery({
    queryKey: ['blog-groups', locale],
    queryFn: () => storefrontApi.blogGroups(locale),
  });

  const postsQ = useQuery({
    queryKey: ['blog-posts', locale, search, selectedGroup, pinnedOnly],
    queryFn: () =>
      storefrontApi.blogPosts({
        lang: locale,
        limit: 24,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(selectedGroup ? { group: selectedGroup } : {}),
        ...(pinnedOnly ? { pinned: 1 } : {}),
      }),
  });

  const groups = groupsQ.data?.groups || [];
  const posts: BlogPostSummary[] = postsQ.data?.posts || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{isBn ? 'ব্লুমিং বাই এডিটোরিয়াল' : 'Blooming Buy Editorial'}</Text>
        <Text style={[styles.heading, { fontFamily: getFontFamily(locale, 'heading') }]}>
          {isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
        </Text>
      </View>

      <View style={styles.searchWrap}>
        <Search size={18} color={STOREFRONT_COLORS.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={isBn ? 'ব্লগ পোস্ট খুঁজুন…' : 'Search stories & guides…'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
        />
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Pressable
            onPress={() => {
              setSelectedGroup('');
              setPinnedOnly(false);
            }}
            style={[styles.chip, !selectedGroup && !pinnedOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, !selectedGroup && !pinnedOnly && styles.chipTextActive]}>
              {isBn ? 'সব পোস্ট' : 'All'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setPinnedOnly((v) => !v);
              setSelectedGroup('');
            }}
            style={[styles.chip, pinnedOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, pinnedOnly && styles.chipTextActive]}>
              {isBn ? 'পিন করা' : 'Pinned'}
            </Text>
          </Pressable>
          {groups.map((g) => {
            const active = selectedGroup === g.slug;
            return (
              <Pressable
                key={g.id}
                onPress={() => {
                  setSelectedGroup(active ? '' : g.slug);
                  setPinnedOnly(false);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{g.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {postsQ.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <BookOpen size={36} color={STOREFRONT_COLORS.goldInk} />
              <Text style={styles.empty}>
                {isBn ? 'এখনও কোনো ব্লগ পোস্ট নেই।' : 'No published blog posts yet.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/blog/${item.slug}`)} style={styles.card}>
              <View style={styles.coverBox}>
                {item.coverImageUrl ? (
                  <Image
                    source={{ uri: optimizeCloudinaryUrl(item.coverImageUrl, 760) }}
                    style={styles.coverImg}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.coverFallback}>
                    <BookOpen size={28} color={STOREFRONT_COLORS.goldInk} />
                  </View>
                )}
                <View style={styles.badges}>
                  {item.isPinned ? <BadgePill label={isBn ? 'পিন করা' : 'Pinned'} tone="gold" /> : null}
                  {item.groups?.[0] ? <BadgePill label={item.groups[0].name} tone="plum" /> : null}
                </View>
                {(item.videoCount ?? 0) > 0 ? (
                  <View style={styles.videoTag}>
                    <Play size={11} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.videoText}>{isBn ? 'ভিডিও' : 'Video'}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.body}>
                <Text
                  style={[
                    styles.title,
                    { fontFamily: getFontFamily(locale, 'heading'), lineHeight: getLineHeight(locale, 17) },
                  ]}
                >
                  {item.title}
                </Text>
                {item.excerpt ? (
                  <Text numberOfLines={2} style={[styles.excerpt, { lineHeight: getLineHeight(locale, 13) }]}>
                    {item.excerpt}
                  </Text>
                ) : null}
                <Text style={styles.meta}>
                  {item.readingTimeMin} {isBn ? 'মিনিট পড়া' : 'min read'}
                  {(item.productCount ?? 0) > 0
                    ? ` · ${item.productCount} ${isBn ? 'সংযুক্ত পণ্য' : 'linked products'}`
                    : ''}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', color: STOREFRONT_COLORS.goldInk },
  heading: { fontSize: 26, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  searchWrap: {
    marginHorizontal: 16,
    marginTop: 6,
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
  input: { flex: 1, fontSize: 14, color: STOREFRONT_COLORS.textPrimary },
  filterRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  chipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  chipTextActive: { color: '#FFFFFF' },
  list: { paddingHorizontal: 16, paddingBottom: 28, gap: 14 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  coverBox: { aspectRatio: 16 / 9, backgroundColor: STOREFRONT_COLORS.surfaceSubtle, position: 'relative' },
  coverImg: { width: '100%', height: '100%' },
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  badges: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 6 },
  videoTag: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(75,0,75,0.9)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  videoText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  body: { padding: 15, gap: 6 },
  title: { fontSize: 17, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  excerpt: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary },
  meta: { fontSize: 11, fontWeight: '600', color: STOREFRONT_COLORS.goldInk, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  empty: { fontSize: 14, color: STOREFRONT_COLORS.textMuted },
});
