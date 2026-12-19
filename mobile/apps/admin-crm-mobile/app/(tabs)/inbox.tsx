import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Send } from 'lucide-react-native';
import { BadgePill, RADIUS } from '@bloomingbuy/design-system';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

type Segment = 'chat' | 'tickets' | 'returns' | 'blog';

export default function AdminInboxScreen() {
  const qc = useQueryClient();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [segment, setSegment] = useState<Segment>('chat');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const chatsQuery = useQuery({
    queryKey: ['admin-chats'],
    queryFn: () => adminSdk.chatSessions(),
    enabled: segment === 'chat',
  });
  const ticketsQuery = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => adminSdk.tickets(),
    enabled: segment === 'tickets',
  });
  const returnsQuery = useQuery({
    queryKey: ['admin-returns'],
    queryFn: () => adminSdk.returns(),
    enabled: segment === 'returns',
  });
  const blogCommentsQuery = useQuery({
    queryKey: ['admin-blog-comments'],
    queryFn: () => adminSdk.blogComments({ limit: 40 }),
    enabled: segment === 'blog',
  });

  const chatReplyMut = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) => adminSdk.replyChat(id, content),
    onSuccess: (_, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }));
      Alert.alert('Reply Sent', 'Message delivered to customer live chat.');
      void qc.invalidateQueries({ queryKey: ['admin-chats'] });
    },
    onError: (err: any) => Alert.alert('Send Failed', err?.response?.data?.error || err?.message),
  });

  const blogReplyMut = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => adminSdk.replyBlogComment(id, body),
    onSuccess: (_, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }));
      Alert.alert('Official Reply Posted', 'Replied publicly as Blooming Buy.');
      void qc.invalidateQueries({ queryKey: ['admin-blog-comments'] });
    },
    onError: (err: any) => Alert.alert('Reply Failed', err?.response?.data?.error || err?.message),
  });

  const blogStatusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'visible' | 'hidden' }) =>
      adminSdk.setBlogCommentStatus(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-blog-comments'] }),
  });

  const listData: Array<Record<string, any>> =
    segment === 'chat'
      ? Array.isArray(chatsQuery.data)
        ? chatsQuery.data
        : chatsQuery.data?.sessions || []
      : segment === 'tickets'
      ? Array.isArray(ticketsQuery.data)
        ? ticketsQuery.data
        : ticketsQuery.data?.tickets || []
      : segment === 'returns'
      ? Array.isArray(returnsQuery.data)
        ? returnsQuery.data
        : returnsQuery.data?.returns || []
      : Array.isArray(blogCommentsQuery.data)
      ? blogCommentsQuery.data
      : blogCommentsQuery.data?.comments || [];

  const isRefreshing =
    chatsQuery.isRefetching ||
    ticketsQuery.isRefetching ||
    returnsQuery.isRefetching ||
    blogCommentsQuery.isRefetching;

  const onRefresh = () => {
    if (segment === 'chat') void chatsQuery.refetch();
    if (segment === 'tickets') void ticketsQuery.refetch();
    if (segment === 'returns') void returnsQuery.refetch();
    if (segment === 'blog') void blogCommentsQuery.refetch();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Unified Inbox</Text>
      </View>

      <View style={styles.segmentRow}>
        {(
          [
            ['chat', 'Live Chat'],
            ['tickets', 'Tickets'],
            ['returns', 'Returns'],
            ['blog', 'Blog'],
          ] as const
        ).map(([key, label]) => {
          const active = segment === key;
          return (
            <Pressable
              key={key}
              onPress={() => setSegment(key)}
              style={[
                styles.segBtn,
                {
                  backgroundColor: active ? palette.plumButton : palette.surface,
                  borderColor: active ? palette.plumButton : palette.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item, idx) => String(item.id || idx)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={palette.plum} />}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            Inbox is clear for this channel.
          </Text>
        }
        renderItem={({ item }) => {
          const id = String(item.id);
          const draft = replyDrafts[id] || '';
          const canInlineReply = segment === 'chat' || segment === 'blog';
          const isHidden = String(item.status || '').toLowerCase() === 'hidden';

          return (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                  {item.customerName || item.authorName || item.user?.name || item.subject || `#${id}`}
                </Text>
                <BadgePill label={String(item.status || segment).toUpperCase()} tone={isHidden ? 'gold' : 'plum'} />
              </View>

              <Text style={[styles.body, { color: palette.textSecondary }]}>
                {item.lastMessage || item.body || item.reason || item.description || 'Tap to review details.'}
              </Text>

              {segment === 'blog' && (
                <View style={styles.blogMetaRow}>
                  <Text style={[styles.metaSmall, { color: palette.textMuted }]} numberOfLines={1}>
                    Post: {item.post?.titleEn || item.postTitle || item.postId || 'Blooming Blog'}
                  </Text>
                  <Pressable
                    onPress={() => blogStatusMut.mutate({ id, status: isHidden ? 'visible' : 'hidden' })}
                    style={styles.hideBtn}
                  >
                    {isHidden ? <Eye size={14} color={palette.success} /> : <EyeOff size={14} color={palette.danger} />}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: isHidden ? palette.success : palette.danger }}>
                      {isHidden ? 'Unhide' : 'Hide'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {canInlineReply && (
                <View style={styles.replyRow}>
                  <TextInput
                    value={draft}
                    onChangeText={(txt) => setReplyDrafts((prev) => ({ ...prev, [id]: txt }))}
                    placeholder={
                      segment === 'blog' ? 'Reply officially as Blooming Buy…' : 'Write live chat reply…'
                    }
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.replyInput,
                      { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.canvas },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      if (!draft.trim()) return;
                      if (segment === 'chat') chatReplyMut.mutate({ id, content: draft.trim() });
                      else blogReplyMut.mutate({ id, body: draft.trim() });
                    }}
                    style={[styles.sendBtn, { backgroundColor: palette.plumButton }]}
                  >
                    <Send size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: '800' },
  segmentRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
  },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  body: { fontSize: 13, lineHeight: 19 },
  blogMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  metaSmall: { fontSize: 11, flex: 1 },
  hideBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8 },
  replyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  replyInput: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
});
