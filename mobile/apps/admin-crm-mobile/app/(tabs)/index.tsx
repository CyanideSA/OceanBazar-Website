import React from 'react';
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
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  BookOpen,
  DollarSign,
  MessageSquare,
  Package,
  PlusCircle,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

const BRAND_LOGO = require('../../assets/bloomingbuy-logo.png');

export default function AdminPulseScreen() {
  const router = useRouter();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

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

  const unreadQ = useQuery({
    queryKey: ['admin-unread-notifs'],
    queryFn: () => adminSdk.unreadNotificationsCount().catch(() => ({ count: 0 })),
    refetchInterval: 30_000,
  });

  const ov: Record<string, any> = overviewQ.data || {};
  const lv: Record<string, any> = liveQ.data || {};
  const unreadNotifs = Number(unreadQ.data?.count ?? unreadQ.data?.unreadCount ?? 0);

  const paidRevenue = Number(ov.totalRevenue ?? lv.totalRevenue ?? 0);
  const grossPipeline = Number(ov.grossOrderValue ?? paidRevenue);
  const revenueVal = paidRevenue > 0 ? paidRevenue : grossPipeline;
  const revenueLabel = paidRevenue > 0 ? 'Paid Revenue' : 'Order Pipeline (COD)';
  const totalOrders = Number(ov.totalOrders ?? lv.totalOrders ?? 0);
  const totalCustomers = Number(ov.totalUsers ?? ov.totalCustomers ?? lv.totalUsers ?? 0);
  const lowStock = Number(ov.lowStockCount ?? lv.lowStockCount ?? 0);
  const pendingOrders = Number(lv.pendingOrders ?? 0);
  const activeChats = Number(lv.activeChats ?? 0);
  const openTickets = Number(lv.openTickets ?? ov.pendingTickets ?? 0);
  const pendingReturns = Number(lv.pendingReturns ?? 0);

  const kpis = [
    {
      label: revenueLabel,
      value: formatBdt(revenueVal, 'en'),
      icon: DollarSign,
      accent: palette.plum,
      onPress: () => router.push('/module/finance-vat'),
    },
    {
      label: pendingOrders > 0 ? `Orders (${pendingOrders} pending)` : 'Total Orders',
      value: String(totalOrders),
      icon: ShoppingBag,
      accent: '#B45309',
      onPress: () => router.push('/(tabs)/orders'),
    },
    {
      label: 'Customers',
      value: String(totalCustomers),
      icon: Users,
      accent: '#047857',
      onPress: () => router.push('/module/customers'),
    },
    {
      label: 'Low Stock Alerts',
      value: String(lowStock),
      icon: AlertTriangle,
      accent: '#B42318',
      onPress: () => router.push('/(tabs)/catalog'),
    },
  ];

  const shortcuts = [
    { label: 'Fulfill Orders & Couriers', sub: 'Confirm, Pathao/Steadfast/RedX & PDF Invoice', route: '/(tabs)/orders', icon: ShoppingBag, perm: 'orders' },
    { label: 'Customers 360', sub: 'Search customers, Bloom Points & status', route: '/module/customers', icon: Users, perm: 'customers' },
    { label: 'Inbox: Chat, Tickets & Returns', sub: 'Live replies, Refunds & Blog Moderation', route: '/(tabs)/inbox', icon: MessageSquare, perm: 'chat' },
    { label: 'Wholesale Approvals', sub: 'Verify B2B Partner Accounts', route: '/module/wholesale', icon: Users, perm: 'applications' },
    { label: 'Blooming Blog Studio', sub: 'Create posts, Pin highlights & Groups', route: '/module/blog', icon: BookOpen, perm: 'blog' },
    { label: 'Finance & VAT Policy', sub: 'Live VAT % & Inclusive/Exclusive Toggle', route: '/module/finance-vat', icon: DollarSign, perm: 'financeVat' },
    { label: 'Storefront Site Settings', sub: 'Brand settings, delivery & announcements', route: '/module/settings', icon: Settings, perm: 'settings' },
    { label: 'Mobile App Updates & Push', sub: 'OTA Push & Play/App Store Version Control', route: '/module/mobile-releases', icon: BellRing, perm: 'settings' },
  ].filter((s) => hasAdminPermission(admin?.role, s.perm, 'view'));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={overviewQ.isRefetching || liveQ.isRefetching}
            onRefresh={() => {
              void overviewQ.refetch();
              void liveQ.refetch();
            }}
            tintColor={palette.plum}
          />
        }
      >
        {/* Brand Header with Actual Blooming Buy Logo */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.logoWrap}>
              <Image source={BRAND_LOGO} style={{ width: 136, height: 36 }} resizeMode="contain" />
            </View>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              {admin?.name || admin?.username} · {String(admin?.role || 'ADMIN').toUpperCase()}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={() => router.push('/module/notifications')}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: palette.border,
                backgroundColor: palette.surface,
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
              }}
            >
              <BellRing size={18} color={palette.plum} />
              {unreadNotifs > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -2,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: '#B42318',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 4,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{unreadNotifs}</Text>
                </View>
              ) : null}
            </Pressable>
            <BadgePill label="ADMIN CRM" tone="gold" />
          </View>
        </View>

        {/* Primary High-Impact Action: Add New Product */}
        {hasAdminPermission(admin?.role, 'products', 'edit') ? (
          <LuxuryButton
            label="Add New Product"
            onPress={() => router.push('/product-editor')}
            icon={<PlusCircle size={18} color="#FFFFFF" />}
          />
        ) : null}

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

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Operations Command</Text>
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
            Live Queue: {activeChats} Chats · {openTickets} Tickets · {pendingReturns} Returns · Brevo & COD Active
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  logoWrap: {
    alignSelf: 'flex-start',
    backgroundColor: '#FAF8F4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  sub: { fontSize: 12, fontWeight: '600' },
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
