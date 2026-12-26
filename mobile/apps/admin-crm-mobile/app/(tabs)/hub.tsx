import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Award,
  BarChart2,
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  CreditCard,
  DollarSign,
  FileSearch,
  FileText,
  Fingerprint,
  FolderTree,
  Gift,
  Globe,
  HelpCircle,
  Home,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  Moon,
  Package,
  PlusCircle,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  Target,
  Ticket,
  TrendingUp,
  Truck,
  UserCog,
  Users,
  Zap,
} from 'lucide-react-native';
import { InAppUpdaterCard, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminHttp, adminSdk } from '../../src/lib/api';
import { adminOtaDriver } from '../../src/lib/storage';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { AdminProfileAvatar } from '../../src/components/AdminProfileAvatar';
import { SearchBar } from '../../src/components/AdminPrimitives';

interface HubModuleItem {
  key: string;
  label: string;
  sub: string;
  perm: string;
  icon: typeof Users;
  route?: string;
}

/**
 * Exact 8 Web `LayoutV2.jsx` NAV_GROUPS covering ALL 44 Admin CRM modules.
 */
const HUB_GROUPS: Array<{ title: string; items: HubModuleItem[] }> = [
  {
    title: 'Overview',
    items: [
      { key: 'dashboard', label: 'Dashboard', sub: 'Executive KPIs, AI Insights, Sales & Activity', perm: 'dashboard', icon: Home, route: '/(tabs)' },
      { key: 'analytics', label: 'Analytics', sub: 'Sales, Customers, Products, Categories & Funnel', perm: 'analytics', icon: BarChart2 },
      { key: 'ab-tests', label: 'A/B Tests', sub: 'All 11 experiments incl. Bloom Point Redemption', perm: 'abTests', icon: Activity },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { key: 'products', label: 'Products', sub: 'All, Draft, Published, Suspended & Export CSV', perm: 'products', icon: Package, route: '/(tabs)/catalog' },
      { key: 'add-product', label: 'New Product Wizard', sub: '8-step product builder with media & variants', perm: 'products', icon: PlusCircle, route: '/product-editor' },
      { key: 'catalog', label: 'Catalog Explorer', sub: 'Category folder tree, move, rename & banners', perm: 'catalog', icon: FolderTree },
      { key: 'brands', label: 'Brands', sub: 'Create, rename, logo upload & active status', perm: 'brands', icon: Award },
      { key: 'tags', label: 'Tags', sub: 'Tag groups & searchable product tags CRUD', perm: 'tags', icon: Tag },
      { key: 'trust-badges', label: 'Trust Badges', sub: 'Product-linked trust badges & reorder', perm: 'trustBadges', icon: ShieldCheck },
      { key: 'blog', label: 'Blooming Blog', sub: 'Posts, Groups/Libraries & Comment moderation', perm: 'blog', icon: BookOpen },
      { key: 'search-analytics', label: 'Search Analytics', sub: 'Top search terms, 30d volume & zero-results', perm: 'searchAnalytics', icon: Search },
      { key: 'banglish-synonyms', label: 'Banglish Search', sub: '215+ BD Banglish & typo-tolerant synonyms', perm: 'synonyms', icon: Search },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { key: 'orders', label: 'Orders', sub: 'Fulfillment, COD status, Couriers & PDF Invoice', perm: 'orders', icon: FileText, route: '/(tabs)/orders' },
      { key: 'order-ops', label: 'Order Pipeline & Fraud', sub: '7-stage pipeline, Fraud Check, Steadfast & 30d Trash', perm: 'orderOps', icon: Zap },
      { key: 'incomplete-orders', label: 'Incomplete Orders', sub: 'Auto-captured checkouts · Call & 1-Tap Convert', perm: 'incompleteOrders', icon: Clock },
      { key: 'delivery', label: 'Delivery', sub: 'Pathao, Steadfast, RedX, Paperfly & live track', perm: 'delivery', icon: Truck },
      { key: 'returns', label: 'Returns', sub: 'Full 9-stage RMA workflow & step-up refund', perm: 'returns', icon: RotateCcw },
      { key: 'payments', label: 'Payments', sub: 'Ledger, mismatches, mark paid & refunds', perm: 'payments', icon: CreditCard },
      { key: 'finance-vat', label: 'Finance & VAT', sub: 'VAT Inclusive/Exclusive, rate & live simulator', perm: 'financeVat', icon: DollarSign },
      { key: 'net-pnl', label: 'Net P&L & Expenses', sub: 'True Net Profit, Ads/Rent ledger & Margins', perm: 'netPnl', icon: TrendingUp },
      { key: 'stock-forecast', label: 'Predictive Stock', sub: '30d Velocity, Days Left, Dead Stock & Reorder', perm: 'stockForecast', icon: Package },
      { key: 'coupons', label: 'Coupons', sub: 'Percent, fixed & free shipping promo codes', perm: 'coupons', icon: Ticket },
      { key: 'ob-points', label: 'Bloom Points', sub: 'Loyalty tiers, adjustments & Referral Tracking', perm: 'obPoints', icon: Gift },
      { key: 'flash-sales', label: 'Flash Sales', sub: 'Campaign builder, tiered flash pricing & report', perm: 'flashSales', icon: Zap },
    ],
  },
  {
    title: 'Customers',
    items: [
      { key: 'customers', label: 'Customers', sub: 'Customer 360, edit, wholesale toggle & orders', perm: 'customers', icon: Users },
      { key: 'reviews', label: 'Reviews', sub: 'Moderate customer product ratings & reviews', perm: 'reviews', icon: Star },
      { key: 'qa', label: 'Product Q&A', sub: 'Answer questions with photo uploads & approve', perm: 'qa', icon: HelpCircle },
      { key: 'disputes', label: 'Disputes', sub: 'Internal reports, investigation & resolution', perm: 'disputes', icon: AlertTriangle },
    ],
  },
  {
    title: 'Communications',
    items: [
      { key: 'chat', label: 'Live Chat', sub: 'Realtime queue, claim, quick replies & resolve', perm: 'chat', icon: MessageSquare, route: '/(tabs)/inbox' },
      { key: 'tickets', label: 'Tickets', sub: 'Support threads, priorities & attachments', perm: 'tickets', icon: MessageSquare },
      { key: 'client-errors', label: 'Client Errors', sub: 'Storefront crash logs, stack trace & review', perm: 'clientErrors', icon: AlertOctagon },
      { key: 'brevo-email', label: 'Email (Brevo SMTP)', sub: '3-way sender, compose, inbox, logs & templates', perm: 'email', icon: Mail },
      { key: 'meta', label: 'Meta Suite', sub: 'Facebook/IG connect, catalog sync & posts', perm: 'meta', icon: Share2 },
      { key: 'integrations', label: 'Integrations', sub: 'Brevo, Couriers, GA4, Merchant Center & Meta', perm: 'integrations', icon: Link2 },
      { key: 'customer-timeline', label: 'Customer Timeline', sub: 'Unified emails, chats & tickets per customer', perm: 'customerTimeline', icon: Clock },
      { key: 'notifications', label: 'Alerts', sub: 'Admin inbox, customer broadcast & web push', perm: 'notifications', icon: Bell },
      { key: 'engagement', label: 'Engagement', sub: 'Newsletter, back-in-stock alerts & pending Q&A', perm: 'engagement', icon: Sparkles },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { key: 'crm-intelligence', label: 'CRM Intelligence', sub: 'Churn risk, segments, LTV & deal pipeline', perm: 'crmIntelligence', icon: Cpu },
      { key: 'landing-pages', label: 'Landing Pages (/lp)', sub: 'Single-product COD sales pages & pixels', perm: 'landingPages', icon: FileText },
      { key: 'ads-pages', label: 'Ads Pages (/ads)', sub: 'Curated multi-product ad campaign collections', perm: 'adsPages', icon: Target },
      { key: 'analytics-ai', label: 'AI Analytics', sub: 'Demand forecast, cohorts, restock & carts', perm: 'analyticsAi', icon: TrendingUp },
      { key: 'ai-marketing', label: 'AI Marketing', sub: 'AI copy generator & automated journeys', perm: 'aiMarketing', icon: Megaphone },
      { key: 'advertising', label: 'Advertising', sub: 'ROAS, campaigns, catalog sync & tracking', perm: 'advertising', icon: Target },
      { key: 'seo', label: 'SEO Center', sub: 'AI metadata generator, coverage & sitemap ping', perm: 'seo', icon: Globe },
    ],
  },
  {
    title: 'Business',
    items: [
      { key: 'applications', label: 'Applications', sub: 'Wholesale applications & Partner Requests', perm: 'applications', icon: Briefcase },
    ],
  },
  {
    title: 'Admin',
    items: [
      { key: 'team', label: 'Team', sub: 'Staff directory, Brevo invite, 2FA & passwords', perm: 'adminUsers', icon: UserCog },
      { key: 'pending-approvals', label: 'Verification', sub: 'Super Admin pending approvals queue', perm: 'pendingApprovals', icon: CheckCircle2 },
      { key: 'role-permissions', label: 'Permissions', sub: 'Admin & Staff role permission overrides', perm: 'rolePermissions', icon: KeyRound },
      { key: 'audit-logs', label: 'Audit Logs', sub: 'Searchable mutation & security audit trail', perm: 'audit', icon: FileSearch },
      { key: 'security', label: 'Security Center', sub: '2FA posture, active sessions & revoke all', perm: 'security', icon: Lock },
      { key: 'settings', label: 'Settings', sub: 'General, Site Content, Lists & Integrations', perm: 'settings', icon: Settings },
      { key: 'growth-ops', label: 'Telegram, SMS & Fraud', sub: 'Free Telegram alerts, BD SMS & Blocked Phones', perm: 'growthOps', icon: Bell },
      { key: 'redirects-backups', label: 'Redirects & Backups', sub: '301/302 URL Redirects & Daily 3:30 AM Backups', perm: 'redirects', icon: Shield },
      { key: 'mobile-releases', label: 'Mobile App Releases', sub: 'Store & Admin OTA + Force Update + Test Push', perm: 'settings', icon: Smartphone },
      { key: 'help-guide', label: 'Help Guide', sub: 'Step-by-step Blooming Buy Operations Manual', perm: 'helpGuide', icon: HelpCircle },
    ],
  },
];

