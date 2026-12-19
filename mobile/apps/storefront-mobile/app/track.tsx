import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { CheckCircle2, Package, Truck } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function TrackOrderScreen() {
  const params = useLocalSearchParams<{ orderNumber?: string; phone?: string }>();
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';

  const [orderNumber, setOrderNumber] = useState(String(params.orderNumber || ''));
  const [contact, setContact] = useState(String(params.phone || ''));
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<any>(null);

  const handleTrack = async () => {
    if (!orderNumber.trim() || !contact.trim()) {
      Alert.alert(isBn ? 'তথ্য দিন' : 'Required', isBn ? 'অর্ডার নম্বর এবং ফোন বা ইমেইল দিন।' : 'Enter order number and phone or email.');
      return;
    }
    setLoading(true);
    try {
      const c = contact.trim();
      const res = await storefrontApi.trackPublic(
        orderNumber.trim().toUpperCase(),
        c,
        c.includes('@') ? c.toLowerCase() : undefined,
      );
      setOrder(res?.order || res);
    } catch (err: any) {
      setOrder(null);
      Alert.alert('Not Found', err?.response?.data?.error || 'Could not find a matching order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Blooming Buy Order'}</Text>
          <Text style={styles.sub}>
            {isBn
              ? 'গেস্ট বা মেম্বার — অর্ডার নম্বর ও ফোন/ইমেইল দিয়ে লাইভ স্ট্যাটাস দেখুন।'
              : 'Guest or member — enter your order number and phone or email to view live status.'}
          </Text>
          <TextInput
            value={orderNumber}
            onChangeText={setOrderNumber}
            autoCapitalize="characters"
            placeholder={isBn ? 'অর্ডার নম্বর (যেমন: BB-2026-...)' : 'Order Number (e.g. BB-2026-...)'}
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
            label={isBn ? 'অর্ডার খুঁজুন' : 'Track Order'}
            loading={loading}
            onPress={handleTrack}
            locale={locale}
          />
        </View>

        {order ? (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderNo}>#{order.orderNumber || order.id}</Text>
                <Text style={styles.sub}>
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : ''} · Cash on Delivery
                </Text>
              </View>
              <BadgePill label={String(order.status || 'pending').toUpperCase()} tone="plum" />
            </View>

            <View style={styles.totalBox}>
              <Text style={styles.sub}>{isBn ? 'সর্বমোট' : 'Total Payable'}</Text>
              <Text style={styles.total}>{formatBdt(Number(order.total ?? order.totalAmount ?? 0), locale)}</Text>
            </View>

            {Array.isArray(order.items) && order.items.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.secLabel}>{isBn ? 'পণ্যসমূহ' : 'Items'}</Text>
                {order.items.map((it: any, idx: number) => (
                  <View key={idx} style={styles.rowBetween}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {it.productTitle || it.title} × {it.quantity}
                    </Text>
                    <Text style={styles.itemPrice}>{formatBdt(Number(it.lineTotal ?? it.unitPrice ?? 0), locale)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {Array.isArray(order.shipments) && order.shipments.length > 0 ? (
              <View style={styles.shipBox}>
                <Truck size={16} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.shipText}>
                  {order.shipments[0].carrier?.toUpperCase()} · {order.shipments[0].trackingNumber || 'Assigned'}
                </Text>
              </View>
            ) : null}

            {Array.isArray(order.timeline) && order.timeline.length > 0 ? (
              <View style={{ gap: 8, marginTop: 6 }}>
                <Text style={styles.secLabel}>{isBn ? 'অর্ডার টাইমলাইন' : 'Order Timeline'}</Text>
                {order.timeline.map((ev: any, idx: number) => (
                  <View key={idx} style={styles.timelineRow}>
                    <CheckCircle2 size={15} color={STOREFRONT_COLORS.success} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tlStatus}>{String(ev.status || '').toUpperCase()}</Text>
                      {ev.note ? <Text style={styles.sub}>{ev.note}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.timelineRow}>
                <Package size={16} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.sub}>Order received and being prepared for dispatch.</Text>
              </View>
            )}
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
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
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
    color: STOREFRONT_COLORS.textPrimary,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  orderNo: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  totalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  total: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  secLabel: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum, marginTop: 4 },
  itemName: { flex: 1, fontSize: 13, color: STOREFRONT_COLORS.textPrimary },
  itemPrice: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  shipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  shipText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tlStatus: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
});
