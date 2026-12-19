import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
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
import { FileText, Phone, Search, Truck } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { printOrShareOrderInvoice } from '../../src/lib/invoicePdf';

const STATUS_FILTERS = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered'] as const;
const COURIERS: Array<'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual'> = [
  'pathao',
  'steadfast',
  'redx',
  'paperfly',
  'manual',
];

export default function AdminOrdersScreen() {
  const qc = useQueryClient();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [courierOrder, setCourierOrder] = useState<Record<string, any> | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual'>('steadfast');
  const [courierNote, setCourierNote] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['admin-orders', statusFilter, search],
    queryFn: () =>
      adminSdk.orders({
        limit: 40,
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => adminSdk.updateOrderStatus(id, status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-live-snapshot'] });
    },
    onError: (err: any) => Alert.alert('Update failed', err?.response?.data?.error || err?.message),
  });

  const courierMut = useMutation({
    mutationFn: () =>
      adminSdk.bookCourier(selectedCourier, {
        orderId: courierOrder?.id,
        orderNumber: courierOrder?.orderNumber,
        note: courierNote.trim() || undefined,
      }),
    onSuccess: () => {
      setCourierOrder(null);
      setCourierNote('');
      Alert.alert('Courier Booked', `Dispatched via ${selectedCourier.toUpperCase()}.`);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: any) => Alert.alert('Courier Booking Failed', err?.response?.data?.error || err?.message),
  });

  const orders: Array<Record<string, any>> = Array.isArray(ordersQuery.data)
    ? ordersQuery.data
    : ordersQuery.data?.orders || ordersQuery.data?.data || [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Orders & Fulfillment</Text>
        <BadgePill label="COD Only" tone="gold" />
      </View>

      <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Search size={16} color={palette.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search order #, phone, customer…"
          placeholderTextColor={palette.textMuted}
          style={[styles.searchInput, { color: palette.textPrimary }]}
        />
      </View>

      <FlatList
        horizontal
        data={STATUS_FILTERS}
        keyExtractor={(s) => s}
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 44 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}
        renderItem={({ item }) => {
          const active = statusFilter === item;
          return (
            <Pressable
              onPress={() => setStatusFilter(item)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.plumButton : palette.surface,
                  borderColor: active ? palette.plumButton : palette.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                {item.toUpperCase()}
              </Text>
            </Pressable>
          );
        }}
      />

      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => void ordersQuery.refetch()}
            tintColor={palette.plum}
          />
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            {ordersQuery.isLoading ? 'Loading orders…' : 'No matching orders found.'}
          </Text>
        }
        renderItem={({ item }) => {
          const addr = item.shippingAddress || item.shipping_address || {};
          const phone = addr.phone || item.customerPhone || item.user?.phone || '';
          const total = Number(item.totalAmount ?? item.total ?? 0);
          const status = String(item.status || 'pending').toLowerCase();

          return (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.orderNo, { color: palette.textPrimary }]}>
                    #{item.orderNumber || item.id}
                  </Text>
                  <Text style={[styles.customer, { color: palette.textSecondary }]}>
                    {addr.fullName || item.customerName || item.user?.name || 'Customer'}
                    {phone ? ` · ${phone}` : ''}
                  </Text>
                </View>
                <BadgePill label={status.toUpperCase()} tone={status === 'delivered' ? 'success' : 'plum'} />
              </View>

              <View style={styles.rowBetween}>
                <Text style={[styles.amount, { color: palette.plum }]}>{formatBdt(total, 'en')}</Text>
                <Text style={[styles.codNote, { color: palette.textMuted }]}>
                  Cash on Delivery · Online Pay Disabled
                </Text>
              </View>

              <View style={styles.actionRow}>
                {status === 'pending' && (
                  <Pressable
                    onPress={() => statusMut.mutate({ id: String(item.id), status: 'confirmed' })}
                    style={[styles.miniBtn, { backgroundColor: palette.plumButton }]}
                  >
                    <Text style={styles.miniBtnWhite}>Confirm</Text>
                  </Pressable>
                )}
                {(status === 'confirmed' || status === 'pending') && (
                  <Pressable
                    onPress={() => statusMut.mutate({ id: String(item.id), status: 'processing' })}
                    style={[styles.miniBtn, { backgroundColor: palette.goldTint }]}
                  >
                    <Text style={[styles.miniBtnDark, { color: palette.plum }]}>Pack</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => setCourierOrder(item)}
                  style={[styles.miniBtn, { borderColor: palette.border, borderWidth: 1 }]}
                >
                  <Truck size={14} color={palette.plum} />
                  <Text style={[styles.miniBtnDark, { color: palette.textPrimary }]}>Courier</Text>
                </Pressable>
                <Pressable
                  onPress={() => void printOrShareOrderInvoice(item)}
                  style={[styles.miniBtn, { borderColor: palette.border, borderWidth: 1 }]}
                >
                  <FileText size={14} color={palette.plum} />
                  <Text style={[styles.miniBtnDark, { color: palette.textPrimary }]}>Invoice</Text>
                </Pressable>
                {phone ? (
                  <Pressable
                    onPress={() => void Linking.openURL(`tel:${phone}`)}
                    style={[styles.miniBtn, { borderColor: palette.border, borderWidth: 1 }]}
                  >
                    <Phone size={14} color={palette.success} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={Boolean(courierOrder)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              Book Courier · #{courierOrder?.orderNumber || courierOrder?.id}
            </Text>
            <View style={styles.courierRow}>
              {COURIERS.map((c) => {
                const active = selectedCourier === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setSelectedCourier(c)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                        borderColor: active ? palette.plumButton : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      {c.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={courierNote}
              onChangeText={setCourierNote}
              placeholder="Optional delivery note for rider…"
              placeholderTextColor={palette.textMuted}
              style={[styles.noteInput, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <LuxuryButton
              label={`Dispatch via ${selectedCourier.toUpperCase()}`}
              loading={courierMut.isPending}
              onPress={() => courierMut.mutate()}
            />
            <LuxuryButton label="Cancel" variant="outline" onPress={() => setCourierOrder(null)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: { fontSize: 22, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  orderNo: { fontSize: 15, fontWeight: '800' },
  customer: { fontSize: 12, marginTop: 2 },
  amount: { fontSize: 17, fontWeight: '800' },
  codNote: { fontSize: 11 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    minHeight: 38,
  },
  miniBtnWhite: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  miniBtnDark: { fontSize: 12, fontWeight: '700' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 10, 24, 0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  courierRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  noteInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
