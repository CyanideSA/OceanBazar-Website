import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import {
  CheckCircle2,
  Clock,
  FileText,
  Package,
  Ship,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { printOrShareOrderInvoice } from '../src/lib/invoicePdf';
import { useStoreApp } from '../src/stores/useStoreApp';

const STEPS = [
  { key: 'placed', labelEn: 'Order Placed', labelBn: 'অর্ডার গৃহীত', Icon: Sparkles },
  { key: 'processing', labelEn: 'Confirmed & Packed', labelBn: 'নিশ্চিত ও প্যাকিং', Icon: Package },
  { key: 'shipped', labelEn: 'Shipped', labelBn: 'কুরিয়ারে পাঠানো হয়েছে', Icon: Ship },
  { key: 'out_for_delivery', labelEn: 'Out for Delivery', labelBn: 'ডেলিভারির পথে', Icon: Truck },
  { key: 'delivered', labelEn: 'Delivered', labelBn: 'ডেলিভারি সম্পন্ন', Icon: CheckCircle2 },
] as const;

function getStepIndex(status?: string | null): number {
  const s = String(status || '').toLowerCase();
  if (s === 'cancelled' || s === 'refunded') return -1;
  if (s === 'delivered') return 4;
  if (s === 'out_for_delivery' || s === 'in_transit') return 3;
  if (s === 'shipped') return 2;
  if (s === 'processing' || s === 'confirmed') return 1;
  return 0;
}

export default function TrackOrderScreen() {
  const params = useLocalSearchParams<{ orderNumber?: string; phone?: string; orderId?: string }>();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [orderNumber, setOrderNumber] = useState(String(params.orderNumber || ''));
  const [contact, setContact] = useState(String(params.phone || user?.phone || user?.email || ''));
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<any>(null);

  // Smooth pulse animation on active tracking step + animated progress fill bar (Web parity!)
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.25, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const activeIdx = getStepIndex(order?.status);
  const isCancelled = activeIdx === -1;

  useEffect(() => {
    if (!order) return;
    const pct = isCancelled ? 0 : Math.max(0.08, (activeIdx + 1) / STEPS.length);
    Animated.timing(progressAnim, {
      toValue: pct,
      duration: 850,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [activeIdx, isCancelled, order, progressAnim]);

  // Auto-load when navigated from My Orders or Order Confirmation
  useEffect(() => {
    if (params.orderId && user) {
      setLoading(true);
      storefrontApi
        .orderDetail(String(params.orderId))
        .then((res) => setOrder(res?.order || res))
        .catch(() => {})
        .finally(() => setLoading(false));
    } else if (params.orderNumber && (params.phone || user?.phone || user?.email)) {
      void handleTrack(String(params.orderNumber), String(params.phone || user?.phone || user?.email || ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.orderId, params.orderNumber]);

  const handleTrack = async (numOverride?: string, contactOverride?: string) => {
    const oNum = (numOverride ?? orderNumber).trim().toUpperCase();
    const c = (contactOverride ?? contact).trim();
    if (!oNum || !c) {
      Alert.alert(isBn ? 'তথ্য দিন' : 'Required', isBn ? 'অর্ডার নম্বর এবং ফোন বা ইমেইল দিন।' : 'Enter order number and phone or email.');
      return;
    }
    setLoading(true);
    try {
      const res = await storefrontApi.trackPublic(oNum, c, c.includes('@') ? c.toLowerCase() : undefined);
      setOrder(res?.order || res);
    } catch (err: any) {
      setOrder(null);
      Alert.alert('Order Not Found', err?.response?.data?.error || 'Could not find a matching order.');
    } finally {
      setLoading(false);
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const addr = order?.shippingAddress || order?.shipping_address || {};

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Live Order Tracking'}</Text>
          <Text style={styles.sub}>
            {isBn
              ? 'গেস্ট বা মেম্বার — অর্ডার নম্বর ও ফোন/ইমেইল দিয়ে রিয়েল-টাইম ডেলিভারি স্ট্যাটাস দেখুন।'
              : 'Guest or member — enter your order number and phone/email for real-time courier status.'}
          </Text>
          <TextInput
            value={orderNumber}
            onChangeText={setOrderNumber}
            autoCapitalize="characters"
            placeholder={isBn ? 'অর্ডার নম্বর (যেমন: OB-...)' : 'Order Number (e.g. OB-...)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={contact}
            onChangeText={setContact}
            autoCapitalize="none"
            placeholder={isBn ? 'ফোন নম্বর অথবা ইমেইল' : 'Phone number or Email'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <LuxuryButton
            label={isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}
            loading={loading}
            onPress={() => void handleTrack()}
            locale={locale}
          />
        </View>

        {order ? (
          <View style={styles.card}>
            {/* Order Header */}
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderNo}>#{order.orderNumber || order.id}</Text>
                <Text style={styles.sub}>
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''} · Cash on Delivery (COD)
                </Text>
              </View>
              <BadgePill
                label={String(order.status || 'pending').replace(/_/g, ' ').toUpperCase()}
                tone={isCancelled ? 'danger' : activeIdx === 4 ? 'success' : 'plum'}
              />
            </View>

            {/* Animated Progress Bar */}
            {isCancelled ? (
              <View style={styles.cancelBanner}>
                <XCircle size={18} color={STOREFRONT_COLORS.danger} />
                <Text style={styles.cancelText}>
                  {isBn ? 'এই অর্ডারটি বাতিল / রিফান্ড করা হয়েছে।' : 'This order has been cancelled or refunded.'}
                </Text>
              </View>
            ) : (
              <View style={styles.animTrackWrap}>
                <View style={styles.progressBg}>
                  <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
                </View>

                {/* Animated 5-Step Vertical Tracking Stepper (exact Web OrderTrackingTimeline parity) */}
                <View style={{ marginTop: 14 }}>
                  {STEPS.map((st, idx) => {
                    const Icon = st.Icon;
                    const done = idx < activeIdx;
                    const current = idx === activeIdx;
                    const active = idx <= activeIdx;
                    const isLast = idx === STEPS.length - 1;
                    return (
                      <View key={st.key} style={styles.stepRow}>
                        <View style={styles.stepLeft}>
                          <View style={styles.nodeWrap}>
                            {current ? (
                              <Animated.View
                                style={[
                                  styles.pulseRing,
                                  { transform: [{ scale: pulseAnim }] },
                                ]}
                              />
                            ) : null}
                            <View
                              style={[
                                styles.nodeCircle,
                                current && styles.nodeCurrent,
                                done && styles.nodeDone,
                              ]}
                            >
                              <Icon
                                size={16}
                                color={current ? '#FFFFFF' : active ? STOREFRONT_COLORS.plum : STOREFRONT_COLORS.textMuted}
                              />
                            </View>
                          </View>
                          {!isLast ? (
                            <View
                              style={[
                                styles.connector,
                                { backgroundColor: done ? STOREFRONT_COLORS.plum : STOREFRONT_COLORS.border },
                              ]}
                            />
                          ) : null}
                        </View>

                        <View style={[styles.stepRight, !isLast && { paddingBottom: 18 }]}>
                          <Text
                            style={[
                              styles.stepLabel,
                              current && { color: STOREFRONT_COLORS.plum, fontWeight: '800' },
                              !active && { color: STOREFRONT_COLORS.textMuted },
                            ]}
                          >
                            {isBn ? st.labelBn : st.labelEn}
                          </Text>
                          {current ? (
                            <View style={styles.inProgressPill}>
                              <Clock size={11} color={STOREFRONT_COLORS.plum} />
                              <Text style={styles.inProgressText}>
                                {isBn ? 'চলমান ধাপ' : 'Current Stage'}
                              </Text>
                            </View>
                          ) : done ? (
                            <Text style={styles.doneMeta}>{isBn ? 'সম্পন্ন ✓' : 'Completed ✓'}</Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Courier Shipment Info */}
            {Array.isArray(order.shipments) && order.shipments.length > 0 ? (
              <View style={styles.shipBox}>
                <Truck size={18} color={STOREFRONT_COLORS.plum} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.shipTitle}>
                    {String(order.shipments[0].carrier || 'Courier').toUpperCase()} · {order.shipments[0].trackingNumber || 'Assigned'}
                  </Text>
                  <Text style={styles.sub}>
                    {isBn ? 'ডেলিভারি স্ট্যাটাস:' : 'Courier Status:'} {String(order.shipments[0].status || 'in_transit').replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Shipping Destination */}
            {(addr.fullName || addr.line1 || addr.city) ? (
              <View style={styles.infoBox}>
                <Text style={styles.secLabel}>{isBn ? 'ডেলিভারি ঠিকানা' : 'Delivery Destination'}</Text>
                <Text style={styles.itemName}>{addr.fullName || addr.name}</Text>
                <Text style={styles.sub}>
                  {[addr.line1 || addr.street, addr.district || addr.pathaoZoneName, addr.city || addr.pathaoCityName]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
            ) : null}

            {/* Items & Totals */}
            {Array.isArray(order.items) && order.items.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.secLabel}>{isBn ? 'অর্ডারকৃত পণ্যসমূহ' : 'Order Items'}</Text>
                {order.items.map((it: any, idx: number) => (
                  <View key={idx} style={styles.rowBetween}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {it.productTitle || it.title} × {it.quantity}
                    </Text>
                    <Text style={styles.itemPrice}>
                      {formatBdt(Number(it.lineTotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 1)), locale)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.totalBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.sub}>{isBn ? 'কুরিয়ার ডেলিভারি চার্জ' : 'Courier Delivery Fee'}</Text>
                <Text style={styles.itemPrice}>{formatBdt(Number(order.shippingFee ?? order.deliveryFee ?? 0), locale)}</Text>
              </View>
              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={[styles.secLabel, { marginBottom: 0 }]}>{isBn ? 'মোট প্রদেয় (COD)' : 'Total Payable (COD)'}</Text>
                <Text style={styles.total}>{formatBdt(Number(order.total ?? order.totalAmount ?? 0), locale)}</Text>
              </View>
            </View>

            {/* 1-Page Modern Web-Parity Invoice Button */}
            <LuxuryButton
              label={isBn ? '১-পৃষ্ঠার ইনভয়েস ডাউনলোড / প্রিন্ট করুন' : 'View / Print 1-Page Invoice (PDF)'}
              variant="outline"
              onPress={() => void printOrShareOrderInvoice(order)}
              icon={<FileText size={16} color={STOREFRONT_COLORS.plum} />}
              locale={locale}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 12,
  },
  heading: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.plum,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNo: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  animTrackWrap: {
    borderRadius: RADIUS.lg,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    padding: 14,
  },
  progressBg: {
    height: 7,
    borderRadius: 999,
    backgroundColor: STOREFRONT_COLORS.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: STOREFRONT_COLORS.cta,
  },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepLeft: { alignItems: 'center', width: 40 },
  nodeWrap: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(131, 2, 131, 0.22)',
  },
  nodeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCurrent: {
    backgroundColor: STOREFRONT_COLORS.plum,
    borderColor: STOREFRONT_COLORS.plum,
  },
  nodeDone: {
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  connector: { width: 2.5, flex: 1, minHeight: 20, marginVertical: 2 },
  stepRight: { flex: 1, paddingTop: 5, gap: 3 },
  stepLabel: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  inProgressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  inProgressText: { fontSize: 11, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  doneMeta: { fontSize: 11.5, color: STOREFRONT_COLORS.success, fontWeight: '600' },
  cancelBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  cancelText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.danger, flex: 1 },
  shipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  shipTitle: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  infoBox: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    gap: 2,
  },
  secLabel: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase', letterSpacing: 0.5 },
  itemName: { fontSize: 13.5, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary, flex: 1 },
  itemPrice: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  totalBox: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  total: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
});
