import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { io, type Socket } from 'socket.io-client';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  DollarSign,
  Paperclip,
  RotateCcw,
  Send,
  Truck,
  XCircle,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission } from '@bloomingbuy/shared-core';
import { ADMIN_API_ORIGIN, adminSdk, uploadAdminMediaFile } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import {
  AdminCard,
  FieldInput,
  FieldLabel,
  MiniActionBtn,
  PillTabs,
  SheetModal,
  adminUiStyles,
  formatShortDate,
} from '../../src/components/AdminPrimitives';
import { ReauthModal } from '../../src/components/ReauthModal';

type Segment = 'chat' | 'tickets' | 'returns' | 'alerts';

const CANNED_REPLIES = [
  'Hello! Welcome to Blooming Buy. How can I assist you today?',
  'Your order is being packed and will be dispatched shortly via our courier partner.',
  'All Blooming Buy orders are Cash on Delivery across Bangladesh.',
  'Thank you for reaching out! Please let us know if you need anything else.',
];

export default function AdminInboxScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [segment, setSegment] = useState<Segment>('chat');
  const [chatTab, setChatTab] = useState<'queue' | 'history'>('queue');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatAttachments, setChatAttachments] = useState<string[]>([]);
  const [customerTyping, setCustomerTyping] = useState(false);

  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketDraft, setTicketDraft] = useState('');

  const [activeReturn, setActiveReturn] = useState<Record<string, any> | null>(null);
  const [returnNote, setReturnNote] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('bkash');
  const [refundRef, setRefundRef] = useState('');
  const [reauthOpen, setReauthOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Realtime Socket.IO for Admin Live Chat
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await adminSdk.realtimeToken();
        const token = res?.token;
        if (!token || !alive) return;
        const sock = io(ADMIN_API_ORIGIN, {
          auth: { token },
          transports: ['websocket', 'polling'],
        });
        socketRef.current = sock;
        sock.on('chat:message', () => {
          void qc.invalidateQueries({ queryKey: ['admin-chats'] });
          void qc.invalidateQueries({ queryKey: ['admin-chat-detail'] });
        });
        sock.on('chat:human_requested', () => void qc.invalidateQueries({ queryKey: ['admin-chats'] }));
        sock.on('chat:session_finished', () => void qc.invalidateQueries({ queryKey: ['admin-chats'] }));
        sock.on('chat:customer_typing', (payload: any) => {
          if (String(payload?.sessionId || '') === String(activeChatId || '')) {
            setCustomerTyping(true);
            if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
            typingTimerRef.current = setTimeout(() => setCustomerTyping(false), 3000);
          }
        });
      } catch {
        // fallback to polling
      }
    })();
    return () => {
      alive = false;
      socketRef.current?.disconnect();
    };
  }, [qc, activeChatId]);

  const chatsQ = useQuery({
    queryKey: ['admin-chats', chatTab],
    queryFn: () =>
      chatTab === 'queue' ? adminSdk.chatQueue() : adminSdk.chatSessions({ status: 'finished' }),
    enabled: segment === 'chat',
    refetchInterval: 10_000,
  });

  const chatDetailQ = useQuery({
    queryKey: ['admin-chat-detail', activeChatId],
    queryFn: async () => {
      const data = await adminSdk.chatSession(activeChatId!);
      void adminSdk.chatMarkRead(activeChatId!).catch(() => {});
      return data;
    },
    enabled: Boolean(activeChatId),
    refetchInterval: 6_000,
  });

  const ticketsQ = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => adminSdk.tickets(),
    enabled: segment === 'tickets',
  });

  const ticketDetailQ = useQuery({
    queryKey: ['admin-ticket-detail', activeTicketId],
    queryFn: async () => {
      const data = await adminSdk.ticketDetail(activeTicketId!);
      void adminSdk.markTicketSeen(activeTicketId!).catch(() => {});
      return data;
    },
    enabled: Boolean(activeTicketId),
  });

  const returnsQ = useQuery({
    queryKey: ['admin-returns'],
    queryFn: () => adminSdk.returns(),
    enabled: segment === 'returns',
  });

  const alertsQ = useQuery({
    queryKey: ['admin-inbox-alerts'],
    queryFn: () => adminSdk.notifications({ adminInbox: 1 }),
    enabled: segment === 'alerts',
  });

  const sendChatMut = useMutation({
    mutationFn: async () => {
      if (!activeChatId) return;
      await adminSdk.chatClaim(activeChatId).catch(() => {});
      return adminSdk.replyChat(activeChatId, chatDraft.trim(), chatAttachments);
    },
    onSuccess: () => {
      setChatDraft('');
      setChatAttachments([]);
      void qc.invalidateQueries({ queryKey: ['admin-chat-detail', activeChatId] });
      void qc.invalidateQueries({ queryKey: ['admin-chats'] });
    },
    onError: (e: any) => Alert.alert('Send Failed', e?.response?.data?.error || e?.message),
  });

  const attachChatPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    try {
      const up = await uploadAdminMediaFile(res.assets[0].uri, { folder: 'chat' });
      if (up.url) setChatAttachments((prev) => [...prev, up.url]);
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.message);
    }
  };

  const replyTicketMut = useMutation({
    mutationFn: () => adminSdk.replyTicket(activeTicketId!, ticketDraft.trim()),
    onSuccess: () => {
      setTicketDraft('');
      void qc.invalidateQueries({ queryKey: ['admin-ticket-detail', activeTicketId] });
      void qc.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
    onError: (e: any) => Alert.alert('Reply Failed', e?.response?.data?.error || e?.message),
  });

  const runRmaAction = async (action: string, reauthToken?: string) => {
    if (!activeReturn) return;
    const id = String(activeReturn.id);
    try {
      if (action === 'approve') await adminSdk.approveReturn(id, returnNote);
      else if (action === 'reject') await adminSdk.rejectReturn(id, returnNote);
      else if (action === 'received') await adminSdk.returnReceived(id, returnNote);
      else if (action === 'under-review') await adminSdk.returnUnderReview(id, returnNote);
      else if (action === 'refund-eligible')
        await adminSdk.returnRefundEligible(id, {
          refundAmount: Number(refundAmount) || Number(activeReturn.refundAmount || activeReturn.order?.total || 0),
          note: returnNote,
        });
      else if (action === 'refund-confirm')
        await adminSdk.returnRefundConfirm(
          id,
          {
            amount: Number(refundAmount) || Number(activeReturn.refundAmount || activeReturn.order?.total || 0),
            method: refundMethod,
            reference: refundRef.trim() || undefined,
            notes: returnNote.trim() || undefined,
          },
          reauthToken,
        );
      else if (action === 'close') await adminSdk.returnClose(id, returnNote);
      else if (action === 'courier-steadfast')
        await adminSdk.returnCourier(id, { mode: 'assign', courier: 'steadfast', note: returnNote });
      Alert.alert('Return Updated', `Action "${action}" completed.`);
      setActiveReturn(null);
      setReturnNote('');
      void qc.invalidateQueries({ queryKey: ['admin-returns'] });
    } catch (e: any) {
      Alert.alert('RMA Action Failed', e?.response?.data?.error || e?.message);
    }
  };

  const listData: any[] =
    segment === 'chat'
      ? chatsQ.data?.sessions || []
      : segment === 'tickets'
      ? ticketsQ.data?.tickets || []
      : segment === 'returns'
      ? returnsQ.data?.returns || []
      : alertsQ.data?.notifications || [];

  const isRefreshing = chatsQ.isRefetching || ticketsQ.isRefetching || returnsQ.isRefetching || alertsQ.isRefetching;
  const onRefresh = () => {
    if (segment === 'chat') void chatsQ.refetch();
    if (segment === 'tickets') void ticketsQ.refetch();
    if (segment === 'returns') void returnsQ.refetch();
    if (segment === 'alerts') void alertsQ.refetch();
  };

  const chatSession: any = chatDetailQ.data?.session || chatDetailQ.data || null;
  const ticketDetail: any = ticketDetailQ.data?.ticket || ticketDetailQ.data || null;
  const canRefund = hasAdminPermission(admin?.role, 'returns', 'refund');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Inbox & Operations</Text>
        {segment === 'alerts' ? (
          <MiniActionBtn
            label="Broadcast"
            onPress={() => router.push('/module/notifications')}
            bg={palette.plumButton}
            fg="#FFFFFF"
            icon={<Bell size={13} color="#FFFFFF" />}
          />
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 16, gap: 8, paddingBottom: 6 }}>
        <PillTabs
          palette={palette}
          tabs={[
            { key: 'chat', label: 'Live Chat' },
            { key: 'tickets', label: 'Tickets' },
            { key: 'returns', label: 'Returns' },
            { key: 'alerts', label: 'Alerts' },
          ]}
          value={segment}
          onChange={setSegment}
        />
        {segment === 'chat' ? (
          <PillTabs
            palette={palette}
            tabs={[
              { key: 'queue', label: 'Active Queue' },
              { key: 'history', label: 'Finished History' },
            ]}
            value={chatTab}
            onChange={setChatTab}
          />
        ) : null}
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item, idx) => String(item.id || idx)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={palette.plum} />}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: palette.textSecondary }]}>No items in this inbox view.</Text>
        }
        renderItem={({ item }) => {
          const id = String(item.id);
          return (
            <Pressable
              onPress={() => {
                if (segment === 'chat') setActiveChatId(id);
                else if (segment === 'tickets') setActiveTicketId(id);
                else if (segment === 'returns') {
                  setActiveReturn(item);
                  setRefundAmount(String(item.refundAmount || item.order?.total || ''));
                } else {
                  void adminSdk.markNotificationRead(id).then(() => qc.invalidateQueries({ queryKey: ['admin-inbox-alerts'] }));
                }
              }}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={adminUiStyles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                  {item.customer_name ||
                    item.customerName ||
                    item.title ||
                    item.subject ||
                    item.user?.name ||
                    (item.order?.orderNumber ? `Return #${item.order.orderNumber}` : `#${id}`)}
                </Text>
                <BadgePill label={String(item.status || item.priority || segment).toUpperCase()} tone="plum" />
              </View>
              <Text style={[styles.body, { color: palette.textSecondary }]} numberOfLines={2}>
                {item.customer_issue || item.lastMessage || item.message || item.reason || 'Tap to open full conversation & controls.'}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(item.updatedAt || item.createdAt)}</Text>
            </Pressable>
          );
        }}
      />

      {/* Full Live Chat Thread Modal */}
      <SheetModal
        visible={Boolean(activeChatId)}
        title={chatSession?.customer_name || chatSession?.customerName || `Chat #${activeChatId || ''}`}
        palette={palette}
        onClose={() => setActiveChatId(null)}
      >
        <View style={adminUiStyles.rowWrap}>
          <MiniActionBtn
            label="Claim"
            onPress={() => void adminSdk.chatClaim(activeChatId!).then(() => chatDetailQ.refetch()).catch((e) => Alert.alert('Claim', e?.response?.data?.error || e?.message))}
            bg={palette.goldTint}
            fg={palette.plum}
          />
          <MiniActionBtn
            label="Resolve"
            onPress={() =>
              void adminSdk.chatFinish(activeChatId!).then(() => {
                setActiveChatId(null);
                void qc.invalidateQueries({ queryKey: ['admin-chats'] });
              })
            }
            bg={palette.successSoft}
            fg={palette.success}
            icon={<CheckCheck size={13} color={palette.success} />}
          />
          <MiniActionBtn
            label="Requeue"
            onPress={() =>
              void adminSdk.chatNotResolved(activeChatId!).then(() => {
                setActiveChatId(null);
                void qc.invalidateQueries({ queryKey: ['admin-chats'] });
              })
            }
            bg={palette.warningSoft}
            fg={palette.warning}
            icon={<RotateCcw size={13} color={palette.warning} />}
          />
        </View>

        <View style={{ gap: 8 }}>
          {(chatSession?.messages || []).map((m: any, i: number) => {
            const isAdmin = m.sender === 'agent' || m.sender === 'admin' || m.senderRole === 'admin';
            return (
              <View
                key={String(m.id || i)}
                style={[
                  styles.bubble,
                  {
                    alignSelf: isAdmin ? 'flex-end' : 'flex-start',
                    backgroundColor: isAdmin ? palette.plumButton : palette.surfaceMuted,
                  },
                ]}
              >
                <Text style={{ color: isAdmin ? '#FFFFFF' : palette.textPrimary, fontSize: 13 }}>
                  {m.message || m.content || m.text}
                </Text>
              </View>
            );
          })}
          {customerTyping ? (
            <Text style={{ color: palette.plum, fontSize: 11.5, fontStyle: 'italic' }}>Customer is typing…</Text>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {CANNED_REPLIES.map((txt, i) => (
            <Pressable
              key={i}
              onPress={() => setChatDraft(txt)}
              style={{ backgroundColor: palette.surfaceMuted, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}
            >
              <Text style={{ color: palette.textSecondary, fontSize: 11 }} numberOfLines={1}>
                Quick #{i + 1}: {txt.slice(0, 26)}…
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {chatAttachments.length > 0 ? (
          <Text style={{ color: palette.success, fontSize: 11.5, fontWeight: '700' }}>
            {chatAttachments.length} image(s) attached
          </Text>
        ) : null}

        <View style={styles.replyRow}>
          <Pressable onPress={() => void attachChatPhoto()} style={[styles.sendBtn, { backgroundColor: palette.goldTint }]}>
            <Paperclip size={16} color={palette.plum} />
          </Pressable>
          <TextInput
            value={chatDraft}
            onChangeText={(t) => {
              setChatDraft(t);
              if (activeChatId && t.length % 6 === 1) void adminSdk.chatTyping(activeChatId).catch(() => {});
            }}
            placeholder="Write reply…"
            placeholderTextColor={palette.textMuted}
            style={[styles.replyInput, { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.canvas }]}
          />
          <Pressable
            onPress={() => (chatDraft.trim() || chatAttachments.length ? sendChatMut.mutate() : null)}
            style={[styles.sendBtn, { backgroundColor: palette.plumButton }]}
          >
            <Send size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </SheetModal>

      {/* Full Ticket Thread Modal */}
      <SheetModal
        visible={Boolean(activeTicketId)}
        title={ticketDetail?.subject || `Ticket #${activeTicketId || ''}`}
        palette={palette}
        onClose={() => setActiveTicketId(null)}
      >
        {ticketDetail ? (
          <>
            <View style={adminUiStyles.rowWrap}>
              {(['open', 'in_progress', 'resolved', 'closed'] as const).map((st) => (
                <MiniActionBtn
                  key={st}
                  label={st.replace('_', ' ').toUpperCase()}
                  onPress={() =>
                    void adminSdk.updateTicket(activeTicketId!, { status: st }).then(() => {
                      void ticketDetailQ.refetch();
                      void ticketsQ.refetch();
                    })
                  }
                  bg={ticketDetail.status === st ? palette.plumButton : palette.surfaceMuted}
                  fg={ticketDetail.status === st ? '#FFFFFF' : palette.textPrimary}
                />
              ))}
            </View>
            <View style={{ gap: 8 }}>
              {(ticketDetail.messages || []).map((m: any, idx: number) => (
                <AdminCard key={String(m.id || idx)} palette={palette}>
                  <Text style={{ color: palette.plum, fontSize: 11, fontWeight: '800' }}>
                    {m.senderType || m.sender || 'Message'} · {formatShortDate(m.createdAt)}
                  </Text>
                  <Text style={{ color: palette.textPrimary, fontSize: 13 }}>{m.message || m.body}</Text>
                </AdminCard>
              ))}
            </View>
            <View style={styles.replyRow}>
              <TextInput
                value={ticketDraft}
                onChangeText={setTicketDraft}
                placeholder="Reply to customer ticket…"
                placeholderTextColor={palette.textMuted}
                style={[styles.replyInput, { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.canvas }]}
              />
              <Pressable
                onPress={() => (ticketDraft.trim() ? replyTicketMut.mutate() : null)}
                style={[styles.sendBtn, { backgroundColor: palette.plumButton }]}
              >
                <Send size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </>
        ) : null}
      </SheetModal>

      {/* Full 9-Stage Return / RMA Workflow Modal */}
      <SheetModal
        visible={Boolean(activeReturn)}
        title={`RMA #${activeReturn?.id || ''}`}
        palette={palette}
        onClose={() => setActiveReturn(null)}
      >
        {activeReturn ? (
          <>
            <AdminCard palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                  Order #{activeReturn.order?.orderNumber || activeReturn.orderId}
                </Text>
                <BadgePill label={String(activeReturn.status || 'requested').toUpperCase()} tone="plum" />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                Reason: {activeReturn.reason || '—'}{'\n'}
                Order Total: {formatBdt(Number(activeReturn.order?.total || activeReturn.refundAmount || 0), 'en')}
              </Text>
            </AdminCard>

            <FieldLabel palette={palette} text="Admin Note" />
            <FieldInput palette={palette} value={returnNote} onChangeText={setReturnNote} placeholder="Inspection / decision note…" />

            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Approve" onPress={() => void runRmaAction('approve')} bg={palette.successSoft} fg={palette.success} icon={<CheckCircle2 size={13} color={palette.success} />} />
              <MiniActionBtn label="Reject" onPress={() => void runRmaAction('reject')} bg={palette.dangerSoft} fg={palette.danger} icon={<XCircle size={13} color={palette.danger} />} />
              <MiniActionBtn label="Book Pickup" onPress={() => void runRmaAction('courier-steadfast')} bg={palette.goldTint} fg={palette.plum} icon={<Truck size={13} color={palette.plum} />} />
              <MiniActionBtn label="Received" onPress={() => void runRmaAction('received')} bg={palette.surfaceMuted} fg={palette.textPrimary} />
              <MiniActionBtn label="Inspect" onPress={() => void runRmaAction('under-review')} bg={palette.surfaceMuted} fg={palette.textPrimary} />
              <MiniActionBtn label="Refund Eligible" onPress={() => void runRmaAction('refund-eligible')} bg={palette.goldTint} fg={palette.plum} />
              <MiniActionBtn label="Close RMA" onPress={() => void runRmaAction('close')} bg={palette.surfaceMuted} fg={palette.textSecondary} />
            </View>

            {canRefund ? (
              <AdminCard palette={palette}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Refund Payout (Step-Up 2FA)</Text>
                <FieldInput palette={palette} value={refundAmount} onChangeText={setRefundAmount} keyboardType="decimal-pad" placeholder="Refund Amount (BDT)" />
                <FieldInput palette={palette} value={refundMethod} onChangeText={setRefundMethod} placeholder="Method (bkash / nagad / bank)" />
                <FieldInput palette={palette} value={refundRef} onChangeText={setRefundRef} placeholder="Payout Reference / TrxID" />
                <LuxuryButton
                  label="Confirm Refund Payout"
                  onPress={() => setReauthOpen(true)}
                  icon={<DollarSign size={15} color="#FFFFFF" />}
                />
              </AdminCard>
            ) : null}
          </>
        ) : null}
      </SheetModal>

      <ReauthModal
        visible={reauthOpen}
        title="Authorize Return Refund Payout"
        onCancel={() => setReauthOpen(false)}
        onVerified={async (token) => {
          setReauthOpen(false);
          await runRmaAction('refund-confirm', token);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 6 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', flex: 1 },
  body: { fontSize: 12.5, lineHeight: 18 },
  bubble: { maxWidth: '84%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  replyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  replyInput: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 13 },
  sendBtn: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
});
