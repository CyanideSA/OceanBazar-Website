import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, PackageCheck, Phone, RefreshCw, Truck } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { printOrShareOrderInvoice } from '../../src/lib/invoicePdf';
import {
  AdminCard,
  FieldInput,
  FieldLabel,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  SearchBar,
  SheetModal,
  adminUiStyles,
  formatShortDate,
} from '../../src/components/AdminPrimitives';
import { exportCsvReport } from '../../src/components/CsvExportHelper';

const STATUS_FILTERS = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
const COURIERS: Array<'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual'> = [
  'steadfast',
  'pathao',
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
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [courierOrder, setCourierOrder] = useState<Record<string, any> | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual'>('steadfast');
  const [trackingCode, setTrackingCode] = useState('');
  const [courierNote, setCourierNote] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['admin-orders', statusFilter, search],
    queryFn: () =>
      adminSdk.orders({
        limit: 60,
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['admin-order-detail', selectedOrderId],
    queryFn: () => adminSdk.orderDetail(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: string; note?: string }) =>
      adminSdk.updateOrderStatus(id, status, note),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-order-detail'] });
      void qc.invalidateQueries({ queryKey: ['admin-live-snapshot'] });
    },
    onError: (err: any) => Alert.alert('Update failed', err?.response?.data?.error || err?.message),
  });

  const courierMut = useMutation({
    mutationFn: () => {
      const addr = courierOrder?.shippingAddress || courierOrder?.shipping_address || {};
      const payload =
        selectedCourier === 'manual'
          ? {
              orderId: courierOrder?.id,
              trackingCode: trackingCode.trim() || `BB-${Date.now()}`,
              courierProvider: 'manual',
              note: courierNote.trim() || undefined,
            }
          : {
              orderId: courierOrder?.id,
              orderNumber: courierOrder?.orderNumber,
              recipientName: addr.fullName || courierOrder?.customerName || courierOrder?.user?.name || 'Customer',
              recipientPhone: addr.phone || courierOrder?.customerPhone || courierOrder?.user?.phone || '',
              recipientAddress: [addr.addressLine1, addr.area, addr.city].filter(Boolean).join(', '),
              codAmount: Number(courierOrder?.totalAmount ?? courierOrder?.total ?? 0),
              note: courierNote.trim() || undefined,
            };
      return adminSdk.bookCourier(selectedCourier, payload);
    },
    onSuccess: () => {
      setCourierOrder(null);
      setCourierNote('');
      setTrackingCode('');
      Alert.alert('Courier Booked', `Dispatched via ${selectedCourier.toUpperCase()}.`);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-order-detail'] });
    },
    onError: (err: any) => Alert.alert('Courier Booking Failed', err?.response?.data?.error || err?.message),
  });

  const orders: Array<Record<string, any>> = Array.isArray(ordersQuery.data)
    ? ordersQuery.data
    : ordersQuery.data?.orders || ordersQuery.data?.data || [];

  const kpis = useMemo(() => {
    const pending = orders.filter((o) => String(o.status).toLowerCase() === 'pending').length;
    const inProg = orders.filter((o) => ['confirmed', 'processing', 'shipped'].includes(String(o.status).toLowerCase())).length;
    const rev = orders.reduce((s, o) => s + Number(o.totalAmount ?? o.total ?? 0), 0);
    return { total: orders.length, pending, inProg, rev };
  }, [orders]);

  const detailOrder: any = detailQuery.data?.order || detailQuery.data || null;

  const handleExport = () => {
    void exportCsvReport(
      `bloomingbuy_orders_${statusFilter}`,
      ['Order #', 'Customer', 'Phone', 'Status', 'Total (BDT)', 'Created'],
      orders.map((o) => {
        const addr = o.shippingAddress || o.shipping_address || {};
        return [
          o.orderNumber || o.id,
          addr.fullName || o.customerName || o.user?.name || 'Guest',
          addr.phone || o.customerPhone || o.user?.phone || '',
          o.status || 'pending',
          Number(o.totalAmount ?? o.total ?? 0),
          o.createdAt || '',
        ];
      }),
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Orders</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <MiniActionBtn
            label="CSV"
            onPress={handleExport}
            bg={palette.goldTint}
            fg={palette.plum}
            icon={<Download size={13} color={palette.plum} />}
          />
          <Pressable
            onPress={() => void ordersQuery.refetch()}
            style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <RefreshCw size={15} color={palette.plum} />
          </Pressable>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <KpiGrid
          palette={palette}
          items={[
            { label: 'Total Shown', value: String(kpis.total), accent: palette.textPrimary },
            { label: 'Pending', value: String(kpis.pending), accent: '#B45309' },
            { label: 'In Progress', value: String(kpis.inProg), accent: palette.plum },
            { label: 'Order Value', value: formatBdt(kpis.rev, 'en'), accent: palette.success },
          ]}
        />
        <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Order #, customer, phone, tracking…" />
        <PillTabs
          palette={palette}
          tabs={STATUS_FILTERS.map((s) => ({ key: s, label: s.toUpperCase() }))}
          value={statusFilter as any}
          onChange={(v) => setStatusFilter(v)}
        />
      </View>

      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={ordersQuery.isRefetching} onRefresh={() => void ordersQuery.refetch()} tintColor={palette.plum} />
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
            <Pressable
              onPress={() => setSelectedOrderId(String(item.id))}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.orderNo, { color: palette.textPrimary }]}>#{item.orderNumber || item.id}</Text>
                  <Text style={[styles.customer, { color: palette.textSecondary }]}>
                    {addr.fullName || item.customerName || item.user?.name || 'Guest'}
                    {phone ? ` · ${phone}` : ''}
                  </Text>
                </View>
                <BadgePill label={status.toUpperCase()} tone={status === 'delivered' ? 'success' : status === 'cancelled' ? 'neutral' : 'plum'} />
              </View>

              <View style={adminUiStyles.rowBetween}>
                <Text style={[styles.amount, { color: palette.plum }]}>{formatBdt(total, 'en')}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(item.createdAt)} · COD</Text>
              </View>

              <View style={adminUiStyles.rowWrap}>
                {status === 'pending' && (
                  <MiniActionBtn
                    label="Confirm"
                    onPress={() => statusMut.mutate({ id: String(item.id), status: 'confirmed' })}
                    bg={palette.plumButton}
                    fg="#FFFFFF"
                  />
                )}
                {(status === 'pending' || status === 'confirmed') && (
                  <MiniActionBtn
                    label="Pack"
                    onPress={() => statusMut.mutate({ id: String(item.id), status: 'processing', note: 'Packed for courier' })}
                    bg={palette.goldTint}
                    fg={palette.plum}
                    icon={<PackageCheck size={13} color={palette.plum} />}
                  />
                )}
                <MiniActionBtn
                  label="Courier"
                  onPress={() => setCourierOrder(item)}
                  bg={palette.surfaceMuted}
                  fg={palette.textPrimary}
                  icon={<Truck size={13} color={palette.plum} />}
                />
                <MiniActionBtn
                  label="Invoice"
                  onPress={() => void printOrShareOrderInvoice(item)}
                  bg={palette.surfaceMuted}
                  fg={palette.textPrimary}
                  icon={<FileText size={13} color={palette.plum} />}
                />
                {phone ? (
                  <MiniActionBtn
                    label="Call"
                    onPress={() => void Linking.openURL(`tel:${phone}`)}
                    bg={palette.successSoft}
                    fg={palette.success}
                    icon={<Phone size={13} color={palette.success} />}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />

      {/* Full Order Detail SheetModal */}
      <SheetModal
        visible={Boolean(selectedOrderId)}
        title={`Order #${detailOrder?.orderNumber || selectedOrderId || ''}`}
        palette={palette}
        onClose={() => setSelectedOrderId(null)}
      >
        {detailOrder ? (
          <>
            <AdminCard palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                  {detailOrder.shippingAddress?.fullName || detailOrder.user?.name || 'Guest Customer'}
                </Text>
                <BadgePill label={String(detailOrder.status || 'pending').toUpperCase()} tone="plum" />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                Phone: {detailOrder.shippingAddress?.phone || detailOrder.user?.phone || '—'}{'\n'}
                Address: {[detailOrder.shippingAddress?.addressLine1, detailOrder.shippingAddress?.area, detailOrder.shippingAddress?.city].filter(Boolean).join(', ') || '—'}{'\n'}
                Payment: Cash on Delivery (Online Payment Disabled)
              </Text>
            </AdminCard>

            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Update Status</Text>
              <View style={adminUiStyles.rowWrap}>
                {ORDER_STATUSES.map((st) => {
                  const active = String(detailOrder.status).toLowerCase() === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => statusMut.mutate({ id: String(detailOrder.id), status: st })}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 11.5, fontWeight: '700' }}>
                        {st.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </AdminCard>

            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                Items ({Array.isArray(detailOrder.items) ? detailOrder.items.length : 0})
              </Text>
              {(detailOrder.items || []).map((it: any, i: number) => (
                <View key={String(it.id || i)} style={[adminUiStyles.rowBetween, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 6 }]}>
                  <Text style={{ color: palette.textPrimary, fontSize: 13, flex: 1 }}>
                    {it.product?.titleEn || it.title || it.productTitle || 'Product'} × {it.quantity}
                  </Text>
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 13 }}>
                    {formatBdt(Number(it.subtotal ?? Number(it.unitPrice || it.price || 0) * Number(it.quantity || 1)), 'en')}
                  </Text>
                </View>
              ))}
              <View style={[adminUiStyles.rowBetween, { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 8 }]}>
                <Text style={{ color: palette.textPrimary, fontWeight: '800', fontSize: 15 }}>Total Payable (COD)</Text>
                <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 16 }}>
                  {formatBdt(Number(detailOrder.totalAmount ?? detailOrder.total ?? 0), 'en')}
                </Text>
              </View>
            </AdminCard>

            <View style={adminUiStyles.rowWrap}>
              <LuxuryButton
                label="Book Courier"
                onPress={() => {
                  const target = detailOrder;
                  setSelectedOrderId(null);
                  setCourierOrder(target);
                }}
                style={{ flex: 1 }}
              />
              <LuxuryButton
                label="Print 1-Page PDF"
                variant="outline"
                onPress={() => void printOrShareOrderInvoice(detailOrder)}
                style={{ flex: 1 }}
              />
            </View>
          </>
        ) : (
          <Text style={{ color: palette.textSecondary, textAlign: 'center', paddingVertical: 20 }}>Loading order details…</Text>
        )}
      </SheetModal>

      {/* Book Courier SheetModal */}
      <SheetModal
        visible={Boolean(courierOrder)}
        title={`Book Courier · #${courierOrder?.orderNumber || courierOrder?.id || ''}`}
        palette={palette}
        onClose={() => setCourierOrder(null)}
      >
        <FieldLabel palette={palette} text="Courier Partner" />
        <View style={adminUiStyles.rowWrap}>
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
                    borderColor: palette.border,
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
        {selectedCourier === 'manual' ? (
          <>
            <FieldLabel palette={palette} text="Manual Tracking Code" />
            <FieldInput palette={palette} value={trackingCode} onChangeText={setTrackingCode} placeholder="e.g. BB-TRACK-1001" />
          </>
        ) : null}
        <FieldLabel palette={palette} text="Rider / Dispatch Note" />
        <FieldInput palette={palette} value={courierNote} onChangeText={setCourierNote} placeholder="Optional delivery note…" />
        <LuxuryButton
          label={`Dispatch via ${selectedCourier.toUpperCase()}`}
          loading={courierMut.isPending}
          onPress={() => courierMut.mutate()}
        />
      </SheetModal>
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
  iconBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  orderNo: { fontSize: 15, fontWeight: '800' },
  customer: { fontSize: 12, marginTop: 2 },
  amount: { fontSize: 17, fontWeight: '800' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
});
