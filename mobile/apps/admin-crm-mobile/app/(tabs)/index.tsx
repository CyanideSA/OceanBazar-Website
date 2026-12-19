import React from 'react';
import {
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
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  BookOpen,
  DollarSign,
  MessageSquare,
  Package,
  ShoppingBag,
  Users,
} from 'lucide-react-native';
import { BadgePill, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

export default function AdminPulseScreen() {
  const router = useRouter();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const snapshotQuery = useQuery({
    queryKey: ['admin-live-snapshot'],
    queryFn: () => adminSdk.liveSnapshot().catch(() => adminSdk.overview()),
    refetchInterval: 30_000,
  });

  const data: Record<string, any> = snapshotQuery.data || {};
  const kpis = [
    {
      label: "Today's Revenue",
      value: formatBdt(Number(data.todayRevenue ?? data.revenueToday ?? data.totalRevenue ?? 0), 'en'),
      icon: DollarSign,
      accent: palette.plum,
      onPress: () => router.push('/module/finance-vat'),
    },
    {
      label: 'Pending Orders',
      value: String(data.pendingOrders ?? data.ordersPending ?? data.newOrders ?? 0),
      icon: ShoppingBag,
      accent: '#B45309',
      onPress: () => router.push('/(tabs)/orders'),
    },
    {
      label: 'Unread Chats',
      value: String(data.unreadChats ?? data.activeChats ?? 0),
      icon: MessageSquare,
      accent: '#047857',
      onPress: () => router.push('/(tabs)/inbox'),
    },
    {
      label: 'Low Stock Alerts',
      value: String(data.lowStockCount ?? data.lowStock ?? 0),
      icon: AlertTriangle,
      accent: '#B42318',
      onPress: () => router.push('/(tabs)/catalog'),
    },
  ];

  const shortcuts = [
    { label: 'Fulfill Orders', sub: 'Confirm, Book Courier & PDF', route: '/(tabs)/orders', icon: ShoppingBag },
    { label: 'Reply Inbox & Blog', sub: 'Live Chat, Tickets & Comments', route: '/(tabs)/inbox', icon: MessageSquare },
    { label: 'Wholesale Approvals', sub: 'Verify B2B Partner Accounts', route: '/module/wholesale', icon: Users },
    { label: 'Blooming Blog Studio', sub: 'Posts, Pins & Groups', route: '/module/blog', icon: BookOpen },
    { label: 'Finance & VAT Policy', sub: 'Tax Inclusive/Exclusive Toggle', route: '/module/finance-vat', icon: DollarSign },
    { label: 'Mobile App Updates', sub: 'OTA Push & Store Version Control', route: '/module/mobile-releases', icon: BellRing },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={snapshotQuery.isRefetching}
            onRefresh={() => void snapshotQuery.refetch()}
            tintColor={palette.plum}
          />
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, { color: palette.gold }]}>BLOOMING BUY ADMIN</Text>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              Live Pulse
            </Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Signed in as {admin?.name || admin?.username} · {String(admin?.role || 'ADMIN').toUpperCase()}
            </Text>
          </View>
          <BadgePill label="COD Live" tone="plum" />
        </View>

        <View style={styles.kpiGrid}>
          {kpis.map((item) => {
            const Icon = item.icon;
            return (
              <Pressable
                key={item.label}
                onPress={item.onPress}
                style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={styles.kpiTop}>
                  <Icon size={18} color={item.accent} />
                  <ArrowUpRight size={15} color={palette.textMuted} />
                </View>
                <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>{item.value}</Text>
                <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Command Shortcuts</Text>
        <View style={styles.shortcutList}>
          {shortcuts.map((s) => {
            const Icon = s.icon;
            return (
              <Pressable
                key={s.label}
                onPress={() => router.push(s.route as never)}
                style={[styles.shortcutCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={[styles.iconWrap, { backgroundColor: palette.goldTint }]}>
                  <Icon size={20} color={palette.plum} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.shortcutLabel, { color: palette.textPrimary }]}>{s.label}</Text>
                  <Text style={[styles.shortcutSub, { color: palette.textSecondary }]}>{s.sub}</Text>
                </View>
                <ArrowUpRight size={18} color={palette.textMuted} />
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.statusBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Package size={16} color={palette.plum} />
          <Text style={[styles.statusText, { color: palette.textSecondary }]}>
            Connected to api.bloomingbuy.shop · Brevo Email Active · COD Live
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 16, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 26, fontWeight: '800', marginTop: 2 },
  sub: { fontSize: 12, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.3%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kpiValue: { fontSize: 20, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  shortcutList: { gap: 10 },
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutLabel: { fontSize: 14, fontWeight: '700' },
  shortcutSub: { fontSize: 12, marginTop: 2 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  statusText: { fontSize: 11, flex: 1 },
});
