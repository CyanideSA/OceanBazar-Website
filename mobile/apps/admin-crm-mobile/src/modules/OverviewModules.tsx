import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Download, Pause, Play, Square } from 'lucide-react-native';
import { BadgePill } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../lib/api';
import {
  AdminAreaChart,
  AdminBarChart,
  AdminDonutChart,
  AdminHorizontalBars,
} from '../components/AdminCharts';
import {
  AdminCard,
  EmptyOrLoading,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  adminUiStyles,
  type AdminPalette,
} from '../components/AdminPrimitives';
import { exportCsvReport } from '../components/CsvExportHelper';

// ─── #2 ANALYTICS MODULE (All 5 Web Tabs + GA4/GSC + CSV Export) ────────────
type AnalyticsTab = 'sales' | 'customers' | 'products' | 'categories' | 'conversion';

export function AnalyticsModule({ palette }: { palette: AdminPalette }) {
  const [tab, setTab] = useState<AnalyticsTab>('sales');

  const q = useQuery({
    queryKey: ['admin-analytics-full'],
    queryFn: async () => {
      const [sales, customers, products, categories, funnel, google] = await Promise.all([
        adminSdk.salesAnalytics().catch(() => ({})),
        adminSdk.customerGrowth().catch(() => ({})),
        adminSdk.topProducts({ limit: 10 }).catch(() => ({})),
        adminSdk.categoryRevenue().catch(() => ({})),
        adminSdk.orderFunnel().catch(() => ({})),
        adminSdk.googleAnalyticsInsights({ days: 7 }).catch(() => null),
      ]);
      return { sales, customers, products, categories, funnel, google };
    },
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;

  const salesArr: any[] = Array.isArray(q.data?.sales)
    ? q.data.sales
    : q.data?.sales?.daily || q.data?.sales?.series || q.data?.sales?.data || [];
  const custArr: any[] = Array.isArray(q.data?.customers)
    ? q.data.customers
    : q.data?.customers?.daily || q.data?.customers?.growth || q.data?.customers?.data || [];
  const topProds: any[] = Array.isArray(q.data?.products)
    ? q.data.products
    : q.data?.products?.products || q.data?.products?.data || [];
  const catRev: any[] = Array.isArray(q.data?.categories)
    ? q.data.categories
    : q.data?.categories?.categories || q.data?.categories?.data || [];
  const funnelObj: Record<string, any> = q.data?.funnel?.funnel || q.data?.funnel?.counts || q.data?.funnel || {};
  const google: any = q.data?.google;

  const totalRev = salesArr.reduce((s, r) => s + Number(r.revenue ?? r.total ?? 0), 0);
  const totalOrders = salesArr.reduce((s, r) => s + Number(r.orders ?? r.count ?? 0), 0);
  const aov = totalOrders > 0 ? totalRev / totalOrders : 0;
  const totalNewUsers = custArr.reduce((s, r) => s + Number(r.newUsers ?? r.count ?? r.users ?? 0), 0);

  const exportActive = () => {
    if (tab === 'sales') {
      void exportCsvReport(
        'analytics_sales',
        ['Date', 'Revenue (BDT)', 'Profit (BDT)', 'Orders'],
        salesArr.map((r) => [r.date || r.day, r.revenue ?? 0, r.profit ?? 0, r.orders ?? r.count ?? 0]),
      );
    } else if (tab === 'products') {
      void exportCsvReport(
        'analytics_top_products',
        ['Product', 'Units Sold', 'Revenue (BDT)', 'Stock'],
        topProds.map((p) => [p.titleEn || p.title || p.name, p.unitsSold ?? p.sold ?? 0, p.revenue ?? 0, p.stock ?? 0]),
      );
    } else if (tab === 'categories') {
      void exportCsvReport(
        'analytics_categories',
        ['Category', 'Revenue (BDT)', 'Orders'],
        catRev.map((c) => [c.nameEn || c.name || c.category, c.revenue ?? 0, c.orders ?? 0]),
      );
    } else {
      void exportCsvReport(
        `analytics_${tab}`,
        ['Metric', 'Value'],
        Object.entries(funnelObj).map(([k, v]) => [k, String(v)]),
      );
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Business Intelligence</Text>
        <MiniActionBtn
          label="Export CSV"
          onPress={exportActive}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Download size={13} color={palette.plum} />}
        />
      </View>

      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'sales', label: 'Sales & Revenue' },
          { key: 'customers', label: 'Customers' },
          { key: 'products', label: 'Products' },
          { key: 'categories', label: 'Categories' },
          { key: 'conversion', label: 'Conversion' },
        ]}
      />

      {tab === 'sales' && (
        <>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Total Revenue', value: formatBdt(totalRev, 'en'), accent: palette.plum },
              { label: 'Total Orders', value: totalOrders.toLocaleString(), accent: palette.success },
              { label: 'Avg Order Value', value: formatBdt(aov, 'en'), accent: palette.gold },
              { label: 'Active Days', value: String(salesArr.length), accent: palette.textPrimary },
            ]}
          />
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Revenue vs Profit Trend</Text>
            <AdminAreaChart
              data={salesArr.map((r) => ({
                label: String(r.date || r.day || '').slice(5, 10),
                value: Number(r.revenue ?? r.total ?? 0),
                secondary: Number(r.profit ?? Number(r.revenue ?? 0) * 0.28),
              }))}
              primaryColor={palette.plum}
              secondaryColor={palette.gold}
              secondaryLabel="Est. Profit"
              textColor={palette.textSecondary}
              gridColor={palette.border}
              valuePrefix="৳"
            />
          </AdminCard>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Daily Orders</Text>
            <AdminBarChart
              data={salesArr.map((r) => ({
                label: String(r.date || r.day || '').slice(5, 10),
                value: Number(r.orders ?? r.count ?? 0),
              }))}
              barColor={palette.plum}
              textColor={palette.textSecondary}
              gridColor={palette.border}
            />
          </AdminCard>
        </>
      )}

      {tab === 'customers' && (
        <>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Registered Users', value: String(q.data?.customers?.totalUsers ?? totalNewUsers), accent: palette.plum },
              { label: 'New Users (Period)', value: totalNewUsers.toLocaleString(), accent: palette.success },
              { label: 'Total Orders', value: totalOrders.toLocaleString(), accent: palette.gold },
              { label: 'Avg Order Value', value: formatBdt(aov, 'en'), accent: palette.textPrimary },
            ]}
          />
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>User Acquisition Trend</Text>
            <AdminAreaChart
              data={custArr.map((r) => ({
                label: String(r.date || r.day || '').slice(5, 10),
                value: Number(r.newUsers ?? r.count ?? r.users ?? 0),
              }))}
              primaryColor={palette.success}
              textColor={palette.textSecondary}
              gridColor={palette.border}
            />
          </AdminCard>
        </>
      )}

      {tab === 'products' && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Top Products by Revenue</Text>
          {topProds.length === 0 ? (
            <EmptyOrLoading palette={palette} message="No product sales recorded yet." />
          ) : (
            <AdminHorizontalBars
              items={topProds.map((p) => ({
                label: p.titleEn || p.title || p.name || `#${p.id}`,
                value: Number(p.revenue ?? p.totalRevenue ?? 0),
                sub: `Units sold: ${Number(p.unitsSold ?? p.sold ?? p.quantity ?? 0)} · Stock: ${Number(p.stock ?? 0)}`,
              }))}
              barColor={palette.plum}
              trackColor={palette.surfaceMuted}
              textPrimary={palette.textPrimary}
              textSecondary={palette.textSecondary}
              formatVal={(v) => formatBdt(v, 'en')}
            />
          )}
        </AdminCard>
      )}

      {tab === 'categories' && (
        <>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Category Distribution</Text>
            <AdminDonutChart
              slices={catRev.map((c) => ({
                label: c.nameEn || c.name || c.category || 'Uncategorized',
                value: Number(c.revenue ?? c.totalRevenue ?? 0),
              }))}
              textPrimary={palette.textPrimary}
              textSecondary={palette.textSecondary}
              centerLabel="BDT"
            />
          </AdminCard>
          <AdminCard palette={palette}>
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Category Breakdown</Text>
            <AdminHorizontalBars
              items={catRev.map((c) => ({
                label: c.nameEn || c.name || c.category || 'Uncategorized',
                value: Number(c.revenue ?? c.totalRevenue ?? 0),
                sub: `${Number(c.orders ?? c.orderCount ?? 0)} orders`,
              }))}
              barColor={palette.gold}
              trackColor={palette.surfaceMuted}
              textPrimary={palette.textPrimary}
              textSecondary={palette.textSecondary}
              formatVal={(v) => formatBdt(v, 'en')}
            />
          </AdminCard>
        </>
      )}

      {tab === 'conversion' && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Order Status Funnel (Live DB)</Text>
          <AdminHorizontalBars
            items={['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'].map((st) => ({
              label: st.toUpperCase(),
              value: Number(funnelObj[st] ?? 0),
              color: st === 'delivered' ? palette.success : st === 'cancelled' || st === 'returned' ? palette.danger : palette.plum,
            }))}
            trackColor={palette.surfaceMuted}
            textPrimary={palette.textPrimary}
            textSecondary={palette.textSecondary}
          />
        </AdminCard>
      )}

      {google?.configured ? (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Google GA4 & Search Console (7d)</Text>
          <KpiGrid
            palette={palette}
            items={[
              { label: 'Sessions', value: String(google.overview?.sessions ?? 0), accent: palette.plum },
              { label: 'Users', value: String(google.overview?.users ?? 0), accent: palette.success },
              { label: 'Page Views', value: String(google.overview?.pageViews ?? 0), accent: palette.gold },
              { label: 'Top Queries', value: String(google.searchQueries?.length ?? 0), accent: palette.textPrimary },
            ]}
          />
        </AdminCard>
      ) : null}
    </View>
  );
}

