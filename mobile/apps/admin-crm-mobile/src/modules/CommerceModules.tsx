import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  DollarSign,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
  XCircle,
  Zap,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../lib/api';
import {
  AdminCard,
  EmptyOrLoading,
  FieldInput,
  FieldLabel,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  SearchBar,
  SheetModal,
  adminUiStyles,
  formatShortDate,
  type AdminPalette,
} from '../components/AdminPrimitives';
import { ReauthModal } from '../components/ReauthModal';
import { exportCsvReport } from '../components/CsvExportHelper';

// ─── #12 DELIVERY MODULE ────────────────────────────────────────────────────
export function DeliveryModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [courier, setCourier] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<any>(null);

  const q = useQuery({
    queryKey: ['admin-delivery', courier, status, search],
    queryFn: () =>
      adminSdk.deliveries({
        ...(courier !== 'all' ? { courier } : {}),
        ...(status !== 'all' ? { status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const trackMut = useMutation({
    mutationFn: (orderId: string) => adminSdk.trackDelivery(orderId),
    onSuccess: (res: any) => {
      Alert.alert('Live Tracking Refreshed', JSON.stringify(res?.status || res?.shipment?.status || 'Updated'));
      void qc.invalidateQueries({ queryKey: ['admin-delivery'] });
    },
    onError: (e: any) => Alert.alert('Track Error', e?.response?.data?.error || e?.message),
  });

  const cancelMut = useMutation({
    mutationFn: (orderId: string) => adminSdk.cancelDelivery(orderId),
    onSuccess: () => {
      setSelected(null);
      Alert.alert('Shipment Cancelled');
      void qc.invalidateQueries({ queryKey: ['admin-delivery'] });
    },
    onError: (e: any) => Alert.alert('Cancel Failed', e?.response?.data?.error || e?.message),
  });

  const shipments: any[] = q.data?.shipments || q.data?.deliveries || (Array.isArray(q.data) ? q.data : []);
  const inTransit = shipments.filter((s) => ['picked_up', 'in_transit', 'out_for_delivery'].includes(String(s.status))).length;
  const delivered = shipments.filter((s) => s.status === 'delivered').length;
  const returned = shipments.filter((s) => s.status === 'returned').length;

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Shipments', value: String(shipments.length), accent: palette.textPrimary },
          { label: 'In Transit', value: String(inTransit), accent: palette.plum },
          { label: 'Delivered', value: String(delivered), accent: palette.success },
          { label: 'Returned', value: String(returned), accent: palette.danger },
        ]}
      />
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Tracking code, order #, recipient…" />
      <PillTabs
        palette={palette}
        value={courier}
        onChange={setCourier}
        tabs={['all', 'steadfast', 'pathao', 'redx', 'paperfly', 'manual'].map((c) => ({ key: c, label: c.toUpperCase() }))}
      />
      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={['all', 'pending_pickup', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'returned', 'cancelled'].map((s) => ({
          key: s,
          label: s.replace(/_/g, ' ').toUpperCase(),
        }))}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {!q.isLoading && shipments.length === 0 ? <EmptyOrLoading palette={palette} message="No shipments found." /> : null}
      {shipments.map((s, idx) => (
        <Pressable key={String(s.id || idx)} onPress={() => setSelected(s)}>
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                {s.trackingNumber || s.trackingCode || `Order #${s.order?.orderNumber || s.orderId}`}
              </Text>
              <BadgePill label={String(s.status || 'pending').replace(/_/g, ' ').toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              Courier: {String(s.courier || s.provider || s.carrier || '—').toUpperCase()} · Recipient: {s.recipientName || s.order?.shippingAddress?.fullName || '—'}
            </Text>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn
                label="Refresh Track"
                onPress={() => trackMut.mutate(String(s.orderId || s.order?.id))}
                bg={palette.goldTint}
                fg={palette.plum}
                icon={<RefreshCw size={12} color={palette.plum} />}
              />
              {s.status !== 'delivered' && s.status !== 'cancelled' && (
                <MiniActionBtn
                  label="Cancel"
                  onPress={() => cancelMut.mutate(String(s.orderId || s.order?.id))}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                />
              )}
            </View>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(selected)} title={`Shipment ${selected?.trackingNumber || selected?.id || ''}`} palette={palette} onClose={() => setSelected(null)}>
        {selected ? (
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>
              Order ID: {selected.orderId}{'\n'}
              Courier: {selected.courier || selected.provider || '—'}{'\n'}
              Status: {selected.status}{'\n'}
              Tracking: {selected.trackingNumber || selected.trackingCode || '—'}{'\n'}
              Updated: {formatShortDate(selected.updatedAt || selected.createdAt)}
            </Text>
          </AdminCard>
        ) : null}
      </SheetModal>
    </View>
  );
}

// ─── #13 RETURNS MODULE (Full 9-Stage RMA + CSV Export + Reauth Refund) ─────
const RMA_STATUSES = [
  'all',
  'requested',
  'approved',
  'pickup_scheduled',
  'in_transit',
  'received',
  'under_review',
  'refund_eligible',
  'refunded',
  'rejected',
  'closed',
] as const;

export function ReturnsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<any>(null);
  const [note, setNote] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('bkash');
  const [reauthOpen, setReauthOpen] = useState(false);

  const q = useQuery({
    queryKey: ['admin-returns-mod', status],
    queryFn: () => adminSdk.returns(status !== 'all' ? { status } : undefined),
  });

  const rows: any[] = q.data?.returns || (Array.isArray(q.data) ? q.data : []);
  const filtered = search.trim()
    ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(search.trim().toLowerCase()))
    : rows;

  const runAction = async (act: string, reauthToken?: string) => {
    if (!active) return;
    const id = String(active.id);
    try {
      if (act === 'approve') await adminSdk.approveReturn(id, note);
      else if (act === 'reject') await adminSdk.rejectReturn(id, note);
      else if (act === 'pickup') await adminSdk.returnCourier(id, { mode: 'assign', courier: 'steadfast', note });
      else if (act === 'received') await adminSdk.returnReceived(id, note);
      else if (act === 'inspect') await adminSdk.returnUnderReview(id, note);
      else if (act === 'eligible') await adminSdk.returnRefundEligible(id, { refundAmount: Number(refundAmount) || 0, note });
      else if (act === 'refund')
        await adminSdk.returnRefundConfirm(id, { amount: Number(refundAmount) || 0, method: refundMethod, notes: note }, reauthToken);
      else if (act === 'close') await adminSdk.returnClose(id, note);
      setActive(null);
      setNote('');
      Alert.alert('RMA Updated', `Return moved via "${act}".`);
      void qc.invalidateQueries({ queryKey: ['admin-returns-mod'] });
    } catch (e: any) {
      Alert.alert('RMA Error', e?.response?.data?.error || e?.message);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Returns & Refunds (RMA)</Text>
        <MiniActionBtn
          label="Export CSV"
          onPress={() =>
            void exportCsvReport(
              'bloomingbuy_returns',
              ['RMA ID', 'Order #', 'Status', 'Reason', 'Refund Amount'],
              filtered.map((r) => [r.id, r.order?.orderNumber || r.orderId, r.status, r.reason || '', r.refundAmount || 0]),
            )
          }
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Download size={13} color={palette.plum} />}
        />
      </View>

      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Requests', value: String(rows.length), accent: palette.textPrimary },
          { label: 'Pending Review', value: String(rows.filter((r) => r.status === 'requested').length), accent: palette.warning },
          { label: 'Refunded', value: String(rows.filter((r) => r.status === 'refunded').length), accent: palette.success },
          { label: 'In Progress', value: String(rows.filter((r) => !['requested', 'refunded', 'rejected', 'closed'].includes(r.status)).length), accent: palette.plum },
        ]}
      />

      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Return ID, order #, reason…" />
      <PillTabs
        palette={palette}
        value={status}
        onChange={setStatus}
        tabs={RMA_STATUSES.map((s) => ({ key: s, label: s.replace(/_/g, ' ').toUpperCase() }))}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((r, idx) => (
        <Pressable
          key={String(r.id || idx)}
          onPress={() => {
            setActive(r);
            setRefundAmount(String(r.refundAmount || r.order?.total || ''));
          }}
        >
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                RMA #{r.id} · Order #{r.order?.orderNumber || r.orderId}
              </Text>
              <BadgePill label={String(r.status || 'requested').replace(/_/g, ' ').toUpperCase()} tone="plum" />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {r.reason || 'Customer return request'} · {formatShortDate(r.createdAt)}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(active)} title={`Manage RMA #${active?.id || ''}`} palette={palette} onClose={() => setActive(null)}>
        <FieldLabel palette={palette} text="Admin Decision / Inspection Note" />
        <FieldInput palette={palette} value={note} onChangeText={setNote} placeholder="Optional note…" />
        <FieldLabel palette={palette} text="Refund Amount (BDT)" />
        <FieldInput palette={palette} value={refundAmount} onChangeText={setRefundAmount} keyboardType="decimal-pad" />
        <FieldLabel palette={palette} text="Refund Method (bkash / nagad / bank)" />
        <FieldInput palette={palette} value={refundMethod} onChangeText={setRefundMethod} />

        <View style={adminUiStyles.rowWrap}>
          <MiniActionBtn label="Approve" onPress={() => void runAction('approve')} bg={palette.successSoft} fg={palette.success} icon={<CheckCircle2 size={12} color={palette.success} />} />
          <MiniActionBtn label="Reject" onPress={() => void runAction('reject')} bg={palette.dangerSoft} fg={palette.danger} icon={<XCircle size={12} color={palette.danger} />} />
          <MiniActionBtn label="Book Pickup" onPress={() => void runAction('pickup')} bg={palette.goldTint} fg={palette.plum} icon={<Truck size={12} color={palette.plum} />} />
          <MiniActionBtn label="Mark Received" onPress={() => void runAction('received')} bg={palette.surfaceMuted} fg={palette.textPrimary} />
          <MiniActionBtn label="Start Inspection" onPress={() => void runAction('inspect')} bg={palette.surfaceMuted} fg={palette.textPrimary} />
          <MiniActionBtn label="Mark Eligible" onPress={() => void runAction('eligible')} bg={palette.goldTint} fg={palette.plum} />
          <MiniActionBtn label="Close" onPress={() => void runAction('close')} bg={palette.surfaceMuted} fg={palette.textSecondary} />
        </View>
        <LuxuryButton label="Confirm Refund Payout (2FA)" onPress={() => setReauthOpen(true)} icon={<DollarSign size={15} color="#FFFFFF" />} />
      </SheetModal>

      <ReauthModal
        visible={reauthOpen}
        title="Confirm RMA Refund Payout"
        onCancel={() => setReauthOpen(false)}
        onVerified={async (token) => {
          setReauthOpen(false);
          await runAction('refund', token);
        }}
      />
    </View>
  );
}

// ─── #14 PAYMENTS MODULE (7 Tabs incl. Mismatch + Mark Paid + Step-Up Refund) ─
export function PaymentsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [repayNote, setRepayNote] = useState('');
  const [reauthOpen, setReauthOpen] = useState(false);

  const q = useQuery({
    queryKey: ['admin-payments', tab],
    queryFn: () =>
      tab === 'mismatch'
        ? adminSdk.paymentMismatches()
        : adminSdk.payments(tab !== 'all' ? { status: tab } : undefined),
  });

  const rows: any[] = q.data?.payments || q.data?.mismatches || q.data?.transactions || (Array.isArray(q.data) ? q.data : []);
  const filtered = search.trim()
    ? rows.filter((p) => JSON.stringify(p).toLowerCase().includes(search.trim().toLowerCase()))
    : rows;

  const markPaid = async (id: string) => {
    try {
      await adminSdk.markPaymentPaid(id);
      Alert.alert('Marked Paid', 'Payment verified & recorded.');
      setSelected(null);
      void qc.invalidateQueries({ queryKey: ['admin-payments'] });
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || e?.message);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Payments Ledger ({filtered.length})</Text>
        <MiniActionBtn
          label="Export CSV"
          onPress={() =>
            void exportCsvReport(
              `bloomingbuy_payments_${tab}`,
              ['Tx ID', 'Order #', 'Method', 'Amount', 'Status'],
              filtered.map((p) => [p.id, p.order?.orderNumber || p.orderId || '', p.method || 'cod', p.amount || 0, p.status || '']),
            )
          }
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Download size={13} color={palette.plum} />}
        />
      </View>

      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Tx ID, order #, method…" />
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={['all', 'pending', 'under_verification', 'success', 'failed', 'refunded', 'mismatch'].map((t) => ({
          key: t,
          label: t.replace(/_/g, ' ').toUpperCase(),
        }))}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((p, idx) => (
        <Pressable
          key={String(p.id || idx)}
          onPress={() => {
            setSelected(p);
            setRefundAmount(String(p.amount || ''));
          }}
        >
          <AdminCard palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
                Order #{p.order?.orderNumber || p.orderId || p.id}
              </Text>
              <BadgePill label={String(p.status || 'pending').toUpperCase()} tone={p.status === 'success' ? 'success' : 'plum'} />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {formatBdt(Number(p.amount || 0), 'en')} · {String(p.method || 'COD').toUpperCase()} · {formatShortDate(p.createdAt)}
            </Text>
          </AdminCard>
        </Pressable>
      ))}

      <SheetModal visible={Boolean(selected)} title={`Payment #${selected?.id || ''}`} palette={palette} onClose={() => setSelected(null)}>
        {selected ? (
          <>
            <AdminCard palette={palette}>
              <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>
                Order: #{selected.order?.orderNumber || selected.orderId}{'\n'}
                Amount: {formatBdt(Number(selected.amount || 0), 'en')}{'\n'}
                Method: {selected.method || 'COD'}{'\n'}
                Status: {selected.status}
              </Text>
            </AdminCard>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Mark as Paid" onPress={() => void markPaid(String(selected.id))} bg={palette.successSoft} fg={palette.success} />
              <MiniActionBtn
                label="Request Repay"
                onPress={() =>
                  void adminSdk.requestPaymentRepay(String(selected.id), repayNote || 'Please re-confirm payment').then(() => {
                    Alert.alert('Repay Requested');
                    setSelected(null);
                  })
                }
                bg={palette.warningSoft}
                fg={palette.warning}
              />
            </View>
            <FieldLabel palette={palette} text="Repay / Refund Note" />
            <FieldInput palette={palette} value={repayNote} onChangeText={setRepayNote} placeholder="Optional note…" />
            <FieldLabel palette={palette} text="Refund Amount (BDT)" />
            <FieldInput palette={palette} value={refundAmount} onChangeText={setRefundAmount} keyboardType="decimal-pad" />
            <LuxuryButton label="Issue Payment Refund (2FA)" onPress={() => setReauthOpen(true)} />
          </>
        ) : null}
      </SheetModal>

      <ReauthModal
        visible={reauthOpen}
        title="Authorize Payment Refund"
        onCancel={() => setReauthOpen(false)}
        onVerified={async (token) => {
          setReauthOpen(false);
          if (!selected) return;
          try {
            await adminSdk.refundPayment(String(selected.id), { amount: Number(refundAmount) || Number(selected.amount || 0), note: repayNote }, token);
            Alert.alert('Refund Issued');
            setSelected(null);
            void qc.invalidateQueries({ queryKey: ['admin-payments'] });
          } catch (e: any) {
            Alert.alert('Refund Failed', e?.response?.data?.error || e?.message);
          }
        }}
      />
    </View>
  );
}

