import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  Award,
  BookOpen,
  ChevronRight,
  DollarSign,
  Fingerprint,
  Gift,
  LogOut,
  Mail,
  Moon,
  PlusCircle,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  UserCog,
  Users,
  Zap,
} from 'lucide-react-native';
import { InAppUpdaterCard, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { adminOtaDriver } from '../../src/lib/storage';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

interface HubModuleItem {
  key: string;
  label: string;
  sub: string;
  perm: string;
  icon: typeof Users;
  route?: string;
}

const HUB_GROUPS: Array<{ title: string; items: HubModuleItem[] }> = [
  {
    title: 'Commerce & Customers',
    items: [
      { key: 'add-product', label: 'Add New Product', sub: 'Photos, pricing, tags & trust badges', perm: 'products', icon: PlusCircle, route: '/product-editor' },
      { key: 'customers', label: 'Customers 360', sub: 'View accounts, orders, status & wholesale', perm: 'customers', icon: Award },
      { key: 'wholesale', label: 'Wholesale Applications', sub: 'Approve / revoke B2B Partner accounts', perm: 'applications', icon: Users },
      { key: 'coupons', label: 'Coupons & Discounts', sub: 'Create & manage storefront promo codes', perm: 'coupons', icon: Tag },
      { key: 'ob-points', label: 'Bloom Points System', sub: 'Reward rules & customer point adjustments', perm: 'obPoints', icon: Gift },
      { key: 'flash-sales', label: 'Flash Campaigns', sub: 'Live deals & countdown timers', perm: 'flashSales', icon: Zap },
    ],
  },
  {
    title: 'Content & Merchandising',
    items: [
      { key: 'blog', label: 'Blooming Blog Studio', sub: 'Create posts, pin highlights & manage groups', perm: 'blog', icon: BookOpen },
      { key: 'brands', label: 'Brands & Categories', sub: 'Rename brands, add brands & categories', perm: 'brands', icon: Sparkles },
      { key: 'trust-badges', label: 'Trust Badges', sub: 'Create & manage product-linked badges', perm: 'trustBadges', icon: ShieldCheck },
    ],
  },
  {
    title: 'Finance, Settings & Governance',
    items: [
      { key: 'finance-vat', label: 'Finance & VAT Policy', sub: 'Live VAT %, Inclusive/Exclusive & summary', perm: 'financeVat', icon: DollarSign },
      { key: 'settings', label: 'Storefront Site Settings', sub: 'Store name, announcements & support email', perm: 'settings', icon: Settings },
      { key: 'team', label: 'Team & RBAC Permissions', sub: 'Invite staff via Brevo & manage roles', perm: 'adminUsers', icon: UserCog },
      { key: 'brevo-email', label: 'Brevo Email & Send', sub: 'Transactional logs & send mail (Zero M365)', perm: 'email', icon: Mail },
      { key: 'audit-logs', label: 'Security & Audit Trail', sub: 'Every admin mutation & 2FA event', perm: 'audit', icon: ShieldCheck },
      { key: 'mobile-releases', label: 'Mobile App Updates Control', sub: 'Store & Admin OTA + Force Update + Test Push', perm: 'settings', icon: Smartphone },
    ],
  },
];

export default function AdminHubScreen() {
  const router = useRouter();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const setTheme = useAdminApp((s) => s.setTheme);
  const biometricEnabled = useAdminApp((s) => s.biometricEnabled);
  const setBiometricEnabled = useAdminApp((s) => s.setBiometricEnabled);
  const logout = useAdminApp((s) => s.logout);
  const palette = useAdminPalette(theme);

  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>Command Hub</Text>
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            {admin?.email || admin?.username} · Role: {String(admin?.role || 'ADMIN').toUpperCase()}
          </Text>
        </View>

        {HUB_GROUPS.map((group) => {
          const visibleItems = group.items.filter((it) => hasAdminPermission(admin?.role, it.perm, 'view'));
          if (visibleItems.length === 0) return null;
          return (
            <View key={group.title} style={{ gap: 8 }}>
              <Text style={[styles.groupTitle, { color: palette.gold }]}>{group.title.toUpperCase()}</Text>
              <View style={[styles.groupCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                {visibleItems.map((it, idx) => {
                  const Icon = it.icon;
                  return (
                    <Pressable
                      key={it.key}
                      onPress={() => router.push((it.route || `/module/${it.key}`) as never)}
                      style={[
                        styles.row,
                        idx < visibleItems.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: palette.border,
                        },
                      ]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: palette.goldTint }]}>
                        <Icon size={18} color={palette.plum} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemLabel, { color: palette.textPrimary }]}>{it.label}</Text>
                        <Text style={[styles.itemSub, { color: palette.textSecondary }]}>{it.sub}</Text>
                      </View>
                      <ChevronRight size={18} color={palette.textMuted} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* Admin App Preferences (Light/Dark + Biometric Lock) */}
        <View style={{ gap: 8 }}>
          <Text style={[styles.groupTitle, { color: palette.gold }]}>APP SECURITY & PREFERENCES</Text>
          <View style={[styles.groupCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={[styles.row, { borderBottomWidth: 1, borderBottomColor: palette.border }]}>
              <Moon size={18} color={palette.plum} />
              <Text style={[styles.itemLabel, { color: palette.textPrimary, flex: 1 }]}>Dark Mode (Admin CRM)</Text>
              <Switch
                value={theme === 'dark'}
                onValueChange={(v) => setTheme(v ? 'dark' : 'light')}
                trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
              />
            </View>
            <View style={styles.row}>
              <Fingerprint size={18} color={palette.plum} />
              <Text style={[styles.itemLabel, { color: palette.textPrimary, flex: 1 }]}>Biometric Unlock Shield</Text>
              <Switch
                value={biometricEnabled}
                onValueChange={setBiometricEnabled}
                trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
              />
            </View>
          </View>
        </View>

        {/* Settings -> App Updates (In-App Instant OTA + Private Store Track) */}
        <InAppUpdaterCard
          appName="Blooming Buy Admin"
          currentVersion={appVersion}
          locale="en"
          otaDriver={adminOtaDriver}
          fetchRelease={async () => {
            const boot = await adminSdk.bootstrap();
            return boot?.admin || null;
          }}
        />

        <LuxuryButton
          label="Sign Out of Admin CRM"
          variant="outline"
          onPress={() => {
            Alert.alert('Sign Out', 'Clear this admin session from this device?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign Out', style: 'destructive', onPress: () => void logout() },
            ]);
          }}
          icon={<LogOut size={16} color="#4B004B" />}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 18, paddingBottom: 40 },
  header: { gap: 2 },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 12 },
  groupTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  groupCard: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  iconBox: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  itemLabel: { fontSize: 14, fontWeight: '700' },
  itemSub: { fontSize: 12, marginTop: 1 },
});