// ─── #3 A/B TESTS MODULE (All 11 Experiments + Bloom Point Redemption) ──────
export function AbTestsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-ab-stats'], queryFn: () => adminSdk.abStats() });

  const mut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { status?: string; trafficAllocation?: number } }) =>
      adminSdk.updateAbTest(id, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-ab-stats'] }),
    onError: (e: any) => Alert.alert('Update Failed', e?.response?.data?.error || e?.message),
  });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;

  const testsMap: Record<string, any> = q.data?.tests || {};
  const entries = Object.entries(testsMap);
  const runningCount = entries.filter(([, t]) => t.status === 'running').length;
  const totalImpr = entries.reduce((s, [, t]) => s + Number(t.A?.impressions || 0) + Number(t.B?.impressions || 0), 0);
  const totalConv = entries.reduce((s, [, t]) => s + Number(t.A?.conversions || 0) + Number(t.B?.conversions || 0), 0);

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Experiments', value: String(entries.length), accent: palette.plum },
          { label: 'Running Now', value: String(runningCount), accent: palette.success },
          { label: 'Impressions', value: totalImpr.toLocaleString(), accent: palette.textPrimary },
          { label: 'Conversions', value: totalConv.toLocaleString(), accent: palette.gold },
        ]}
      />

      {entries.map(([id, t]) => {
        const displayName = String(t.name || id).replace(/OB\s*Points?/gi, 'Bloom Point');
        const rateA = parseFloat(String(t.A?.rate || '0')) || 0;
        const rateB = parseFloat(String(t.B?.rate || '0')) || 0;
        const lift = rateA > 0 ? (((rateB - rateA) / rateA) * 100).toFixed(1) : '0.0';
        const alloc = Number(t.traffic_allocation ?? t.trafficAllocation ?? 100);

        return (
          <AdminCard key={id} palette={palette}>
            <View style={adminUiStyles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{displayName}</Text>
                <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                  Surface: {t.surface} · Metric: {t.primary_metric} · Confidence: {t.confidence ?? 0}%
                </Text>
              </View>
              <BadgePill
                label={String(t.status || 'draft').toUpperCase()}
                tone={t.status === 'running' ? 'success' : t.status === 'paused' ? 'gold' : 'plum'}
              />
            </View>

            {/* Variant A vs B */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['A', 'B'] as const).map((v) => {
                const vd = t[v] || {};
                const isWinner = t.winner === v;
                const label = v === 'A' ? t.variant_a?.label : t.variant_b?.label;
                return (
                  <View
                    key={v}
                    style={{
                      flex: 1,
                      borderRadius: 12,
                      padding: 10,
                      backgroundColor: v === 'A' ? palette.surfaceMuted : palette.goldTint,
                      borderWidth: isWinner ? 1.5 : 1,
                      borderColor: isWinner ? palette.gold : palette.border,
                      gap: 3,
                    }}
                  >
                    <View style={adminUiStyles.rowBetween}>
                      <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 13 }}>Variant {v}</Text>
                      {isWinner ? <Award size={14} color={palette.gold} /> : null}
                    </View>
                    {label ? (
                      <Text style={{ color: palette.textSecondary, fontSize: 11 }} numberOfLines={1}>
                        {label}
                      </Text>
                    ) : null}
                    <Text style={{ color: palette.textPrimary, fontSize: 18, fontWeight: '800' }}>{vd.rate || '0%'}</Text>
                    <Text style={{ color: palette.textMuted, fontSize: 10.5 }}>
                      {Number(vd.conversions || 0)} / {Number(vd.impressions || 0)}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>
              Lift (B vs A): <Text style={{ fontWeight: '800', color: Number(lift) >= 0 ? palette.success : palette.danger }}>{lift}%</Text> · Traffic: {alloc}%
            </Text>

            {/* Lifecycle & Traffic Allocation Controls */}
            <View style={adminUiStyles.rowWrap}>
              {t.status !== 'running' && (
                <MiniActionBtn
                  label="Start"
                  onPress={() => mut.mutate({ id, payload: { status: 'running' } })}
                  bg={palette.successSoft}
                  fg={palette.success}
                  icon={<Play size={12} color={palette.success} />}
                />
              )}
              {t.status === 'running' && (
                <MiniActionBtn
                  label="Pause"
                  onPress={() => mut.mutate({ id, payload: { status: 'paused' } })}
                  bg={palette.warningSoft}
                  fg={palette.warning}
                  icon={<Pause size={12} color={palette.warning} />}
                />
              )}
              {t.status !== 'completed' && (
                <MiniActionBtn
                  label="Complete"
                  onPress={() => mut.mutate({ id, payload: { status: 'completed' } })}
                  bg={palette.surfaceMuted}
                  fg={palette.textSecondary}
                  icon={<Square size={12} color={palette.textSecondary} />}
                />
              )}
              {([10, 25, 50, 100] as const).map((pct) => (
                <Pressable
                  key={pct}
                  onPress={() => mut.mutate({ id, payload: { trafficAllocation: pct } })}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: alloc === pct ? palette.plumButton : palette.surfaceMuted,
                  }}
                >
                  <Text style={{ color: alloc === pct ? '#FFFFFF' : palette.textPrimary, fontSize: 11, fontWeight: '700' }}>
                    {pct}%
                  </Text>
                </Pressable>
              ))}
            </View>
          </AdminCard>
        );
      })}
    </View>
  );
}