// ─── #15 FINANCE & VAT MODULE (Period Selector + 5 KPIs + Live Simulator) ────
export function FinanceVatModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [days, setDays] = useState<7 | 30 | 90 | 180 | 365>(30);
  const [vatRate, setVatRate] = useState('7.5');
  const [inclusive, setInclusive] = useState(true);
  const [showVatOnCheckout, setShowVatOnCheckout] = useState(false);
  const [gwProvider, setGwProvider] = useState('Future Gateway (COD Active Now)');
  const [gwFee, setGwFee] = useState('2.5');
  const [passThrough, setPassThrough] = useState(false);
  const [reason, setReason] = useState('');
  const [samplePrice, setSamplePrice] = useState('1500');
  const [loadedPol, setLoadedPol] = useState(false);

  const q = useQuery({
    queryKey: ['admin-finance-vat', days],
    queryFn: async () => {
      const [summary, pol] = await Promise.all([
        adminSdk.financeVat(days).catch(() => ({})),
        adminSdk.taxPolicy().catch(() => ({})),
      ]);
      if (!loadedPol && pol) {
        if (pol.tax?.vatRatePercent != null) setVatRate(String(pol.tax.vatRatePercent));
        if (typeof pol.tax?.priceInclusive === 'boolean') setInclusive(pol.tax.priceInclusive);
        if (typeof pol.tax?.showVatOnCheckout === 'boolean') setShowVatOnCheckout(pol.tax.showVatOnCheckout);
        if (pol.gateway?.provider) setGwProvider(String(pol.gateway.provider));
        if (pol.gateway?.feeRatePercent != null) setGwFee(String(pol.gateway.feeRatePercent));
        if (typeof pol.gateway?.passThroughToCustomer === 'boolean') setPassThrough(pol.gateway.passThroughToCustomer);
        setLoadedPol(true);
      }
      return { summary, pol };
    },
  });

  const saveMut = useMutation({
    mutationFn: () =>
      adminSdk.updateTaxPolicy({
        vatRatePercent: Number(vatRate) || 0,
        priceInclusive: inclusive,
        showVatOnCheckout,
        gatewayProvider: gwProvider.trim(),
        gatewayFeeRatePercent: Number(gwFee) || 0,
        passThroughToCustomer: passThrough,
        reason: reason.trim() || 'Admin mobile policy update',
      }),
    onSuccess: () => {
      Alert.alert('Policy Saved', 'Live VAT & pricing rules synced to Storefront Web & Mobile!');
      void qc.invalidateQueries({ queryKey: ['admin-finance-vat'] });
    },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const s: any = q.data?.summary || {};
  const priceNum = Number(samplePrice) || 0;
  const rateNum = Number(vatRate) || 0;
  const simVat = inclusive ? (priceNum * rateNum) / (100 + rateNum) : (priceNum * rateNum) / 100;
  const simNet = inclusive ? priceNum - simVat : priceNum;
  const simTotal = inclusive ? priceNum : priceNum + simVat;

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={String(days)}
        onChange={(v) => setDays(Number(v) as any)}
        tabs={['7', '30', '90', '180', '365'].map((d) => ({ key: d, label: `${d} Days` }))}
      />

      <KpiGrid
        palette={palette}
        items={[
          { label: 'Gross Sales', value: formatBdt(Number(s.grossSales ?? s.totalRevenue ?? 0), 'en'), accent: palette.plum },
          { label: 'Output VAT (Est.)', value: formatBdt(Number(s.outputVat ?? s.totalVat ?? 0), 'en'), accent: palette.gold },
          { label: 'COD Pending', value: formatBdt(Number(s.codPending ?? 0), 'en'), accent: palette.warning },
          { label: 'Settled / Paid', value: formatBdt(Number(s.settledSales ?? s.paidRevenue ?? 0), 'en'), accent: palette.success },
        ]}
      />

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Tax & Pricing Model</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { val: true, title: 'VAT Inclusive', sub: 'Price already includes VAT' },
            { val: false, title: 'VAT Exclusive', sub: 'VAT added at checkout' },
          ].map((opt) => (
            <Pressable
              key={String(opt.val)}
              onPress={() => setInclusive(opt.val)}
              style={{
                flex: 1,
                borderRadius: 12,
                padding: 12,
                borderWidth: 1.5,
                borderColor: inclusive === opt.val ? palette.plum : palette.border,
                backgroundColor: inclusive === opt.val ? palette.goldTint : palette.surfaceMuted,
              }}
            >
              <Text style={{ color: palette.textPrimary, fontWeight: '800', fontSize: 13 }}>{opt.title}</Text>
              <Text style={{ color: palette.textSecondary, fontSize: 11, marginTop: 2 }}>{opt.sub}</Text>
            </Pressable>
          ))}
        </View>

        <FieldLabel palette={palette} text="Standard VAT Rate (%)" />
        <FieldInput palette={palette} value={vatRate} onChangeText={setVatRate} keyboardType="decimal-pad" />
        <View style={adminUiStyles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Show &quot;Includes VAT&quot; on Checkout</Text>
            <Text style={{ color: palette.textSecondary, fontSize: 11, marginTop: 2 }}>
              OFF hides it on checkout while keeping VAT active on invoices.
            </Text>
          </View>
          <Switch value={showVatOnCheckout} onValueChange={setShowVatOnCheckout} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <FieldLabel palette={palette} text="Future Online Payment Gateway Label" />
        <FieldInput palette={palette} value={gwProvider} onChangeText={setGwProvider} />
        <FieldLabel palette={palette} text="Future Gateway Fee (%)" />
        <FieldInput palette={palette} value={gwFee} onChangeText={setGwFee} keyboardType="decimal-pad" />
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Pass Gateway Fee to Customer</Text>
          <Switch value={passThrough} onValueChange={setPassThrough} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <FieldLabel palette={palette} text="Audit Reason (optional)" />
        <FieldInput palette={palette} value={reason} onChangeText={setReason} placeholder="e.g. FY26 VAT rate adjustment" />
        <LuxuryButton label="Save Finance & VAT Policy" loading={saveMut.isPending} onPress={() => saveMut.mutate()} />
      </AdminCard>

      {/* Interactive Live Storefront Checkout Preview */}
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Live Storefront Checkout Preview</Text>
        <FieldLabel palette={palette} text="Sample Product Price (৳)" />
        <FieldInput palette={palette} value={samplePrice} onChangeText={setSamplePrice} keyboardType="decimal-pad" />
        <View style={{ backgroundColor: palette.surfaceMuted, borderRadius: 12, padding: 12, gap: 6 }}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={{ color: palette.textSecondary, fontSize: 12.5 }}>Net Product Value</Text>
            <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{formatBdt(simNet, 'en')}</Text>
          </View>
          <View style={adminUiStyles.rowBetween}>
            <Text style={{ color: palette.textSecondary, fontSize: 12.5 }}>VAT ({rateNum}% · {inclusive ? 'Included' : 'Added'})</Text>
            <Text style={{ color: palette.gold, fontWeight: '700' }}>{formatBdt(simVat, 'en')}</Text>
          </View>
          <View style={[adminUiStyles.rowBetween, { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 6 }]}>
            <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>Customer Pays (COD)</Text>
            <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 15 }}>{formatBdt(simTotal, 'en')}</Text>
          </View>
        </View>
      </AdminCard>
    </View>
  );
}