export default function AdminHubScreen() {
  const router = useRouter();
  const admin = useAdminApp((s) => s.admin);
  const setAdmin = useAdminApp((s) => s.setAdmin);
  const theme = useAdminApp((s) => s.theme);
  const setTheme = useAdminApp((s) => s.setTheme);
  const biometricEnabled = useAdminApp((s) => s.biometricEnabled);
  const setBiometricEnabled = useAdminApp((s) => s.setBiometricEnabled);
  const logout = useAdminApp((s) => s.logout);
  const palette = useAdminPalette(theme);

  const [query, setQuery] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGreeting, setEditGreeting] = useState('');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  const openEditAccount = async () => {
    setEditName(admin?.name || '');
    setEditUsername(admin?.username || '');
    setEditEmail(admin?.email || '');
    setEditGreeting((admin as any)?.chatGreeting || '');
    setCurPass('');
    setNewPass('');
    setEditOpen(true);
    try {
      const r = await adminHttp.get('/admin/governance/me');
      const p = r.data?.admin;
      if (p) {
        setEditName(p.name || '');
        setEditUsername(p.username || '');
        setEditEmail(p.email || '');
        setEditGreeting(p.chatGreeting || '');
      }
    } catch { /* use cached */ }
  };

  const saveMyAccount = async () => {
    const cleanUser = editUsername.trim();
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
      Alert.alert('Invalid Username', 'Username must be 3–40 characters (letters, numbers, ., _, -).');
      return;
    }
    setSavingAccount(true);
    try {
      const r = await adminHttp.put('/admin/governance/me', {
        name: editName.trim(),
        username: cleanUser,
        email: editEmail.trim(),
        chatGreeting: editGreeting.trim(),
      });
      if (r.data?.admin) {
        setAdmin({ ...(admin || {}), ...r.data.admin });
      }
      if (curPass.trim() && newPass.trim()) {
        await adminHttp.put('/admin/governance/me/password', {
          currentPassword: curPass,
          newPassword: newPass,
        });
      }
      Alert.alert('Saved', 'Your account details & username have been updated.');
      setEditOpen(false);
    } catch (e: any) {
      Alert.alert('Update Failed', e?.response?.data?.error || 'Could not update account details.');
    } finally {
      setSavingAccount(false);
    }
  };

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HUB_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          hasAdminPermission(admin?.role, it.perm, 'view') &&
          (!q || it.label.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q) || g.title.toLowerCase().includes(q)),
      ),
    })).filter((g) => g.items.length > 0);
  }, [admin?.role, query]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Profile Header with Upload / Change / Delete Avatar (#44) */}
        <View style={[styles.profileCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <AdminProfileAvatar size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.title, { color: palette.textPrimary }]} numberOfLines={1}>
              {admin?.name || admin?.username || 'Admin'}
            </Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
              {admin?.email || admin?.username}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Shield size={12} color={palette.plum} />
              <Text style={{ color: palette.plum, fontSize: 11, fontWeight: '800' }}>
                @{admin?.username} · {String(admin?.role || 'ADMIN').toUpperCase()}
              </Text>
            </View>
            <Pressable
              onPress={() => void openEditAccount()}
              style={{
                alignSelf: 'flex-start',
                marginTop: 6,
                backgroundColor: palette.goldTint,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
              }}
            >
              <Text style={{ color: palette.plum, fontSize: 11, fontWeight: '800' }}>
                Edit Username & Account Details
              </Text>
            </Pressable>
          </View>
        </View>

        <SearchBar
          palette={palette}
          value={query}
          onChangeText={setQuery}
          placeholder="Quick jump to any of the 44 Admin CRM pages…"
        />

        {filteredGroups.map((group) => (
          <View key={group.title} style={{ gap: 8 }}>
            <Text style={[styles.groupTitle, { color: palette.gold }]}>{group.title.toUpperCase()}</Text>
            <View style={[styles.groupCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              {group.items.map((it, idx) => {
                const Icon = it.icon;
                return (
                  <Pressable
                    key={it.key}
                    onPress={() => router.push((it.route || `/module/${it.key}`) as never)}
                    style={[
                      styles.row,
                      idx < group.items.length - 1 && {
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
                    <ChevronRight size={17} color={palette.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        {/* Admin App Preferences */}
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

      {/* Self-Service My Account & Username Modal (ALL Admin CRM members) */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: palette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '88%', padding: 18 }}>
            <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 18, fontWeight: '800', color: palette.textPrimary }}>Edit My Account</Text>
              <Text style={{ fontSize: 12, color: palette.textSecondary }}>Change your username, name, email, or password anytime.</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="Full Name *"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <TextInput
                value={editUsername}
                onChangeText={setEditUsername}
                autoCapitalize="none"
                placeholder="Username (3–40 chars) *"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <TextInput
                value={editEmail}
                onChangeText={setEditEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Email Address *"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <TextInput
                value={editGreeting}
                onChangeText={setEditGreeting}
                placeholder="Live Chat Greeting (optional)"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.textSecondary, marginTop: 4 }}>
                Optional: Change Password
              </Text>
              <TextInput
                value={curPass}
                onChangeText={setCurPass}
                secureTextEntry
                placeholder="Current Password"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <TextInput
                value={newPass}
                onChangeText={setNewPass}
                secureTextEntry
                placeholder="New Password (min 6 chars)"
                placeholderTextColor={palette.textMuted}
                style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 10, color: palette.textPrimary }}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <Pressable
                  onPress={() => setEditOpen(false)}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border, alignItems: 'center' }}
                >
                  <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={savingAccount}
                  onPress={() => void saveMyAccount()}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#4B004B', alignItems: 'center', opacity: savingAccount ? 0.6 : 1 }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{savingAccount ? 'Saving…' : 'Save Changes'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 16, paddingBottom: 42 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 12 },
  groupTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  groupCard: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  itemLabel: { fontSize: 14, fontWeight: '700' },
  itemSub: { fontSize: 11.5, marginTop: 1 },
});
