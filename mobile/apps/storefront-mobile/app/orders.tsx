import React, { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useQuery } from '@tanstack/react-query';
import { FileText, Search } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function OrdersScreen() {
  const { locale, isAuthenticated } = useStoreApp();
  const isBn = locale === 'bn';
  const [trackCode, setTrackCode] = useState('');
  const [tracked, setTracked] = useState<any>(null);

  const ordersQ = useQuery({
    queryKey: ['orders'],
    queryFn: storefrontApi.orders,
    enabled: isAuthenticated,
  });

  const orders: any[] = Array.isArray(ordersQ.data?.orders) ? ordersQ.data.orders : [];

  const handleTrack = async () => {
    if (!trackCode.trim()) return;
    try {
      const res = await storefrontApi.trackOrder(trackCode.trim());
      setTracked(res?.order || res);
    } catch {
      Alert.alert(isBn ? 'পাওয়া যায়নি' : 'Not Found', isBn ? 'সঠিক অর্ডার নম্বর দিন।' : 'Check your order number and try again.');
    }
  };

  /** Modern 1-page Blooming Buy invoice (Logo only, no company phone, zero OceanBazar text). */
  const handlePrintInvoice = async (order: any) => {
    const html = `<!doctype html><html><body style="font-family:sans-serif;padding:28px;color:#1F1621;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #C9A86A;padding-bottom:14px;">
        <img src="https://bloomingbuy.shop/brand/blooming-buy-logo-480.png" style="height:46px;" />
        <div style="text-align:right;font-size:12px;">
          <div style="font-weight:700;color:#4B004B;font-size:16px;">INVOICE</div>
          <div>Order #${order.orderNumber || order.id}</div>
          <div>https://bloomingbuy.shop</div>
        </div>
      </div>
      <div style="margin-top:18px;font-size:13px;">
        <strong>Bill To:</strong> ${order.customerName || 'Customer'}<br/>
        ${order.shippingAddress?.line1 || ''}, ${order.shippingAddress?.city || ''}<br/>
        ${order.customerPhone || ''}
      </div>
      <div style="margin-top:20px;font-size:16px;font-weight:700;color:#4B004B;">
        Total Payable (Cash on Delivery): ৳${Number(order.total || 0).toLocaleString()}
      </div>
    </body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Public / Guest Order Tracking */}
      <View style={styles.trackCard}>
        <Text style={styles.cardTitle}>{isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Any Order'}</Text>
        <View style={styles.trackRow}>
          <TextInput
            value={trackCode}
            onChangeText={setTrackCode}
            placeholder={isBn ? 'অর্ডার নম্বর দিন…' : 'Enter Order Number…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={handleTrack} style={styles.searchBtn}>
            <Search size={18} color="#FFFFFF" />
          </Pressable>
        </View>
        {tracked ? (
          <View style={styles.trackedBox}>
            <Text style={styles.orderNo}>#{tracked.orderNumber || tracked.id}</Text>
            <BadgePill label={String(tracked.status || 'processing').toUpperCase()} tone="plum" />
          </View>
        ) : null}
      </View>

      <FlatList
        data={orders}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {isAuthenticated
              ? isBn
                ? 'এখনও কোনো অর্ডার নেই।'
                : 'You have no orders yet.'
              : isBn
              ? 'সব অর্ডার দেখতে সাইন ইন করুন অথবা উপরে অর্ডার নম্বর দিয়ে ট্র্যাক করুন।'
              : 'Sign in to view your full order history, or track a guest order above.'}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.orderCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderNo}>#{item.orderNumber || item.id}</Text>
              <BadgePill label={String(item.status || 'pending').toUpperCase()} tone="gold" />
            </View>
            <Text style={styles.total}>{formatBdt(item.total, locale)} · Cash on Delivery</Text>
            <View style={styles.actionRow}>
              <LuxuryButton
                label={isBn ? 'ইনভয়েস PDF' : '1-Page Invoice PDF'}
                variant="outline"
                onPress={() => void handlePrintInvoice(item)}
                locale={locale}
                style={{ flex: 1 }}
              />
              <Pressable onPress={() => void handlePrintInvoice(item)} style={styles.iconBtn}>
                <FileText size={18} color={STOREFRONT_COLORS.plum} />
              </Pressable>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  trackCard: {
    margin: 16,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  trackRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  searchBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackedBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  orderCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  total: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { textAlign: 'center', color: STOREFRONT_COLORS.textMuted, padding: 32, fontSize: 13 },
});