// ─── #16 COUPONS MODULE ─────────────────────────────────────────────────────
export function CouponsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'all' | 'active' | 'inactive'>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'fixed' | 'free_shipping'>('percent');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [maxUses, setMaxUses] = useState('');
  const [maxUsesPerUser, setMaxUsesPerUser] = useState('');
  const [loggedInOnly, setLoggedInOnly] = useState<'all' | 'members'>('all');

  const q = useQuery({ queryKey: ['admin-coupons'], queryFn: () => adminSdk.coupons() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-coupons'] });

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        code: code.trim().toUpperCase(),
        type,
        value: type === 'free_shipping' ? 0 : Number(value) || 0,
        minOrder: Number(minOrder) || 0,
        maxUses: maxUses.trim() ? Math.max(1, Number(maxUses)) : null,
        maxUsesPerUser: maxUsesPerUser.trim() ? Math.max(1, Number(maxUsesPerUser)) : null,
        loggedInOnly: loggedInOnly === 'members',
        active: true,
      };
      return editing ? adminSdk.updateCoupon(editing.id, payload) : adminSdk.createCoupon(payload);
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); invalidate(); },
    onError: (e: any) => Alert.alert('Coupon Error', e?.response?.data?.error || e?.message),
  });

  const rows: any[] = q.data?.coupons || (Array.isArray(q.data) ? q.data : []);
  const filtered = rows.filter((c) => {
    if (tab === 'active' && !c.active) return false;
    if (tab === 'inactive' && c.active) return false;
    if (search.trim() && !JSON.stringify(c).toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const openEditor = (c?: any) => {
    setEditing(c || null);
    setCode(c?.code || '');
    setType(c?.type || 'percent');
    setValue(String(c?.value ?? 10));
    setMinOrder(String(c?.minOrder ?? 0));
    setMaxUses(c?.maxUses != null ? String(c.maxUses) : '');
    setMaxUsesPerUser(c?.maxUsesPerUser != null ? String(c.maxUsesPerUser) : '');
    setLoggedInOnly(c?.loggedInOnly ? 'members' : 'all');
    setModalOpen(true);
  };

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Active Coupons', value: String(rows.filter((c) => c.active).length), accent: palette.success },
          { label: 'Total Usage', value: String(rows.reduce((s, c) => s + Number(c.usedCount ?? c.uses ?? 0), 0)), accent: palette.plum },
          { label: 'Total Campaigns', value: String(rows.length), accent: palette.textPrimary },
          { label: 'Inactive', value: String(rows.filter((c) => !c.active).length), accent: palette.textMuted },
        ]}
      />
      <View style={adminUiStyles.rowBetween}>
        <View style={{ flex: 1 }}>
          <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search coupon code…" />
        </View>
        <MiniActionBtn label="New" onPress={() => openEditor()} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
      </View>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'active', label: 'Active' },
          { key: 'inactive', label: 'Inactive' },
        ]}
      />

      {filtered.map((c, idx) => (
        <AdminCard key={String(c.id || idx)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.plum }]}>{c.code}</Text>
                <BadgePill
                  label={c.loggedInOnly ? 'Members Only' : 'All Shoppers'}
                  tone={c.loggedInOnly ? 'gold' : 'success'}
                />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                {c.type === 'free_shipping' ? 'FREE SHIPPING' : c.type === 'percent' ? `${c.value}% OFF` : `${formatBdt(Number(c.value || 0), 'en')} OFF`} · Min: {formatBdt(Number(c.minOrder || 0), 'en')} · Used: {c.usedCount ?? 0}{c.maxUses ? `/${c.maxUses}` : ''}{c.maxUsesPerUser ? ` · ${c.maxUsesPerUser}/cust` : ''}
              </Text>
            </View>
            <Switch
              value={Boolean(c.active)}
              onValueChange={(v) => void adminSdk.updateCoupon(c.id, { active: v }).then(invalidate)}
              trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
            />
          </View>
          <View style={adminUiStyles.rowWrap}>
            <MiniActionBtn label="Edit" onPress={() => openEditor(c)} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
            <MiniActionBtn
              label=""
              onPress={() => void adminSdk.deleteCoupon(c.id).then(invalidate)}
              bg={palette.dangerSoft}
              fg={palette.danger}
              icon={<Trash2 size={13} color={palette.danger} />}
            />
          </View>
        </AdminCard>
      ))}

      <SheetModal visible={modalOpen} title={editing ? 'Edit Coupon' : 'Create Coupon'} palette={palette} onClose={() => setModalOpen(false)}>
        <FieldLabel palette={palette} text="Coupon Code *" />
        <FieldInput palette={palette} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="BLOOM15" />
        <FieldLabel palette={palette} text="Discount Type" />
        <PillTabs
          palette={palette}
          value={type}
          onChange={setType}
          tabs={[
            { key: 'percent', label: 'Percent %' },
            { key: 'fixed', label: 'Fixed BDT' },
            { key: 'free_shipping', label: 'Free Shipping' },
          ]}
        />
        {type !== 'free_shipping' && (
          <>
            <FieldLabel palette={palette} text="Value" />
            <FieldInput palette={palette} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
          </>
        )}
        <FieldLabel palette={palette} text="Minimum Order (BDT)" />
        <FieldInput palette={palette} value={minOrder} onChangeText={setMinOrder} keyboardType="decimal-pad" />
        <FieldLabel palette={palette} text="Max Total Uses (blank = unlimited)" />
        <FieldInput palette={palette} value={maxUses} onChangeText={setMaxUses} keyboardType="numeric" placeholder="Unlimited" />
        <FieldLabel palette={palette} text="Max Uses Per Customer (e.g. 1 for first order)" />
        <FieldInput palette={palette} value={maxUsesPerUser} onChangeText={setMaxUsesPerUser} keyboardType="numeric" placeholder="Unlimited per customer" />
        <FieldLabel palette={palette} text="Customer Eligibility" />
        <PillTabs
          palette={palette}
          value={loggedInOnly}
          onChange={setLoggedInOnly}
          tabs={[
            { key: 'all', label: 'Everyone (Logged-in & Guest)' },
            { key: 'members', label: 'Members Only' },
          ]}
        />
        <LuxuryButton label="Save Coupon" loading={saveMut.isPending} disabled={!code.trim()} onPress={() => saveMut.mutate()} />
      </SheetModal>
    </View>
  );
}

