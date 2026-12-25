import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, ChevronDown, Package, X } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

const RETURN_STEPS = [
  { key: 'pending', labelEn: 'Submitted', labelBn: 'জমা হয়েছে' },
  { key: 'approved', labelEn: 'Approved', labelBn: 'অনুমোদিত' },
  { key: 'courier_booked', labelEn: 'Pickup', labelBn: 'পিকআপ' },
  { key: 'received', labelEn: 'Received', labelBn: 'গৃহীত' },
  { key: 'under_review', labelEn: 'Inspect', labelBn: 'যাচাই' },
  { key: 'refund_eligible', labelEn: 'Eligible', labelBn: 'যোগ্য' },
  { key: 'refunded', labelEn: 'Refunded', labelBn: 'রিফান্ড' },
] as const;

const REASON_PRESETS = [
  { key: 'damaged', en: 'Damaged or broken item', bn: 'ক্ষতিগ্রস্ত বা ভাঙা পণ্য' },
  { key: 'wrong_item', en: 'Wrong item or shade delivered', bn: 'ভুল পণ্য বা শেড ডেলিভারি' },
  { key: 'missing_item', en: 'Missing item in parcel', bn: 'পার্সেলে পণ্য কম আছে' },
  { key: 'quality', en: 'Quality / authenticity concern', bn: 'মান নিয়ে সমস্যা' },
  { key: 'other', en: 'Other reason', bn: 'অন্যান্য কারণ' },
];

