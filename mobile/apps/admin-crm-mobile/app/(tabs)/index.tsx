import React, { useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BellRing,
  Box,
  Cpu,
  PlusCircle,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { AdminAreaChart, AdminDonutChart } from '../../src/components/AdminCharts';
import { AdminProfileAvatar } from '../../src/components/AdminProfileAvatar';
import { AdminCard, KpiGrid, adminUiStyles, formatShortDate } from '../../src/components/AdminPrimitives';

const BRAND_LOGO = require('../../assets/bloomingbuy-logo.png');

export default function AdminDashboardScreen() {
  const router = useRouter();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [salesDays, setSalesDays] = useState<7 | 30>(7);
  const [activityLimit, setActivityLimit] = useState(10);

  const overviewQ = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminSdk.overview().catch(() => ({})),
    refetchInterval: 45_000,
  });
  const liveQ = useQuery({
    queryKey: ['admin-live-snapshot'],
    queryFn: () => adminSdk.liveSnapshot().catch(() => ({})),
    refetchInterval: 30_000,
  });
  const salesQ = useQuery({
    queryKey: ['admin-dashboard-sales', salesDays],
    queryFn: () => adminSdk.salesAnalytics({ days: Math.max(salesDays, 30) }).catch(() => ({})),
  });
  const funnelQ = useQuery({
    queryKey: ['admin-dashboard-funnel'],
    queryFn: () => adminSdk.orderFunnel().catch(() => ({})),
  });
  const recentOrdersQ = useQuery({
    queryKey: ['admin-dashboard-orders'],
    queryFn: () => adminSdk.orders({ limit: 8 }).catch(() => ({})),
  });
  const activityQ = useQuery({
    queryKey: ['admin-dashboard-activity', activityLimit],
    queryFn: () => adminSdk.activityFeed({ page: 1, limit: activityLimit }).catch(() => ({})),
  });
  const insightsQ = useQuery({
    queryKey: ['admin-dashboard-insights'],
    queryFn: () => adminSdk.aiInsights().catch(() => null),
  });
  const unreadQ = useQuery({
    queryKey: ['admin-unread-notifs'],
    queryFn: () => adminSdk.unreadNotificationsCount().catch(() => ({ count: 0 })),
    refetchInterval: 30_000,
  });

  const refreshAll = () => {
    void overviewQ.refetch();
    void liveQ.refetch();
    void salesQ.refetch();
    void funnelQ.refetch();
    void recentOrdersQ.refetch();
    void activityQ.refetch();
    void insightsQ.refetch();
    void unreadQ.refetch();
  };

  const ov: Record<string, any> = overviewQ.data || {};
  const lv: Record<string, any> = liveQ.data || {};
  const unreadNotifs = Number(unreadQ.data?.count ?? unreadQ.data?.unreadCount ?? 0);

  const paidRevenue = Number(ov.totalRevenue ?? lv.totalRevenue ?? 0);
  const grossPipeline = Number(ov.grossOrderValue ?? paidRevenue);
  const totalOrders = Number(lv.totalOrders ?? ov.totalOrders ?? 0);
  const pendingOrders = Number(lv.pendingOrders ?? ov.pendingOrders ?? 0);
  const totalCustomers = Number(lv.totalUsers ?? ov.totalUsers ?? ov.totalCustomers ?? 0);
  const lowStock = Number(lv.lowStockCount ?? ov.lowStockCount ?? 0);

  // Sales chart points
  const rawSeries: any[] = Array.isArray(salesQ.data)
    ? salesQ.data
    : salesQ.data?.daily || salesQ.data?.series || salesQ.data?.data || [];
  const salesPoints = rawSeries.slice(-salesDays).map((r) => ({
    label: String(r.date || r.day || r.label || '').slice(5, 10),
    value: Number(r.revenue ?? r.total ?? r.amount ?? 0),
  }));

  // Order distribution donut
  const funnelRaw: Record<string, any> = funnelQ.data?.funnel || funnelQ.data?.counts || funnelQ.data || {};
  const donutSlices = Object.entries(funnelRaw)
    .filter(([k, v]) => typeof v === 'number' && v > 0 && !['total', 'totalOrders'].includes(k))
    .map(([k, v]) => ({
      label: k.replace(/_/g, ' '),
      value: Number(v),
    }));

  const recentOrders: any[] = Array.isArray(recentOrdersQ.data)
    ? recentOrdersQ.data
    : recentOrdersQ.data?.orders || recentOrdersQ.data?.data || [];
  const activities: any[] = Array.isArray(activityQ.data)
    ? activityQ.data
    : activityQ.data?.items || activityQ.data?.activities || activityQ.data?.data || [];
  const insights: Record<string, any> | null = insightsQ.data || null;

  const isRefreshing = overviewQ.isRefetching || salesQ.isRefetching || recentOrdersQ.isRefetching;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshAll} tintColor={palette.plum} />}
      >
        {/* Executive Header with Logo, Profile Avatar (Upload/Delete), Refresh & Alerts */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.logoWrap}>
              <Image source={BRAND_LOGO} style={{ width: 126, height: 32 }} resizeMode="contain" />
            </View>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Executive Dashboard · {admin?.name || admin?.username}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={refreshAll}
              style={[styles.iconCircle, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <RefreshCw size={17} color={palette.plum} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/module/notifications')}
              style={[styles.iconCircle, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <BellRing size={17} color={palette.plum} />
              {unreadNotifs > 0 ? (
                <View style={styles.badgeDot}>
                  <Text style={styles.badgeDotText}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text>
                </View>
              ) : null}
            </Pressable>
            <AdminProfileAvatar size={40} />
          </View>
        </View>

        {/* Primary CTA */}
        <View style={styles.ctaRow}>
          {hasAdminPermission(admin?.role, 'products', 'edit') ? (
            <LuxuryButton
              label="New Product"
              onPress={() => router.push('/product-editor')}
              icon={<PlusCircle size={16} color="#FFFFFF" />}
              style={{ flex: 1 }}
            />
          ) : null}
          <LuxuryButton
            label="Analytics"
            variant="outline"
            onPress={() => router.push('/module/analytics')}
            style={{ flex: 1 }}
          />
        </View>

        {/* 4 Executive KPI Cards */}
        <KpiGrid
          palette={palette}
          items={[
            {
              label: paidRevenue > 0 ? 'Revenue (Paid)' : 'Order Pipeline',
              value: formatBdt(paidRevenue > 0 ? paidRevenue : grossPipeline, 'en'),
              sub: `Gross: ${formatBdt(grossPipeline, 'en')}`,
              accent: palette.plum,
              onPress: () => router.push('/module/finance-vat'),
            },
            {
              label: 'Total Orders',
              value: totalOrders.toLocaleString(),
              sub: `${pendingOrders} pending action`,
              accent: '#B45309',
              onPress: () => router.push('/(tabs)/orders'),
            },
            {
              label: 'Customers',
              value: totalCustomers.toLocaleString(),
              sub: 'Retail & Wholesale',
              accent: palette.success,
              onPress: () => router.push('/module/customers'),
            },
            {
              label: 'Low Stock',
              value: lowStock.toLocaleString(),
              sub: `${lv.activeChats ?? 0} chats · ${lv.pendingReturns ?? 0} RMAs`,
              accent: palette.danger,
              onPress: () => router.push('/(tabs)/catalog'),
            },
          ]}
        />

        {/* AI Insights Panel */}
        <AdminCard palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Cpu size={17} color={palette.plum} />
              <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>AI Insights</Text>
            </View>
            <Pressable onPress={() => router.push('/module/crm-intelligence')}>
              <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '700' }}>Open AI Hub →</Text>
            </Pressable>
          </View>
          <View style={styles.aiGrid}>
            <View style={[styles.aiTile, { backgroundColor: palette.surfaceMuted }]}>
              <TrendingUp size={14} color={palette.success} />
              <Text style={[styles.aiLabel, { color: palette.textSecondary }]}>Forecast (7d)</Text>
              <Text style={[styles.aiVal, { color: palette.textPrimary }]}>
                {formatBdt(Number(insights?.forecastNext7Days || 0), 'en')}
              </Text>
            </View>
            <View style={[styles.aiTile, { backgroundColor: palette.surfaceMuted }]}>
              <AlertCircle size={14} color={palette.danger} />
              <Text style={[styles.aiLabel, { color: palette.textSecondary }]}>At-Risk</Text>
              <Text style={[styles.aiVal, { color: palette.textPrimary }]}>
                {Array.isArray(insights?.atRiskCustomers) ? insights.atRiskCustomers.length : 0}
              </Text>
            </View>
            <View style={[styles.aiTile, { backgroundColor: palette.surfaceMuted }]}>
              <Box size={14} color={palette.warning} />
              <Text style={[styles.aiLabel, { color: palette.textSecondary }]}>Restock</Text>
              <Text style={[styles.aiVal, { color: palette.textPrimary }]}>
                {Array.isArray(insights?.restockAlerts) ? insights.restockAlerts.length : 0}
              </Text>
            </View>
            <View style={[styles.aiTile, { backgroundColor: palette.surfaceMuted }]}>
              <Users size={14} color={palette.plum} />
              <Text style={[styles.aiLabel, { color: palette.textSecondary }]}>Top Segment</Text>
              <Text style={[styles.aiVal, { color: palette.textPrimary }]} numberOfLines={1}>
                {insights?.segments?.[0]?.segment || insights?.topSegment?.segment || 'Active'}
              </Text>
            </View>
          </View>
        </AdminCard>

        {/* Sales Performance (7d / 30d Area Chart) */}
        <AdminCard palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Sales Performance</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([7, 30] as const).map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setSalesDays(d)}
                  style={[
                    styles.rangeBtn,
                    {
                      backgroundColor: salesDays === d ? palette.plumButton : palette.surfaceMuted,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: salesDays === d ? '#FFFFFF' : palette.textSecondary, fontSize: 11, fontWeight: '700' }}>
                    {d} Days
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <AdminAreaChart
            data={salesPoints}
            primaryColor={palette.plum}
            textColor={palette.textSecondary}
            gridColor={palette.border}
            valuePrefix="৳"
          />
        </AdminCard>

        {/* Order Distribution Donut Chart */}
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Order Distribution</Text>
          <AdminDonutChart
            slices={donutSlices}
            textPrimary={palette.textPrimary}
            textSecondary={palette.textSecondary}
            centerLabel="Orders"
          />
        </AdminCard>

        {/* Recent Orders */}
        <AdminCard palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ShoppingBag size={16} color={palette.plum} />
              <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Recent Orders</Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/orders')}>
              <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '700' }}>View All →</Text>
            </Pressable>
          </View>
          {recentOrders.length === 0 ? (
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>No recent orders yet.</Text>
          ) : (
            recentOrders.slice(0, 6).map((o, idx) => (
              <Pressable
                key={String(o.id || idx)}
                onPress={() => router.push('/(tabs)/orders')}
                style={[
                  styles.listRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                    #{o.orderNumber || o.id} · {o.user?.name || o.shippingAddress?.fullName || 'Guest'}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>
                    {formatShortDate(o.createdAt)} · {formatBdt(Number(o.totalAmount ?? o.total ?? 0), 'en')}
                  </Text>
                </View>
                <BadgePill label={String(o.status || 'pending').toUpperCase()} tone="plum" />
              </Pressable>
            ))
          )}
        </AdminCard>

        {/* Activity Feed with Load More */}
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Live Activity Feed</Text>
          {activities.length === 0 ? (
            <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>No recent activity events.</Text>
          ) : (
            activities.map((a, idx) => (
              <View
                key={String(a.id || idx)}
                style={[styles.listRow, idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>
                    {a.title || a.message || a.action || 'Activity event'}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>
                    {a.subtitle || a.description || a.type || ''} · {formatShortDate(a.time || a.createdAt)}
                  </Text>
                </View>
              </View>
            ))
          )}
          {activities.length >= activityLimit ? (
            <LuxuryButton
              label="Load More Activity"
              variant="outline"
              onPress={() => setActivityLimit((n) => n + 10)}
            />
          ) : null}
        </AdminCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 38 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  logoWrap: {
    alignSelf: 'flex-start',
    backgroundColor: '#FAF8F4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  sub: { fontSize: 12, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#B42318',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeDotText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  ctaRow: { flexDirection: 'row', gap: 10 },
  aiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aiTile: { width: '48.2%', borderRadius: 12, padding: 10, gap: 3 },
  aiLabel: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase' },
  aiVal: { fontSize: 15, fontWeight: '800' },
  rangeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
});