// ─── #17 BLOOM POINTS & REFERRAL TRACKING MODULE ────────────────────────────
export function BloomPointsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'loyalty' | 'referrals'>('loyalty');
  const [search, setSearch] = useState('');
  const [adjustUser, setAdjustUser] = useState<any>(null);
  const [pointsDelta, setPointsDelta] = useState('100');
  const [note, setNote] = useState('Admin loyalty bonus');

  const loyaltyQ = useQuery({ queryKey: ['admin-bloom-points'], queryFn: () => adminSdk.obPointsOverview() });
  const refQ = useQuery({
    queryKey: ['admin-referrals', search],
    queryFn: () => adminSdk.referrals(search.trim() || undefined),
    enabled: tab === 'referrals',
  });

  const adjustMut = useMutation({
    mutationFn: () => adminSdk.adjustObPoints({ userId: String(adjustUser.id || adjustUser.userId), points: Number(pointsDelta) || 0, note }),
    onSuccess: () => {
      setAdjustUser(null);
      Alert.alert('Bloom Points Updated');
      void qc.invalidateQueries({ queryKey: ['admin-bloom-points'] });
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const users: any[] = loyaltyQ.data?.users || loyaltyQ.data?.customers || (Array.isArray(loyaltyQ.data) ? loyaltyQ.data : []);
  const filteredUsers = search.trim()
    ? users.filter((u) => JSON.stringify(u).toLowerCase().includes(search.trim().toLowerCase()))
    : users;

  const refData: any = refQ.data || {};
  const signups: any[] = refData.signups || refData.referrals || [];
  const leaders: any[] = refData.leaderboard || refData.topReferrers || [];

  return (
    <View style={{ gap: 12 }}>
      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'loyalty', label: 'Loyalty Points' },
          { key: 'referrals', label: 'Referral Tracking' },
        ]}
      />
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search customer name, email, code…" />

      {tab === 'loyalty' ? (
        <>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Bronze Members', value: String(users.filter((u) => String(u.tier || 'Bronze') === 'Bronze').length), accent: '#9A6B4C' },
              { label: 'Silver Members', value: String(users.filter((u) => String(u.tier) === 'Silver').length), accent: palette.textSecondary },
              { label: 'Gold Members', value: String(users.filter((u) => String(u.tier) === 'Gold').length), accent: palette.gold },
              { label: 'Total Tracked', value: String(users.length), accent: palette.plum },
            ]}
          />
          {filteredUsers.map((u, idx) => (
            <AdminCard key={String(u.id || u.userId || idx)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{u.name || u.email || 'Customer'}</Text>
                  <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                    {u.email || u.phone || ''} · Spend: {formatBdt(Number(u.lifetimeSpend || 0), 'en')}
                  </Text>
                </View>
                <BadgePill label={String(u.tier || 'Bronze').toUpperCase()} tone="gold" />
              </View>
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 15 }}>
                  {Number(u.pointsBalance ?? u.balance ?? 0).toLocaleString()} Bloom Points
                </Text>
                <MiniActionBtn label="Adjust" onPress={() => setAdjustUser(u)} bg={palette.goldTint} fg={palette.plum} />
              </View>
            </AdminCard>
          ))}
        </>
      ) : (
        <>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Active Codes', value: String(refData.summary?.activeCodes ?? refData.activeCodes ?? 0), accent: palette.plum },
              { label: 'Link Clicks', value: String(refData.summary?.totalClicks ?? refData.totalClicks ?? 0), accent: palette.textPrimary },
              { label: 'Referred Signups', value: String(refData.summary?.totalSignups ?? signups.length), accent: palette.success },
              { label: 'Points Awarded', value: String(refData.summary?.totalPointsAwarded ?? 0), accent: palette.gold },
            ]}
          />
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Top Referrers Leaderboard</Text>
            {leaders.length === 0 ? (
              <EmptyOrLoading palette={palette} message="No referrers yet." />
            ) : (
              leaders.map((l, i) => (
                <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
                  <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>
                    #{i + 1} {l.name || l.email} ({l.code})
                  </Text>
                  <Text style={{ color: palette.plum, fontWeight: '800' }}>{l.signups ?? l.count ?? 0} signups</Text>
                </View>
              ))
            )}
          </AdminCard>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Referral Signups History</Text>
            {signups.length === 0 ? (
              <EmptyOrLoading palette={palette} message="No referred signups recorded yet." />
            ) : (
              signups.map((s, i) => (
                <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 13 }}>{s.referredName || s.referredEmail || 'New Shopper'}</Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                      Referred by {s.referrerName || s.code} · {formatShortDate(s.createdAt)}
                    </Text>
                  </View>
                  <BadgePill label={`+${s.pointsAwarded ?? 200} PTS`} tone="success" />
                </View>
              ))
            )}
          </AdminCard>
        </>
      )}

      <SheetModal visible={Boolean(adjustUser)} title={`Adjust Bloom Points · ${adjustUser?.name || ''}`} palette={palette} onClose={() => setAdjustUser(null)}>
        <FieldLabel palette={palette} text="Points Delta (+ or -)" />
        <FieldInput palette={palette} value={pointsDelta} onChangeText={setPointsDelta} keyboardType="numeric" placeholder="e.g. 200 or -50" />
        <FieldLabel palette={palette} text="Audit Note" />
        <FieldInput palette={palette} value={note} onChangeText={setNote} />
        <LuxuryButton label="Apply Adjustment" loading={adjustMut.isPending} onPress={() => adjustMut.mutate()} />
      </SheetModal>
    </View>
  );
}

