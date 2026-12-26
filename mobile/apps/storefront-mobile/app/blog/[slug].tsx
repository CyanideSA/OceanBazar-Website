import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Share2, ShieldCheck, ShoppingBag } from 'lucide-react-native';
import { formatBdt, optimizeCloudinaryUrl } from '@bloomingbuy/shared-core';
import { BadgePill, getFontFamily, getLineHeight, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';

/**
 * Wraps sanitized Blooming Blog HTML inside a Warm Ivory light-theme WebView
 * with automatic 50%-volume default video playback (customer-adjustable anytime).
 */
function buildReaderDocument(html: string, isBn: boolean): string {
  const safeHtml = String(html || '').replace(/http:\/\/res\.cloudinary\.com\//gi, 'https://res.cloudinary.com/');
  return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=2.0" />
<style>
  body { margin: 0; padding: 0; background: #FAF8F4; color: #1F1621; font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 16px; line-height: ${isBn ? '1.85' : '1.75'}; }
  h1,h2,h3,h4 { color: #4B004B; clear: both; }
  a { color: #830283; }
  figure { margin: 16px 0; width: 100% !important; float: none !important; }
  img, video { max-width: 100%; border-radius: 14px; display: block; }
  .bb-media-yt-wrap { position: relative; width: 100%; padding-top: 56.25%; border-radius: 14px; overflow: hidden; background: #140a16; }
  .bb-media-yt-iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  figcaption { font-size: 12px; color: #6C5775; text-align: center; margin-top: 6px; }
  blockquote { border-left: 4px solid #C9A86A; background: #FFFFFF; padding: 12px 14px; border-radius: 0 12px 12px 0; color: #4B004B; }
</style>
</head>
<body>
${safeHtml}
<script>
  (function() {
    var vids = Array.prototype.slice.call(document.querySelectorAll('video'));
    vids.forEach(function(v, idx) {
      v.volume = 0.5;
      v.playsInline = true;
      v.controls = true;
      if (idx === 0) {
        v.muted = false;
        var p = v.play();
        if (p && p.catch) { p.catch(function(){ v.muted = true; v.play().catch(function(){}); }); }
      }
    });
    function sendHeight() {
      var h = Math.max(document.body.scrollHeight, 240);
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(h));
    }
    window.addEventListener('load', sendHeight);
    setTimeout(sendHeight, 600);
    setTimeout(sendHeight, 1800);
  })();
</script>
</body>
</html>`;
}

export default function BlogPostScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { locale, isAuthenticated } = useStoreApp();
  const isBn = locale === 'bn';

  const [webHeight, setWebHeight] = useState(420);
  const [coverRatio, setCoverRatio] = useState<number>(4 / 3);
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);

  const postQ = useQuery({
    queryKey: ['blog-post', slug, locale],
    queryFn: () => storefrontApi.blogPost(String(slug), locale),
    enabled: Boolean(slug),
  });

  const commentsQ = useQuery({
    queryKey: ['blog-comments', slug, isAuthenticated],
    queryFn: () => storefrontApi.blogComments(String(slug)),
    enabled: Boolean(slug),
  });

  const post = postQ.data?.post;
  const comments = commentsQ.data?.comments || [];

  const handleShare = async () => {
    if (!post) return;
    await Share.share({
      title: post.title,
      message: `${post.title}\nhttps://bloomingbuy.shop/${locale}/blog/${post.slug}`,
    });
  };

  const handlePostComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed || !post) return;
    setPosting(true);
    try {
      await storefrontApi.addBlogComment(post.slug, trimmed);
      setCommentText('');
      await commentsQ.refetch();
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Could not post comment');
    } finally {
      setPosting(false);
    }
  };

  if (postQ.isLoading || !post) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.badgeRow}>
          {post.isPinned ? <BadgePill label={isBn ? 'পিন করা' : 'Pinned'} tone="gold" /> : null}
          {(post.groups || []).map((g) => (
            <BadgePill key={g.id} label={g.name} tone="plum" />
          ))}
        </View>

        <Text
          style={[
            styles.title,
            { fontFamily: getFontFamily(locale, 'heading'), lineHeight: getLineHeight(locale, 24) },
          ]}
        >
          {post.title}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.meta}>
            {post.readingTimeMin} {isBn ? 'মিনিট পড়া' : 'min read'}
          </Text>
          <Pressable onPress={handleShare} style={styles.shareBtn}>
            <Share2 size={15} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.shareText}>{isBn ? 'শেয়ার' : 'Share'}</Text>
          </Pressable>
        </View>

        {post.coverImageUrl ? (
          <View style={styles.coverWrap}>
            <Image
              source={{ uri: optimizeCloudinaryUrl(post.coverImageUrl, 960) }}
              style={[styles.coverAuto, { aspectRatio: coverRatio }]}
              contentFit="contain"
              onLoad={(e) => {
                const w = e?.source?.width;
                const h = e?.source?.height;
                if (w && h && w > 0 && h > 0) {
                  setCoverRatio(Math.min(2.2, Math.max(0.55, w / h)));
                }
              }}
            />
          </View>
        ) : null}

        {/* Editorial Body with 50%-Volume Video Autoplay */}
        <View style={[styles.readerBox, { height: webHeight }]}>
          <WebView
            originWhitelist={['*']}
            source={{ html: buildReaderDocument(post.contentHtml || '', isBn) }}
            scrollEnabled={false}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            onMessage={(e) => {
              const next = Number(e.nativeEvent.data);
              if (Number.isFinite(next) && next > 120) setWebHeight(next + 24);
            }}
            style={{ backgroundColor: STOREFRONT_COLORS.canvas }}
          />
        </View>

        {/* Shop This Post — Connected Products */}
        {post.products && post.products.length > 0 ? (
          <View style={styles.shopCard}>
            <View style={styles.rowGap}>
              <ShoppingBag size={18} color={STOREFRONT_COLORS.cta} />
              <Text style={styles.sectionTitle}>
                {isBn ? 'এই পোস্টের পণ্যসমূহ শপিং করুন' : 'Shop This Post'}
              </Text>
            </View>
            {post.products.map((prod) => (
              <Pressable
                key={prod.id}
                onPress={() => router.push(`/product/${prod.id}`)}
                style={styles.prodRow}
              >
                <Image
                  source={{ uri: optimizeCloudinaryUrl(prod.primaryImage, 200) }}
                  style={styles.prodThumb}
                  contentFit="cover"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodTitle} numberOfLines={2}>{prod.title}</Text>
                  <Text style={styles.prodPrice}>{formatBdt(prod.retailPrice, locale)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Customer Comments (Logged-in Comment / Visitor View-Only) */}
        {post.commentsEnabled !== false ? (
          <View style={styles.commentsCard}>
            <View style={styles.rowGap}>
              <MessageSquare size={18} color={STOREFRONT_COLORS.cta} />
              <Text style={styles.sectionTitle}>
                {isBn ? 'কাস্টমার মন্তব্য' : 'Customer Comments'} ({comments.length})
              </Text>
            </View>

            {isAuthenticated ? (
              <View style={styles.composer}>
                <TextInput
                  value={commentText}
                  onChangeText={setCommentText}
                  multiline
                  maxLength={1500}
                  placeholder={isBn ? 'আপনার মতামত বা প্রশ্ন লিখুন…' : 'Write your comment or question…'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.commentInput}
                />
                <LuxuryButton
                  label={isBn ? 'মন্তব্য পোস্ট করুন' : 'Post Comment'}
                  loading={posting}
                  disabled={!commentText.trim()}
                  onPress={handlePostComment}
                  locale={locale}
                />
              </View>
            ) : (
              <View style={styles.viewOnlyBar}>
                <Text style={styles.viewOnlyText}>
                  {isBn
                    ? 'ভিজিটররা সব মন্তব্য পড়তে পারবেন। মন্তব্য করতে সাইন ইন করুন।'
                    : 'Visitors can read all comments. Sign in to join the conversation.'}
                </Text>
                <LuxuryButton
                  label={isBn ? 'সাইন ইন করুন' : 'Sign in to comment'}
                  variant="plum"
                  onPress={() => router.push('/auth')}
                  locale={locale}
                />
              </View>
            )}

            {comments.map((c) => (
              <View key={c.id} style={styles.commentItem}>
                <Text style={styles.commentAuthor}>{c.authorName}</Text>
                <Text style={[styles.commentBody, { lineHeight: getLineHeight(locale, 13) }]}>{c.body}</Text>
                {c.replies?.map((r) => (
                  <View key={r.id} style={styles.replyBox}>
                    <View style={styles.rowGap}>
                      <ShieldCheck size={14} color={STOREFRONT_COLORS.cta} />
                      <Text style={styles.replyAuthor}>{r.authorName || 'Blooming Buy'} · Official</Text>
                    </View>
                    <Text style={styles.commentBody}>{r.body}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { fontSize: 24, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  shareText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  coverWrap: {
    width: '100%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 8,
    overflow: 'hidden',
  },
  coverAuto: { width: '100%', borderRadius: RADIUS.lg },
  readerBox: { width: '100%', overflow: 'hidden' },
  shopCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 10,
  },
  prodThumb: { width: 56, height: 56, borderRadius: RADIUS.sm, backgroundColor: STOREFRONT_COLORS.surface },
  prodTitle: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  prodPrice: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.cta, marginTop: 2 },
  commentsCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 12,
  },
  composer: { gap: 10 },
  commentInput: {
    minHeight: 84,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
    color: STOREFRONT_COLORS.textPrimary,
  },
  viewOnlyBar: {
    borderRadius: RADIUS.lg,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 14,
    gap: 10,
  },
  viewOnlyText: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  commentItem: {
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 12,
    gap: 6,
  },
  commentAuthor: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  commentBody: { fontSize: 13, color: STOREFRONT_COLORS.textPrimary },
  replyBox: {
    marginTop: 6,
    borderLeftWidth: 3,
    borderLeftColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 10,
    borderRadius: RADIUS.sm,
    gap: 4,
  },
  replyAuthor: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
});
