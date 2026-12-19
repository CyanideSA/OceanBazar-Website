import React from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, RotateCcw, Search, XCircle } from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function OrdersScreen() {
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const ordersQ = useQuery({
    queryKey: ['orders'],
    queryFn: () => storefrontApi.orders(1),
    enabled: Boolean(user),
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => storefrontApi.cancelOrder(id),
    onSuccess: () => {
      Alert.alert(isBn ? 'অর্ডার বাতিল হয়েছে' : 'Order Cancelled');
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err: any) => Alert.alert('Cancel Failed', err?.response?.data?.error || 'Could not cancel order.'),
  });

  const orders: any[] = Array.isArray(ordersQ.data?.orders)
    ? ordersQ.data.orders
    : Array.isArray(ordersQ.data)
    ? ordersQ.data
    : [];

  /** Modern 1-page Blooming Buy invoice (Logo only, no company phone, zero OceanBazar text). */
  const handlePrintInvoice = async (order: any) => {
    const items: any[] = Array.isArray(order.items) ? order.items : [];
    const rows = items
      .map(
        (it, idx) =>
          `<tr><td style="padding:7px 6px;border-bottom:1px solid #EAE2EC;">${idx + 1}</td><td style="padding:7px 6px;border-bottom:1px solid #EAE2EC;font-weight:600;">${it.productTitle || it.title || 'Item'}</td><td style="padding:7px 6px;border-bottom:1px solid #EAE2EC;text-align:center;">${it.quantity || 1}</td><td style="padding:7px 6px;border-bottom:1px solid #EAE2EC;text-align:right;">৳${Math.round(Number(it.lineTotal ?? it.unitPrice ?? 0)).toLocaleString()}</td></tr>`,
      )
      .join('');

    const html = `<!doctype html><html><body style="font-family:sans-serif;padding:28px;color:#1F1621;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #4B004B;padding-bottom:14px;">
        <img src="https://bloomingbuy.shop/brand/blooming-buy-logo-480.png" style="height:46px;" />
        <div style="text-align:right;font-size:12px;">
          <div style="font-weight:800;color:#4B004B;font-size:16px;">INVOICE</div>
          <div>Order #${order.orderNumber || order.id}</div>
          <div>https://bloomingbuy.shop</div>
        </div>
      </div>
      <div style="margin-top:16px;font-size:13px;background:#FAF8F4;padding:12px;border-radius:10px;">
        <strong>Bill To:</strong> ${order.shippingAddress?.fullName || order.customerName || user?.name || 'Customer'}<br/>
        ${order.shippingAddress?.line1 || ''}, ${order.shippingAddress?.district || ''}, ${order.shippingAddress?.city || ''}<br/>
        ${order.customerPhone || user?.phone || ''}
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:12px;">
        <thead><tr style="background:#4B004B;color:#fff;"><th style="padding:8px;text-align:left;">#</th><th style="padding:8px;text-align:left;">Product</th><th style="padding:8px;">Qty</th><th style="padding:8px;text-align:right;">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="margin-top:18px;text-align:right;font-size:16px;font-weight:800;color:#4B004B;">
        Total Payable (Cash on Delivery): ৳${Math.round(Number(order.total ?? order.totalAmount ?? 0)).toLocaleString()}
      </div>
    </body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Invoice #${order.orderNumber || order.id}` });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Pressable onPress={() => router.push('/track')} style={styles.trackBanner}>
        <Search size={18} color={STOREFRONT_COLORS.plum} />
        <View style={{ flex: 1 }}>
          <Text style={styles.trackTitle}>{isBn ? 'গেস্ট বা যেকোনো অর্ডার ট্র্যাক করুন' : 'Track Any Order (Guest or Member)'}</Text>
          <Text style={styles.trackSub}>{isBn ? 'অর্ডার নম্বর ও ফোন/ইমেইল দিয়ে লাইভ স্ট্যাটাস দেখুন' : 'Lookup live status with order number & phone/email'}</Text>
        </View>
      </Pressable>

      <FlatList
        data={orders}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={ordersQ.isRefetching} onRefresh={() => void ordersQ.refetch()} tintColor={STOREFRONT_COLORS.plum} />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>
              {user
                ? isBn ? 'এখনও কোনো অর্ডার নেই।' : 'You have no orders yet.'
                : isBn ? 'সব অর্ডার দেখতে সাইন ইন করুন।' : 'Sign in to view your full order history.'}
            </Text>
            {!user ? (
              <LuxuryButton label={isBn ? 'সাইন ইন করুন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const status = String(item.status || 'pending').toLowerCase();
          const canCancel = status === 'pending' || status === 'confirmed';
          return (
            <View style={styles.orderCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.orderNo}>#{item.orderNumber || item.id}</Text>
                <BadgePill label={status.toUpperCase()} tone={status === 'delivered' ? 'success' : 'gold'} />
              </View>
              <Text style={styles.total}>
                {formatBdt(Number(item.total ?? item.totalAmount ?? 0), locale)} · Cash on Delivery
              </Text>
              {item.createdAt ? (
                <Text style={styles.dateText}>{new Date(item.createdAt).toLocaleDateString()}</Text>
              ) : null}

              <View style={styles.actionRow}>
                <Pressable onPress={() => void handlePrintInvoice(item)} style={styles.miniBtn}>
                  <FileText size={15} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.miniBtnText}>{isBn ? 'ইনভয়েস PDF' : 'Invoice PDF'}</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push({ pathname: '/returns', params: { orderId: String(item.id) } })}
                  style={styles.miniBtn}
                >
                  <RotateCcw size={15} color={STOREFRONT_COLORS.cta} />
                  <Text style={styles.miniBtnText}>{isBn ? 'রিটার্ন/রিফান্ড' : 'Return'}</Text>
                </Pressable>

                {canCancel ? (
                  <Pressable
                    onPress={() =>
                      Alert.alert(isBn ? 'অর্ডার বাতিল' : 'Cancel Order', isBn ? 'এই অর্ডারটি বাতিল করবেন?' : 'Cancel this order?', [
                        { text: 'No', style: 'cancel' },
                        { text: 'Yes, Cancel', style: 'destructive', onPress: () => cancelMut.mutate(String(item.id)) },
                      ])
                    }
                    style={[styles.miniBtn, { borderColor: STOREFRONT_COLORS.danger }]}
                  >
                    <XCircle size={15} color={STOREFRONT_COLORS.danger} />
                    <Text style={[styles.miniBtnText, { color: STOREFRONT_COLORS.danger }]}>
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  trackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    margin: 16,
    marginBottom: 4,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
  },
  trackTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  trackSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  list: { padding: 16, gap: 12, paddingBottom: 40 },
  emptyBox: { alignItems: 'center', gap: 14, marginTop: 40 },
  empty: { fontSize: 14, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center' },
  orderCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNo: { fontSize: 15.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  total: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  dateText: { fontSize: 12, color: STOREFRONT_COLORS.textMuted },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  miniBtnText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