// ─── #18 FLASH SALES MODULE ─────────────────────────────────────────────────
export function FlashSalesModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [hours, setHours] = useState('24');
  const [report, setReport] = useState<any>(null);

  const q = useQuery({ queryKey: ['admin-flash-sales'], queryFn: () => adminSdk.flashSales() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-flash-sales'] });

  const createMut = useMutation({
    mutationFn: () => {
      const start = new Date(Date.now() + 15 * 60_000);
      const end = new Date(start.getTime() + (Number(hours) || 24) * 3600_000);
      return adminSdk.createFlashSale({
        name: name.trim(),
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        items: [],
        save_as_draft: true,
      });
    },
    onSuccess: () => { setCreateOpen(false); setName(''); Alert.alert('Draft Campaign Created'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const rows: any[] = q.data?.campaigns || q.data?.flashSales || (Array.isArray(q.data) ? q.data : []);
  const filtered = filter === 'all' ? rows : rows.filter((c) => String(c.status).toLowerCase() === filter);

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Flash Sales ({rows.length})</Text>
        <MiniActionBtn label="New Draft" onPress={() => setCreateOpen(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Zap size={13} color="#FFFFFF" />} />
      </View>

      <PillTabs
        palette={palette}
        value={filter}
        onChange={setFilter}
        tabs={['all', 'draft', 'scheduled', 'running', 'completed'].map((s) => ({
          key: s,
          label: s.toUpperCase(),
          badge: s === 'all' ? rows.length : rows.filter((c) => c.status === s).length,
        }))}
      />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((c, idx) => {
        const id = String(c.id || idx);
        return (
          <AdminCard key={id} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{c.name || `Campaign #${id}`}</Text>
              <BadgePill label={String(c.status || 'draft').toUpperCase()} tone={c.status === 'running' ? 'success' : 'plum'} />
            </View>
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
              {formatShortDate(c.startsAt || c.starts_at)} → {formatShortDate(c.endsAt || c.ends_at)} · {c.items?.length ?? c._count?.items ?? 0} products
            </Text>
            <View style={adminUiStyles.rowWrap}>
              {c.status === 'draft' && (
                <MiniActionBtn
                  label="Schedule"
                  onPress={() => void adminSdk.scheduleFlashSale(id).then(() => { Alert.alert('Scheduled'); invalidate(); }).catch((e) => Alert.alert('Error', e?.response?.data?.error || e?.message))}
                  bg={palette.successSoft}
                  fg={palette.success}
                />
              )}
              {c.status === 'running' && (
                <MiniActionBtn
                  label="End Now"
                  onPress={() => void adminSdk.completeFlashSale(id).then(invalidate)}
                  bg={palette.warningSoft}
                  fg={palette.warning}
                />
              )}
              <MiniActionBtn
                label="Sales Report"
                onPress={() => void adminSdk.flashSaleReport(id).then(setReport).catch((e) => Alert.alert('Report', e?.message))}
                bg={palette.goldTint}
                fg={palette.plum}
              />
              {c.status === 'draft' && (
                <MiniActionBtn
                  label=""
                  onPress={() => void adminSdk.deleteFlashSale(id).then(invalidate)}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              )}
            </View>
          </AdminCard>
        );
      })}

      <SheetModal visible={createOpen} title="Create Flash Sale Draft" palette={palette} onClose={() => setCreateOpen(false)}>
        <FieldLabel palette={palette} text="Campaign Name *" />
        <FieldInput palette={palette} value={name} onChangeText={setName} placeholder="e.g. Weekend Glow Flash Sale" />
        <FieldLabel palette={palette} text="Duration (Hours)" />
        <FieldInput palette={palette} value={hours} onChangeText={setHours} keyboardType="numeric" />
        <LuxuryButton label="Create Draft Campaign" loading={createMut.isPending} disabled={!name.trim()} onPress={() => createMut.mutate()} />
      </SheetModal>

      <SheetModal visible={Boolean(report)} title="Flash Sale Report" palette={palette} onClose={() => setReport(null)}>
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.subText, { color: palette.textPrimary }]}>
            {JSON.stringify(report?.summary || report || {}, null, 2)}
          </Text>
        </AdminCard>
      </SheetModal>
    </View>
  );
}
