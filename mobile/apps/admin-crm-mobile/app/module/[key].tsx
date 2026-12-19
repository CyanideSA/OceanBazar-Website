import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BellRing, CheckCircle2, Pin, XCircle } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

const TITLES: Record<string, string> = {
  wholesale: 'Wholesale Applications',
  'finance-vat': 'Finance & VAT Policy',
  blog: 'Blooming Blog Manager',
  brands: 'Brands & Trust Badges',
  'flash-sales': 'Flash Campaigns',
  coupons: 'Coupons & Discounts',
  customers: 'Customers 360',
  'brevo-email': 'Brevo Email Logs',
  'audit-logs': 'Security & Audit Logs',
  'mobile-releases': 'Mobile App Updates Control',
};

export default function AdminModuleScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const moduleKey = String(key || 'wholesale');
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [vatRate, setVatRate] = useState('5');
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [releaseApp, setReleaseApp] = useState<'store' | 'admin'>('store');
  const [latestVersion, setLatestVersion] = useState('1.0.0');
  const [minVersion, setMinVersion] = useState('1.0.0');
  const [forceUpdate, setForceUpdate] = useState(false);
  const [releaseNotesEn, setReleaseNotesEn] = useState('');

  const dataQuery = useQuery({
    queryKey: ['admin-module', moduleKey],
    queryFn: async () => {
      switch (moduleKey) {
        case 'wholesale':
          return adminSdk.wholesaleApplications();
        case 'finance-vat': {
          const res = await adminSdk.financeVat();
          if (res?.policy?.vatRatePercent != null) setVatRate(String(res.policy.vatRatePercent));
          if (typeof res?.policy?.taxInclusive === 'boolean') setTaxInclusive(res.policy.taxInclusive);
          return res;
        }
        case 'blog':
          return adminSdk.blogPosts({ limit: 40 });
        case 'brands':
          return adminSdk.brands();
        case 'flash-sales':
          return adminSdk.flashSales();
        case 'coupons':
          return adminSdk.coupons();
        case 'customers':
          return adminSdk.customers({ limit: 40 });
        case 'brevo-email':
          return adminSdk.brevoEmails();
        case 'audit-logs':
          return adminSdk.auditLogs();
        case 'mobile-releases': {
          const res = await adminSdk.mobileConfig();
          const current = res?.releases?.find((r: any) => (r.app || r.appKey) === releaseApp);
          if (current) {
            setLatestVersion(current.latestVersion || '1.0.0');
            setMinVersion(current.minVersion || '1.0.0');
            setForceUpdate(Boolean(current.forceUpdate));
            setReleaseNotesEn(current.releaseNotesEn || '');
          }
          return res;
        }
        default:
          return {};
      }
    },
  });

  const approveWholesaleMut = useMutation({
    mutationFn: (id: string) => adminSdk.approveWholesale(id),
    onSuccess: () => {
      Alert.alert('Approved', 'Customer now has Personal | Wholesale mode unlocked in the mobile app.');
      void qc.invalidateQueries({ queryKey: ['admin-module', 'wholesale'] });
    },
  });

  const revokeWholesaleMut = useMutation({
    mutationFn: (id: string) => adminSdk.revokeWholesale(id),
    onSuccess: () => {
      Alert.alert('Revoked', 'Customer returned to Personal mode.');
      void qc.invalidateQueries({ queryKey: ['admin-module', 'wholesale'] });
    },
  });

  const saveVatMut = useMutation({
    mutationFn: () =>
      adminSdk.updateVatPolicy({
        vatRatePercent: Number(vatRate) || 0,
        taxInclusive,
      }),
    onSuccess: () => Alert.alert('Saved', 'VAT policy updated across Storefront Web & Mobile apps.'),
    onError: (err: any) => Alert.alert('Failed', err?.response?.data?.error || err?.message),
  });

  const togglePinMut = useMutation({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) => adminSdk.toggleBlogPin(id, isPinned),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-module', 'blog'] }),
  });

  const saveReleaseMut = useMutation({
    mutationFn: () =>
      adminSdk.updateMobileConfig(releaseApp, {
        latestVersion,
        minVersion,
        forceUpdate,
        releaseNotesEn,
      }),
    onSuccess: () => {
      Alert.alert('Published', `Mobile release config saved for ${releaseApp.toUpperCase()} app.`);
      void qc.invalidateQueries({ queryKey: ['admin-module', 'mobile-releases'] });
    },
    onError: (err: any) => Alert.alert('Save Failed', err?.response?.data?.error || err?.message),
  });

  const testPushMut = useMutation({
    mutationFn: () => adminSdk.testPush(),
    onSuccess: (res: any) => Alert.alert('Push Result', JSON.stringify(res?.result || res)),
    onError: (err: any) => Alert.alert('Push Error', err?.response?.data?.error || err?.message),
  });

  const raw: any = dataQuery.data;
  const list: Array<Record<string, any>> = Array.isArray(raw)
    ? raw
    : raw?.applications ||
      raw?.posts ||
      raw?.brands ||
      raw?.campaigns ||
      raw?.flashSales ||
      raw?.coupons ||
      raw?.customers ||
      raw?.logs ||
      raw?.releases ||
      raw?.data ||
      [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={[styles.topBar, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.title, { color: palette.textPrimary }]}>{TITLES[moduleKey] || moduleKey}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={dataQuery.isRefetching}
            onRefresh={() => void dataQuery.refetch()}
            tintColor={palette.plum}
          />
        }
      >
        {moduleKey === 'finance-vat' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Live VAT Policy Control</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Applies instantaneously to Checkout & Cart on Storefront Web and Mobile.
            </Text>
            <Text style={[styles.label, { color: palette.textPrimary }]}>VAT Rate (%)</Text>
            <TextInput
              value={vatRate}
              onChangeText={setVatRate}
              keyboardType="decimal-pad"
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.textPrimary }]}>Prices are VAT Inclusive</Text>
              <Switch
                value={taxInclusive}
                onValueChange={setTaxInclusive}
                trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
              />
            </View>
            <LuxuryButton
              label="Save VAT Policy"
              loading={saveVatMut.isPending}
              onPress={() => saveVatMut.mutate()}
            />
          </View>
        )}

        {moduleKey === 'mobile-releases' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>OTA & Store Update Controller</Text>
            <View style={styles.rowGap}>
              {(['store', 'admin'] as const).map((k) => {
                const active = releaseApp === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => {
                      setReleaseApp(k);
                      const found = list.find((r) => (r.app || r.appKey) === k);
                      if (found) {
                        setLatestVersion(found.latestVersion || '1.0.0');
                        setMinVersion(found.minVersion || '1.0.0');
                        setForceUpdate(Boolean(found.forceUpdate));
                        setReleaseNotesEn(found.releaseNotesEn || '');
                      }
                    }}
                    style={[
                      styles.pillBtn,
                      {
                        backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                        borderColor: active ? palette.plumButton : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontWeight: '700', fontSize: 12 }}>
                      {k === 'store' ? 'Storefront App' : 'Admin CRM App'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.textPrimary }]}>Latest Version</Text>
            <TextInput
              value={latestVersion}
              onChangeText={setLatestVersion}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <Text style={[styles.label, { color: palette.textPrimary }]}>Minimum Required Version</Text>
            <TextInput
              value={minVersion}
              onChangeText={setMinVersion}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <Text style={[styles.label, { color: palette.textPrimary }]}>Release Notes (English)</Text>
            <TextInput
              value={releaseNotesEn}
              onChangeText={setReleaseNotesEn}
              multiline
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border, minHeight: 72 }]}
            />
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.textPrimary }]}>Force Update Gate</Text>
              <Switch
                value={forceUpdate}
                onValueChange={setForceUpdate}
                trackColor={{ false: '#D6C6DC', true: '#B42318' }}
              />
            </View>
            <LuxuryButton
              label="Save Release Config"
              loading={saveReleaseMut.isPending}
              onPress={() => saveReleaseMut.mutate()}
            />
            <LuxuryButton
              label="Send Test Push to Admin Devices"
              variant="outline"
              loading={testPushMut.isPending}
              onPress={() => testPushMut.mutate()}
              icon={<BellRing size={16} color="#4B004B" />}
            />
          </View>
        )}

        {list.map((item, idx) => {
          const id = String(item.id || idx);
          return (
            <View key={id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={2}>
                  {item.titleEn || item.businessName || item.name || item.code || item.subject || item.action || item.appKey || `#${id}`}
                </Text>
                {item.status ? <BadgePill label={String(item.status).toUpperCase()} tone="plum" /> : null}
              </View>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                {item.email || item.excerptEn || item.recipient || item.slug || item.description || item.latestVersion || ''}
              </Text>

              {moduleKey === 'wholesale' && (
                <View style={styles.rowGap}>
                  <Pressable
                    onPress={() => approveWholesaleMut.mutate(id)}
                    style={[styles.miniAction, { backgroundColor: palette.successSoft }]}
                  >
                    <CheckCircle2 size={15} color={palette.success} />
                    <Text style={{ color: palette.success, fontWeight: '700', fontSize: 12 }}>Approve</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => revokeWholesaleMut.mutate(id)}
                    style={[styles.miniAction, { backgroundColor: palette.dangerSoft }]}
                  >
                    <XCircle size={15} color={palette.danger} />
                    <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Revoke</Text>
                  </Pressable>
                </View>
              )}

              {moduleKey === 'blog' && (
                <View style={styles.rowGap}>
                  <Pressable
                    onPress={() => togglePinMut.mutate({ id, isPinned: !item.isPinned })}
                    style={[styles.miniAction, { backgroundColor: palette.goldTint }]}
                  >
                    <Pin size={14} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                      {item.isPinned ? 'Unpin Post' : 'Pin to Top'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}

        {list.length === 0 && moduleKey !== 'finance-vat' && moduleKey !== 'mobile-releases' && (
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            {dataQuery.isLoading ? 'Loading records…' : 'No records found.'}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', flex: 1 },
  scroll: { padding: 16, gap: 12, paddingBottom: 36 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  pillBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  miniAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
});
