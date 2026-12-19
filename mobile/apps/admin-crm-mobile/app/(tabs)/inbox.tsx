import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, DollarSign, Eye, EyeOff, Send, XCircle } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

type Segment = 'chat' | 'tickets' | 'returns' | 'blog';

export default function AdminInboxScreen() {
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [segment, setSegment] = useState<Segment>('chat');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [refundTarget, setRefundTarget] = useState<Record<string, any> | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [reauthOtp, setReauthOtp] = useState('');

  const chatsQuery = useQuery({ queryKey: ['admin-chats'], queryFn: () => adminSdk.chatSessions(), enabled: segment === 'chat' });
  const ticketsQuery = useQuery({ queryKey: ['admin-tickets'], queryFn: () => adminSdk.tickets(), enabled: segment === 'tickets' });
  const returnsQuery = useQuery({ queryKey: ['admin-returns'], queryFn: () => adminSdk.returns(), enabled: segment === 'returns' });
  const blogCommentsQuery = useQuery({
    queryKey: ['admin-blog-comments'],
    queryFn: () => adminSdk.blogComments({ limit: 40 }),
    enabled: segment === 'blog',
  });

  const chatReplyMut = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      await adminSdk.chatClaim(id).catch(() => {});
      return adminSdk.replyChat(id, content);
    },
    onSuccess: (_, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }));
      Alert.alert('Sent', 'Live chat message delivered.');
      void qc.invalidateQueries({ queryKey: ['admin-chats'] });
    },
    onError: (err: any) => Alert.alert('Send Failed', err?.response?.data?.error || err?.message),
  });

  const ticketReplyMut = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) => adminSdk.replyTicket(id, message),
    onSuccess: (_, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }));
      Alert.alert('Reply Sent', 'Ticket reply sent to customer.');
      void qc.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
    onError: (err: any) => Alert.alert('Ticket Reply Failed', err?.response?.data?.error || err?.message),
  });

  const returnStatusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => adminSdk.updateReturn(id, { status }),
    onSuccess: () => {
      Alert.alert('Return Updated');
      void qc.invalidateQueries({ queryKey: ['admin-returns'] });
    },
    onError: (err: any) => Alert.alert('Update Failed', err?.response?.data?.error || err?.message),
  });

  const refundMut = useMutation({
    mutationFn: async () => {
      if (!refundTarget) return;
      let reauthToken: string | undefined;
      if (reauthOtp.trim().length >= 6) {
        const ra = await adminSdk.reauth(reauthOtp.trim());
        reauthToken = ra?.reauthToken || ra?.token;
      }
      return adminSdk.refundReturn(
        String(refundTarget.id),
        {
          amount: Number(refundAmount) || Number(refundTarget.refundAmount || refundTarget.order?.total || 0),
          method: 'manual_refund',
        },
        reauthToken,
      );
    },
    onSuccess: () => {
      setRefundTarget(null);
      setReauthOtp('');
      Alert.alert('Refund Processed', 'Return marked refunded and logged in audit trail.');
      void qc.invalidateQueries({ queryKey: ['admin-returns'] });
    },
    onError: (err: any) => Alert.alert('Refund Failed', err?.response?.data?.error || err?.message),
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
    chatsQuery.isRefetching || ticketsQuery.isRefetching || returnsQuery.isRefetching || blogCommentsQuery.isRefetching;

  const onRefresh = () => {
    if (segment === 'chat') void chatsQuery.refetch();
    if (segment === 'tickets') void ticketsQuery.refetch();
    if (segment === 'returns') void returnsQuery.refetch();
    if (segment === 'blog') void blogCommentsQuery.refetch();
  };

  const canRefund = hasAdminPermission(admin?.role, 'returns', 'refund');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Unified Inbox & Returns</Text>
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
            No open items in this channel.
          </Text>
        }
        renderItem={({ item }) => {
          const id = String(item.id);
          const draft = replyDrafts[id] || '';
          const canInlineReply = segment === 'chat' || segment === 'tickets' || segment === 'blog';
          const isHidden = String(item.status || '').toLowerCase() === 'hidden';

          return (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                  {item.customerName ||
                    item.authorName ||
                    item.user?.name ||
                    item.subject ||
                    (item.order?.orderNumber ? `Return #${item.order.orderNumber}` : `#${id}`)}
                </Text>
                <BadgePill label={String(item.status || segment).toUpperCase()} tone={isHidden ? 'gold' : 'plum'} />
              </View>

              <Text style={[styles.body, { color: palette.textSecondary }]}>
                {item.lastMessage || item.body || item.reason || item.description || 'Tap to process.'}
              </Text>

              {segment === 'returns' ? (
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => returnStatusMut.mutate({ id, status: 'approved' })}
                    style={[styles.miniPill, { backgroundColor: palette.successSoft }]}
                  >
                    <CheckCircle2 size={14} color={palette.success} />
                    <Text style={{ color: palette.success, fontSize: 12, fontWeight: '700' }}>Approve</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => returnStatusMut.mutate({ id, status: 'rejected' })}
                    style={[styles.miniPill, { backgroundColor: palette.dangerSoft }]}
                  >
                    <XCircle size={14} color={palette.danger} />
                    <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '700' }}>Reject</Text>
                  </Pressable>
                  {canRefund ? (
                    <Pressable
                      onPress={() => {
                        setRefundTarget(item);
                        setRefundAmount(String(item.refundAmount || item.order?.total || ''));
                      }}
                      style={[styles.miniPill, { backgroundColor: palette.goldTint }]}
                    >
                      <DollarSign size={14} color={palette.plum} />
                      <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '700' }}>Process Refund</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {segment === 'blog' && (
                <View style={styles.blogMetaRow}>
                  <Text style={[styles.metaSmall, { color: palette.textMuted }]} numberOfLines={1}>
                    Post: {item.post?.titleEn || item.postTitle || 'Blooming Blog'}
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
                      segment === 'blog'
                        ? 'Reply officially as Blooming Buy…'
                        : segment === 'tickets'
                        ? 'Reply to support ticket…'
                        : 'Write live chat reply…'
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
                      else if (segment === 'tickets') ticketReplyMut.mutate({ id, message: draft.trim() });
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

      {/* Step-Up Refund Modal */}
      <Modal visible={Boolean(refundTarget)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>Process Refund</Text>
            <TextInput
              value={refundAmount}
              onChangeText={setRefundAmount}
              keyboardType="decimal-pad"
              placeholder="Refund Amount (BDT)"
              placeholderTextColor={palette.textMuted}
              style={[styles.replyInput, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <TextInput
              value={reauthOtp}
              onChangeText={setReauthOtp}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="6-digit 2FA Code (if required for step-up)"
              placeholderTextColor={palette.textMuted}
              style={[styles.replyInput, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <LuxuryButton label="Confirm Refund" loading={refundMut.isPending} onPress={() => refundMut.mutate()} />
            <LuxuryButton label="Cancel" variant="outline" onPress={() => setRefundTarget(null)} />
          </View>
        </View>
      </Modal>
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
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  blogMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  metaSmall: { fontSize: 11, flex: 1 },
  hideBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8 },
  replyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  replyInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(20,10,24,0.72)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
});
