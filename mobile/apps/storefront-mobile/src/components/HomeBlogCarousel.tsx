import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { BookOpen, Play } from 'lucide-react-native';
import { optimizeCloudinaryUrl, type BlogPostSummary } from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, RADIUS, SectionHeader, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../stores/useStoreApp';

const CARD_WIDTH = Dimensions.get('window').width - 32;

export function HomeBlogCarousel({ posts }: { posts: BlogPostSummary[] }) {
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';
  const listRef = useRef<FlatList<BlogPostSummary>>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (posts.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => {
        const next = (prev + 1) % posts.length;
        listRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [posts.length, paused]);

  if (!posts.length) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        eyebrow={isBn ? 'ব্লুমিং ব্লগ · স্টোরি ও গাইড' : 'Blooming Blog · Stories & Guides'}
        title={isBn ? 'সাম্প্রতিক পোস্ট ও টিউটোরিয়াল' : 'Latest Stories & Product Guides'}
        actionLabel={isBn ? 'সব দেখুন →' : 'View all →'}
        onActionPress={() => router.push('/(tabs)/blog')}
        locale={locale}
      />

      <FlatList
        ref={listRef}
        data={posts}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / CARD_WIDTH);
          if (idx >= 0 && idx < posts.length) setActiveIdx(idx);
        }}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/blog/${item.slug}`)} style={styles.slideCard}>
            <View style={styles.coverBox}>
              {item.coverImageUrl ? (
                <Image
                  source={{ uri: optimizeCloudinaryUrl(item.coverImageUrl, 800) }}
                  style={styles.coverImg}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.coverFallback}>
                  <BookOpen size={34} color={STOREFRONT_COLORS.goldInk} />
                  <Text style={styles.fallbackLabel}>BLOOMING BLOG</Text>
                </View>
              )}

              <View style={styles.badgeTop}>
                {item.isPinned ? <BadgePill label={isBn ? 'পিন করা' : 'Pinned'} tone="gold" /> : null}
                {item.groups?.[0] ? <BadgePill label={item.groups[0].name} tone="plum" /> : null}
              </View>

              {(item.videoCount ?? 0) > 0 ? (
                <View style={styles.videoPill}>
                  <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={styles.videoText}>{isBn ? 'ভিডিও' : 'Video'}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.cardBody}>
              <Text
                numberOfLines={2}
                style={[
                  styles.postTitle,
                  {
                    fontFamily: getFontFamily(locale, 'heading'),
                    lineHeight: getLineHeight(locale, 18),
                  },
                ]}
              >
                {item.title}
              </Text>
              {item.excerpt ? (
                <Text numberOfLines={2} style={[styles.excerpt, { lineHeight: getLineHeight(locale, 13) }]}>
                  {item.excerpt}
                </Text>
              ) : null}
              <Text style={styles.readMore}>
                {isBn ? 'সম্পূর্ণ পোস্ট পড়ুন →' : 'Read Post & Shop Featured Items →'}
              </Text>
            </View>
          </Pressable>
        )}
      />

      {posts.length > 1 ? (
        <View style={styles.dots}>
          {posts.map((p, i) => (
            <View key={p.id} style={[styles.dot, i === activeIdx && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 28,
  },
  slideCard: {
    width: CARD_WIDTH,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  coverBox: {
    aspectRatio: 16 / 9,
    width: '100%',
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    position: 'relative',
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  coverFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fallbackLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: STOREFRONT_COLORS.plum,
  },
  badgeTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    gap: 6,
  },
  videoPill: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(75, 0, 75, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  videoText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  cardBody: {
    padding: 16,
    gap: 6,
  },
  postTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
  excerpt: {
    fontSize: 13,
    color: STOREFRONT_COLORS.textSecondary,
  },
  readMore: {
    fontSize: 13,
    fontWeight: '700',
    color: STOREFRONT_COLORS.cta,
    marginTop: 4,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  dot: {
    height: 8,
    width: 8,
    borderRadius: 4,
    backgroundColor: STOREFRONT_COLORS.borderStrong,
  },
  dotActive: {
    width: 24,
    backgroundColor: STOREFRONT_COLORS.plum,
  },
});