function ReturnAnimatedTimeline({ status, locale }: { status: string; locale: 'en' | 'bn' }) {
  const isBn = locale === 'bn';
  const norm = String(status || 'pending').toLowerCase();
  const isTerminal = norm === 'rejected' || norm === 'closed';
  const stepIdx = Math.max(0, RETURN_STEPS.findIndex((s) => s.key === norm));

  const fillAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fillAnim, {
      toValue: isTerminal ? 0 : stepIdx / (RETURN_STEPS.length - 1),
      duration: 850,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [fillAnim, isTerminal, stepIdx]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.26, duration: 850, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 850, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  if (isTerminal) {
    return (
      <View style={styles.terminalBanner}>
        <Text style={styles.terminalText}>
          {norm === 'rejected'
            ? isBn ? 'এই রিটার্ন অনুরোধটি অনুমোদিত হয়নি।' : 'This return request was not approved.'
            : isBn ? 'রিটার্ন অনুরোধটি বন্ধ করা হয়েছে।' : 'This return request is closed.'}
        </Text>
      </View>
    );
  }

  const widthPct = fillAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.timelineWrap}>
      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: widthPct }]} />
      </View>
      <View style={styles.stepsGrid}>
        {RETURN_STEPS.map((st, idx) => {
          const done = idx < stepIdx;
          const current = idx === stepIdx;
          return (
            <View key={st.key} style={styles.stepCol}>
              <View style={styles.stepDotWrap}>
                {current ? <Animated.View style={[styles.stepPulse, { transform: [{ scale: pulseAnim }] }]} /> : null}
                <View
                  style={[
                    styles.stepCircle,
                    done && styles.stepDone,
                    current && styles.stepCurrent,
                  ]}
                >
                  {done ? (
                    <CheckCircle2 size={12} color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.stepNum, current && { color: '#FFFFFF' }]}>{idx + 1}</Text>
                  )}
                </View>
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.stepLbl,
                  current && { color: STOREFRONT_COLORS.plum, fontWeight: '800' },
                ]}
              >
                {isBn ? st.labelBn : st.labelEn}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function RefundPayoutForm({ returnId, locale, onSaved }: { returnId: string; locale: 'en' | 'bn'; onSaved: () => void }) {
  const isBn = locale === 'bn';
  const [method, setMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank_transfer'>('bkash');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState('');
  const [branchName, setBranchName] = useState('');

  const mut = useMutation({
    mutationFn: () =>
      storefrontApi.submitReturnRefundAccount(returnId, {
        method,
        accountNumber: accountNumber.trim(),
        accountName: accountName.trim() || undefined,
        ...(method === 'bank_transfer' ? { bankName: bankName.trim(), branchName: branchName.trim() } : {}),
      }),
    onSuccess: () => {
      Alert.alert(
        isBn ? 'তথ্য সেভ হয়েছে' : 'Refund Account Saved',
        isBn ? 'আপনার রিফান্ড শীঘ্রই পাঠানো হবে।' : 'Our finance team will process your refund payout shortly.',
      );
      onSaved();
    },
    onError: (err: any) => Alert.alert('Error', err?.response?.data?.error || 'Could not save refund details.'),
  });

  return (
    <View style={styles.payoutBox}>
      <Text style={styles.payoutTitle}>
        {isBn ? 'রিফান্ড গ্রহণের অ্যাকাউন্ট তথ্য দিন' : 'Submit Refund Receiving Account'}
      </Text>
      <View style={styles.methodRow}>
        {(['bkash', 'nagad', 'rocket', 'bank_transfer'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMethod(m)}
            style={[styles.methodChip, method === m && styles.methodChipActive]}
          >
            <Text style={[styles.methodText, method === m && { color: '#FFFFFF' }]}>
              {m === 'bank_transfer'
                ? isBn ? 'ব্যাংক' : 'Bank'
                : m === 'bkash'
                  ? isBn ? 'বিকাশ' : 'BKASH'
                  : m === 'nagad'
                    ? isBn ? 'নগদ' : 'NAGAD'
                    : isBn ? 'রকেট' : 'ROCKET'}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={accountNumber}
        onChangeText={setAccountNumber}
        placeholder={
          method === 'bank_transfer'
            ? isBn ? 'ব্যাংক অ্যাকাউন্ট নম্বর *' : 'Bank Account Number *'
            : isBn ? 'মোবাইল ওয়ালেট নম্বর (01XXXXXXXXX) *' : 'Mobile Wallet Number (01XXXXXXXXX) *'
        }
        placeholderTextColor={STOREFRONT_COLORS.textMuted}
        style={styles.input}
      />
      <TextInput
        value={accountName}
        onChangeText={setAccountName}
        placeholder={isBn ? 'অ্যাকাউন্ট হোল্ডারের নাম' : 'Account Holder Name'}
        placeholderTextColor={STOREFRONT_COLORS.textMuted}
        style={styles.input}
      />
      {method === 'bank_transfer' ? (
        <>
          <TextInput
            value={bankName}
            onChangeText={setBankName}
            placeholder={isBn ? 'ব্যাংকের নাম *' : 'Bank Name *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={branchName}
            onChangeText={setBranchName}
            placeholder={isBn ? 'শাখার নাম' : 'Branch Name'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
        </>
      ) : null}
      <LuxuryButton
        label={isBn ? 'রিফান্ড অ্যাকাউন্ট জমা দিন' : 'Save Refund Account'}
        loading={mut.isPending}
        disabled={!accountNumber.trim()}
        onPress={() => mut.mutate()}
      />
    </View>
  );
}

export default function ReturnsScreen() {
  const params = useLocalSearchParams<{ orderId?: string }>();
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [selectedOrderId, setSelectedOrderId] = useState(String(params.orderId || ''));
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [reasonCategory, setReasonCategory] = useState('damaged');
  const [reason, setReason] = useState(REASON_PRESETS[0].en);
  const [description, setDescription] = useState('');

  const returnsQ = useQuery({
    queryKey: ['my-returns'],
    queryFn: () => storefrontApi.returns(),
    enabled: Boolean(user),
  });

  const ordersQ = useQuery({
    queryKey: ['return-eligible-orders'],
    queryFn: () => storefrontApi.orders(1),
    enabled: Boolean(user),
  });

  const allOrders: any[] = Array.isArray(ordersQ.data?.orders) ? ordersQ.data.orders : [];
  const selectedOrderObj = allOrders.find(
    (o) => String(o.id) === selectedOrderId || String(o.orderNumber) === selectedOrderId,
  );

  const createMut = useMutation({
    mutationFn: () =>
      storefrontApi.createReturn({
        orderId: String(selectedOrderObj?.id || selectedOrderId).trim(),
        reason: reason.trim(),
        reasonCategory,
        description: description.trim() || undefined,
      }),
    onSuccess: () => {
      setSelectedOrderId('');
      setDescription('');
      Alert.alert(
        isBn ? 'রিটার্ন রিকোয়েস্ট জমা হয়েছে' : 'Return Request Submitted',
        isBn ? 'আমাদের টিম শীঘ্রই যাচাই করে আপনাকে জানাবে।' : 'Our support team will review your return/refund request shortly.',
      );
      void qc.invalidateQueries({ queryKey: ['my-returns'] });
    },
    onError: (err: any) => Alert.alert('Return Error', err?.response?.data?.error || 'Could not submit return.'),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>{isBn ? 'রিটার্ন দেখতে সাইন ইন করুন' : 'Sign in to manage returns & refunds'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  const list: any[] = Array.isArray(returnsQ.data) ? returnsQ.data : returnsQ.data?.returns || [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={returnsQ.isRefetching || ordersQ.isRefetching}
            onRefresh={() => {
              void returnsQ.refetch();
              void ordersQ.refetch();
            }}
            tintColor={STOREFRONT_COLORS.plum}
          />
        }
      >
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'নতুন রিটার্ন / রিফান্ড রিকোয়েস্ট' : 'Request a Return or Refund'}</Text>

          {/* SELECT-ONLY ORDER ID PICKER (Opens Square Popup of All Existing Orders!) */}
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLbl}>{isBn ? 'অর্ডার নির্বাচন করুন *' : 'Select Order *'}</Text>
            <Pressable onPress={() => setOrderPickerOpen(true)} style={styles.selectBox}>
              <View style={{ flex: 1 }}>
                {selectedOrderObj ? (
                  <>
                    <Text style={styles.selectValue}>
                      #{selectedOrderObj.orderNumber || selectedOrderObj.id} · {formatBdt(Number(selectedOrderObj.total ?? selectedOrderObj.totalAmount ?? 0), locale)}
                    </Text>
                    <Text style={styles.selectSub}>
                      {selectedOrderObj.createdAt ? new Date(selectedOrderObj.createdAt).toLocaleDateString() : ''} · {String(selectedOrderObj.status || '').replace(/_/g, ' ').toUpperCase()}
                    </Text>
                  </>
                ) : selectedOrderId ? (
                  <Text style={styles.selectValue}>Order #{selectedOrderId}</Text>
                ) : (
                  <Text style={styles.selectPlaceholder}>
                    {isBn ? 'আপনার অর্ডার তালিকা থেকে নির্বাচন করুন…' : 'Tap to choose from your existing orders…'}
                  </Text>
                )}
              </View>
              <ChevronDown size={18} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          {/* Reason Preset Chips */}
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLbl}>{isBn ? 'রিটার্নের কারণ' : 'Reason for Return'}</Text>
            <View style={styles.presetWrap}>
              {REASON_PRESETS.map((r) => {
                const active = reasonCategory === r.key;
                return (
                  <Pressable
                    key={r.key}
                    onPress={() => {
                      setReasonCategory(r.key);
                      setReason(isBn ? r.bn : r.en);
                    }}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetText, active && { color: '#FFFFFF' }]}>
                      {isBn ? r.bn : r.en}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder={isBn ? 'বিস্তারিত লিখুন (ঐচ্ছিক)…' : 'Additional details about the issue…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]}
          />

          <LuxuryButton
            label={isBn ? 'রিটার্ন রিকোয়েস্ট পাঠান' : 'Submit Return Request'}
            loading={createMut.isPending}
            disabled={!selectedOrderId.trim() || !reason.trim()}
            onPress={() => createMut.mutate()}
            locale={locale}
          />
        </View>

        <Text style={styles.secHeading}>{isBn ? 'আপনার রিটার্ন ও রিফান্ড ট্র্যাকিং' : 'Your Returns & Refund Tracking'}</Text>
        {list.length === 0 ? (
          <Text style={styles.muted}>{isBn ? 'এখনও কোনো রিটার্ন রিকোয়েস্ট নেই।' : 'No return requests yet.'}</Text>
        ) : (
          list.map((r: any) => {
            const st = String(r.status || 'pending').toLowerCase();
            return (
              <View key={r.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderTitle}>
                      {isBn ? 'অর্ডার' : 'Order'} #{r.order?.orderNumber || r.order_id || r.orderId}
                    </Text>
                    <Text style={styles.muted}>
                      {r.created_at || r.createdAt ? new Date(r.created_at || r.createdAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-GB') : ''}
                      {r.refund_amount ? ` · ${isBn ? 'রিফান্ড:' : 'Refund:'} ${formatBdt(Number(r.refund_amount), locale)}` : ''}
                    </Text>
                  </View>
                  <BadgePill
                    label={
                      isBn
                        ? ({
                            pending: 'পর্যালোচনাধীন',
                            approved: 'অনুমোদিত',
                            courier_booked: 'পিকআপ বুকড',
                            received: 'গৃহীত',
                            under_review: 'যাচাই চলছে',
                            refund_eligible: 'রিফান্ড যোগ্য',
                            refunded: 'রিফান্ড সম্পন্ন',
                            rejected: 'প্রত্যাখ্যাত',
                            closed: 'বন্ধ',
                          }[st] || st.replace(/_/g, ' ').toUpperCase())
                        : st.replace(/_/g, ' ').toUpperCase()
                    }
                    tone={st === 'refunded' ? 'success' : st === 'rejected' ? 'danger' : 'plum'}
                  />
                </View>

                <ReturnAnimatedTimeline status={st} locale={locale} />

                <Text style={styles.reason}>{r.reason}</Text>
                {r.description ? <Text style={styles.muted}>{r.description}</Text> : null}

                {(st === 'refund_eligible' || st === 'refund_processing') ? (
                  <RefundPayoutForm
                    returnId={String(r.id)}
                    locale={locale}
                    onSaved={() => void qc.invalidateQueries({ queryKey: ['my-returns'] })}
                  />
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* SQUARE SELECT-ONLY ORDER PICKER POPUP MODAL */}
      <Modal
        visible={orderPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOrderPickerOpen(false)}
      >
        <View style={styles.popupOverlay}>
          <View style={styles.popupSquare}>
            <View style={styles.popupHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Package size={18} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.popupTitle}>
                  {isBn ? 'অর্ডার নির্বাচন করুন' : 'Select Your Order'}
                </Text>
              </View>
              <Pressable onPress={() => setOrderPickerOpen(false)} style={styles.closeBtn}>
                <X size={18} color={STOREFRONT_COLORS.plum} />
              </Pressable>
            </View>

            {ordersQ.isLoading ? (
              <View style={{ padding: 36, alignItems: 'center' }}>
                <ActivityIndicator color={STOREFRONT_COLORS.plum} />
              </View>
            ) : allOrders.length === 0 ? (
              <View style={{ padding: 28, alignItems: 'center', gap: 8 }}>
                <Text style={styles.muted}>
                  {isBn ? 'আপনার অ্যাকাউন্টে কোনো অর্ডার পাওয়া যায়নি।' : 'No orders found on your account yet.'}
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ padding: 12, gap: 8 }}>
                {allOrders.map((ord) => {
                  const idStr = String(ord.id);
                  const chosen = selectedOrderId === idStr || selectedOrderId === String(ord.orderNumber);
                  const itemCount = Array.isArray(ord.items) ? ord.items.length : ord._count?.items || 0;
                  return (
                    <Pressable
                      key={idStr}
                      onPress={() => {
                        setSelectedOrderId(idStr);
                        setOrderPickerOpen(false);
                      }}
                      style={[styles.orderRow, chosen && styles.orderRowActive]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.orderTitle}>#{ord.orderNumber || ord.id}</Text>
                          <BadgePill label={String(ord.status || 'pending').replace(/_/g, ' ').toUpperCase()} tone="plum" />
                        </View>
                        <Text style={styles.muted}>
                          {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                          {itemCount ? ` · ${itemCount} ${isBn ? 'টি পণ্য' : 'items'}` : ''}
                          {' · '}
                          {formatBdt(Number(ord.total ?? ord.totalAmount ?? 0), locale)}
                        </Text>
                      </View>
                      {chosen ? <Check size={18} color={STOREFRONT_COLORS.plum} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 12,
  },
  title: { fontSize: 16.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  secHeading: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum, marginTop: 4 },
  fieldLbl: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase' },
  selectBox: {
    minHeight: 54,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectValue: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  selectSub: { fontSize: 11.5, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
  selectPlaceholder: { fontSize: 13.5, color: STOREFRONT_COLORS.textMuted },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  presetChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  presetText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  input: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  reason: { fontSize: 13.5, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary },
  muted: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary },
  timelineWrap: {
    borderRadius: RADIUS.lg,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 12,
    gap: 10,
  },
  progressTrack: { height: 5, borderRadius: 99, backgroundColor: STOREFRONT_COLORS.border, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 99, backgroundColor: STOREFRONT_COLORS.success },
  stepsGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 2 },
  stepCol: { flex: 1, alignItems: 'center', gap: 4 },
  stepDotWrap: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  stepPulse: { position: 'absolute', width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(131, 2, 131, 0.25)' },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { backgroundColor: STOREFRONT_COLORS.success, borderColor: STOREFRONT_COLORS.success },
  stepCurrent: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  stepNum: { fontSize: 10, fontWeight: '800', color: STOREFRONT_COLORS.textMuted },
  stepLbl: { fontSize: 9, fontWeight: '600', color: STOREFRONT_COLORS.textMuted, textAlign: 'center' },
  terminalBanner: {
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  terminalText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.danger },
  payoutBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    padding: 12,
    gap: 8,
  },
  payoutTitle: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  methodRow: { flexDirection: 'row', gap: 6 },
  methodChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  methodChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  methodText: { fontSize: 11, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 8, 24, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  popupSquare: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  popupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  popupTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  closeBtn: { padding: 4 },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  orderRowActive: {
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
});
