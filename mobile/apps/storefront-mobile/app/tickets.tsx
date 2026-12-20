import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Plus, Send, Ticket } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

const CATEGORIES = [
  { key: 'delivery', en: 'Delivery', bn: 'ডেলিভারি' },
  { key: 'product', en: 'Product', bn: 'পণ্য' },
  { key: 'payment', en: 'Payment / COD', bn: 'পেমেন্ট' },
  { key: 'other', en: 'Other', bn: 'অন্যান্য' },
];

export default function SupportTicketsScreen() {
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [showCreate, setShowCreate] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('delivery');
  const [message, setMessage] = useState('');
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const ticketsQ = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => storefrontApi.tickets(),
    enabled: Boolean(user),
  });

  const detailQ = useQuery({
    queryKey: ['ticket-detail', openTicketId],
    queryFn: async () => {
      const res = await storefrontApi.ticketDetail(String(openTicketId));
      void storefrontApi.markTicketSeen(String(openTicketId)).catch(() => {});
      return res;
    },
    enabled: Boolean(user && openTicketId),
  });

  const createMut = useMutation({
    mutationFn: () =>
      storefrontApi.createTicket({
        subject: subject.trim(),
        category,
        priority: 'medium',
        message: message.trim(),
      }),
    onSuccess: () => {
      setSubject('');
      setMessage('');
      setShowCreate(false);
      Alert.alert(isBn ? 'টিকেট তৈরি হয়েছে' : 'Ticket Created', isBn ? 'আমাদের সাপোর্ট টিম শীঘ্রই উত্তর দেবে।' : 'Our support team will respond shortly.');
      void qc.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err: any) => Alert.alert('Ticket Error', err?.response?.data?.error || 'Could not create ticket.'),
  });

  const replyMut = useMutation({
    mutationFn: (ticketId: string) => storefrontApi.replyTicket(ticketId, { message: replyText.trim() }),
    onSuccess: () => {
      setReplyText('');
      void qc.invalidateQueries({ queryKey: ['ticket-detail', openTicketId] });
      void qc.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err: any) => Alert.alert('Reply Error', err?.response?.data?.error || 'Could not send reply.'),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Ticket size={36} color={STOREFRONT_COLORS.plum} />
        <Text style={styles.title}>{isBn ? 'সাপোর্ট টিকেট দেখতে সাইন ইন করুন' : 'Sign in to view & open support tickets'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন করুন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  const tickets: any[] = Array.isArray(ticketsQ.data?.tickets) ? ticketsQ.data.tickets : [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={ticketsQ.isRefetching} onRefresh={() => void ticketsQ.refetch()} tintColor={STOREFRONT_COLORS.plum} />
        }
      >
        <View style={styles.topRow}>
          <Text style={styles.title}>{isBn ? 'আপনার সাপোর্ট টিকেট' : 'Your Support Tickets'}</Text>
          <Pressable onPress={() => setShowCreate((v) => !v)} style={styles.newBtn}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.newBtnText}>{isBn ? 'নতুন টিকেট' : 'New Ticket'}</Text>
          </Pressable>
        </View>

        {showCreate ? (
          <View style={styles.card}>
            <Text style={styles.secLbl}>{isBn ? 'নতুন সাপোর্ট টিকেট খুলুন' : 'Open a Support Ticket'}</Text>
            <View style={styles.catRow}>
              {CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catText, active && { color: '#FFFFFF' }]}>{isBn ? c.bn : c.en}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder={isBn ? 'বিষয় লিখুন *' : 'Subject *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={message}
              onChangeText={setMessage}
              multiline
              placeholder={isBn ? 'আপনার সমস্যার বিস্তারিত লিখুন *' : 'Describe how we can help *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={[styles.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }]}
            />
            <LuxuryButton
              label={isBn ? 'টিকেট জমা দিন' : 'Submit Ticket'}
              loading={createMut.isPending}
              disabled={!subject.trim() || !message.trim()}
              onPress={() => createMut.mutate()}
            />
          </View>
        ) : null}

        {ticketsQ.isLoading ? (
          <ActivityIndicator color={STOREFRONT_COLORS.plum} style={{ marginTop: 28 }} />
        ) : tickets.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.muted}>
              {isBn ? 'এখনও কোনো সাপোর্ট টিকেট নেই। সাহায্য প্রয়োজন হলে "নতুন টিকেট" ট্যাপ করুন।' : 'No support tickets yet. Tap "New Ticket" anytime you need help.'}
            </Text>
          </View>
        ) : (
          tickets.map((tk) => {
            const expanded = openTicketId === tk.id;
            const threadMsgs: any[] =
              expanded && Array.isArray(detailQ.data?.ticket?.messages)
                ? detailQ.data.ticket.messages
                : Array.isArray(tk.messages)
                  ? [...tk.messages].reverse()
                  : [];
            const isClosed = ['resolved', 'closed'].includes(String(tk.status || '').toLowerCase());

            return (
              <View key={tk.id} style={styles.card}>
                <Pressable onPress={() => setOpenTicketId(expanded ? null : tk.id)} style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.ticketSubj}>{tk.subject}</Text>
                    <Text style={styles.muted}>
                      #{tk.id} · {String(tk.category || 'other').toUpperCase()} · {tk.updatedAt ? new Date(tk.updatedAt).toLocaleDateString() : ''}
                    </Text>
                  </View>
                  <BadgePill label={String(tk.status || 'open').replace(/_/g, ' ').toUpperCase()} tone={isClosed ? 'success' : 'plum'} />
                  {expanded ? <ChevronUp size={16} color={STOREFRONT_COLORS.plum} /> : <ChevronDown size={16} color={STOREFRONT_COLORS.plum} />}
                </Pressable>

                {expanded ? (
                  <View style={styles.threadBox}>
                    {threadMsgs.map((m: any) => {
                      const isCust = m.senderType === 'customer';
                      return (
                        <View key={m.id} style={[styles.msgBubble, isCust ? styles.msgMine : styles.msgAdmin]}>
                          <Text style={[styles.msgSender, isCust && { color: '#FDE68A' }]}>
                            {isCust ? (isBn ? 'আপনি' : 'You') : 'Blooming Buy Support'}
                          </Text>
                          <Text style={[styles.msgBody, isCust && { color: '#FFFFFF' }]}>{m.message}</Text>
                        </View>
                      );
                    })}

                    {!isClosed ? (
                      <View style={styles.replyRow}>
                        <TextInput
                          value={replyText}
                          onChangeText={setReplyText}
                          placeholder={isBn ? 'উত্তর লিখুন…' : 'Write a reply…'}
                          placeholderTextColor={STOREFRONT_COLORS.textMuted}
                          style={[styles.input, { flex: 1, minHeight: 42 }]}
                        />
                        <Pressable
                          disabled={!replyText.trim() || replyMut.isPending}
                          onPress={() => replyMut.mutate(tk.id)}
                          style={styles.sendBtn}
                        >
                          <Send size={16} color="#FFFFFF" />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 17, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: STOREFRONT_COLORS.cta,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  newBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 15,
    gap: 10,
  },
  secLbl: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  catChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  catText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  input: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: STOREFRONT_COLORS.textPrimary,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ticketSubj: { fontSize: 14.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  muted: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  threadBox: { marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: STOREFRONT_COLORS.border, gap: 8 },
  msgBubble: { borderRadius: RADIUS.md, padding: 10, gap: 3, maxWidth: '88%' },
  msgMine: { alignSelf: 'flex-end', backgroundColor: STOREFRONT_COLORS.cta },
  msgAdmin: { alignSelf: 'flex-start', backgroundColor: STOREFRONT_COLORS.canvas, borderWidth: 1, borderColor: STOREFRONT_COLORS.border },
  msgSender: { fontSize: 10, fontWeight: '800', color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  msgBody: { fontSize: 13.5, color: STOREFRONT_COLORS.textPrimary, lineHeight: 19 },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: STOREFRONT_COLORS.plum, alignItems: 'center', justifyContent: 'center' },
});
