import React, { useState } from 'react';
import {
  Alert,
  Modal,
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
import * as ImagePicker from 'expo-image-picker';
import { ArrowLeft, BellRing, CheckCircle2, Edit3, Image as ImageIcon, Pin, Plus, Trash2, XCircle } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

const TITLES: Record<string, string> = {
  customers: 'Customers 360',
  wholesale: 'Wholesale Applications',
  'finance-vat': 'Finance & VAT Policy',
  blog: 'Blooming Blog Studio',
  brands: 'Brands & Categories',
  'trust-badges': 'Trust Badges',
  coupons: 'Coupons & Discounts',
  'ob-points': 'Bloom Points System',
  'flash-sales': 'Flash Campaigns',
  settings: 'Storefront Site Settings',
  team: 'Team & RBAC Permissions',
  'brevo-email': 'Brevo Email System',
  'audit-logs': 'Security & Audit Logs',
  'mobile-releases': 'Mobile App Updates Control',
  notifications: 'Admin Notifications',
};

export default function AdminModuleScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const moduleKey = String(key || 'customers');
  const router = useRouter();
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  // Search & generic creation state
  const [search, setSearch] = useState('');

  // Finance & VAT state
  const [vatRate, setVatRate] = useState('7.5');
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [gatewayFeeRate, setGatewayFeeRate] = useState('2.5');
  const [passThrough, setPassThrough] = useState(false);

  // Mobile Releases state
  const [releaseApp, setReleaseApp] = useState<'store' | 'admin'>('store');
  const [latestVersion, setLatestVersion] = useState('1.0.0');
  const [minVersion, setMinVersion] = useState('1.0.0');
  const [forceUpdate, setForceUpdate] = useState(false);
  const [releaseNotesEn, setReleaseNotesEn] = useState('');

  // Quick Create Forms (Coupon, Brand, Blog Post, Trust Badge, Team Invite, Brevo Email, Site Settings, Bloom Points)
  const [couponCode, setCouponCode] = useState('');
  const [couponValue, setCouponValue] = useState('10');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponMinOrder, setCouponMinOrder] = useState('0');

  const [brandName, setBrandName] = useState('');
  const [editingBrand, setEditingBrand] = useState<{ id: string; nameEn: string } | null>(null);

  const [badgeName, setBadgeName] = useState('');
  const [badgeDesc, setBadgeDesc] = useState('');

  const [blogTitleEn, setBlogTitleEn] = useState('');
  const [blogTitleBn, setBlogTitleBn] = useState('');
  const [blogCoverUrl, setBlogCoverUrl] = useState('');
  const [blogUploading, setBlogUploading] = useState(false);
  const [blogBody, setBlogBody] = useState('');

  const [inviteName, setInviteName] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'staff'>('staff');

  const [mailFrom, setMailFrom] = useState<'admin@bloomingbuy.shop' | 'contact@bloomingbuy.shop' | 'no-reply@bloomingbuy.shop'>('admin@bloomingbuy.shop');
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  const [pointsUserId, setPointsUserId] = useState('');
  const [pointsDelta, setPointsDelta] = useState('100');
  const [pointsReason, setPointsReason] = useState('Admin loyalty bonus');

  const [siteAnnouncement, setSiteAnnouncement] = useState('');
  const [siteSupportEmail, setSiteSupportEmail] = useState('contact@bloomingbuy.shop');

  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);

  const dataQuery = useQuery({
    queryKey: ['admin-module', moduleKey],
    queryFn: async () => {
      switch (moduleKey) {
        case 'customers':
          return adminSdk.customers();
        case 'wholesale':
          return adminSdk.wholesaleApplications();
        case 'finance-vat': {
          const [summary, pol] = await Promise.all([
            adminSdk.financeVat(30).catch(() => ({})),
            adminSdk.taxPolicy().catch(() => ({})),
          ]);
          if (pol?.tax?.vatRatePercent != null) setVatRate(String(pol.tax.vatRatePercent));
          if (typeof pol?.tax?.priceInclusive === 'boolean') setTaxInclusive(pol.tax.priceInclusive);
          if (pol?.gateway?.feeRatePercent != null) setGatewayFeeRate(String(pol.gateway.feeRatePercent));
          if (typeof pol?.gateway?.passThroughToCustomer === 'boolean') setPassThrough(pol.gateway.passThroughToCustomer);
          return { summary, policy: pol };
        }
        case 'blog':
          return adminSdk.blogPosts({ limit: 40 });
        case 'brands':
          return adminSdk.brands();
        case 'trust-badges':
          return adminSdk.trustBadges();
        case 'coupons':
          return adminSdk.coupons();
        case 'ob-points':
          return adminSdk.obPointsOverview().catch(() => ({}));
        case 'flash-sales':
          return adminSdk.flashSales();
        case 'settings': {
          const s = await adminSdk.globalSettings();
          const obj = s?.settings || s || {};
          if (obj.announcementBarEn || obj.announcement) setSiteAnnouncement(String(obj.announcementBarEn || obj.announcement || ''));
          if (obj.supportEmail) setSiteSupportEmail(String(obj.supportEmail));
          return obj;
        }
        case 'team':
          return adminSdk.teamMembers();
        case 'brevo-email':
          return adminSdk.brevoEmails();
        case 'audit-logs':
          return adminSdk.auditLogs({ limit: 50 });
        case 'notifications':
          return adminSdk.notifications();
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

  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-module', moduleKey] });

  // Mutations
  const approveWholesaleMut = useMutation({
    mutationFn: (id: string) => adminSdk.updateWholesaleApplication(id, { status: 'approved' }).catch(() => adminSdk.approveWholesale(id)),
    onSuccess: () => { Alert.alert('Approved', 'Wholesale partner mode unlocked!'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const revokeWholesaleMut = useMutation({
    mutationFn: (id: string) => adminSdk.updateWholesaleApplication(id, { status: 'rejected' }).catch(() => adminSdk.revokeWholesale(id)),
    onSuccess: () => { Alert.alert('Updated', 'Application rejected / revoked.'); invalidate(); },
  });

  const saveVatMut = useMutation({
    mutationFn: () =>
      adminSdk.updateTaxPolicy({
        vatRatePercent: Number(vatRate) || 0,
        priceInclusive: taxInclusive,
        gatewayFeeRatePercent: Number(gatewayFeeRate) || 0,
        passThroughToCustomer: passThrough,
      }),
    onSuccess: () => { Alert.alert('Saved', 'Live VAT Policy updated on Storefront Web & Mobile!'); invalidate(); },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const createCouponMut = useMutation({
    mutationFn: () =>
      adminSdk.createCoupon({
        code: couponCode.trim().toUpperCase(),
        type: couponType,
        value: Number(couponValue) || 10,
        minOrder: Number(couponMinOrder) || 0,
        active: true,
      }),
    onSuccess: () => { setCouponCode(''); Alert.alert('Created', 'Coupon is now live on Storefront!'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const deleteCouponMut = useMutation({
    mutationFn: (id: string | number) => adminSdk.deleteCoupon(id),
    onSuccess: invalidate,
  });

  const createBrandMut = useMutation({
    mutationFn: () => adminSdk.createBrand({ nameEn: brandName.trim(), nameBn: brandName.trim() }),
    onSuccess: () => { setBrandName(''); Alert.alert('Brand Created'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const renameBrandMut = useMutation({
    mutationFn: () => adminSdk.updateBrand(editingBrand!.id, { nameEn: editingBrand!.nameEn.trim() }),
    onSuccess: () => { setEditingBrand(null); Alert.alert('Brand Renamed'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const createBadgeMut = useMutation({
    mutationFn: () => adminSdk.createTrustBadge({ nameEn: badgeName.trim(), descriptionEn: badgeDesc.trim(), iconType: 'preset', iconKey: 'ShieldCheck', active: true, showOnHome: true }),
    onSuccess: () => { setBadgeName(''); setBadgeDesc(''); Alert.alert('Trust Badge Created'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const createBlogMut = useMutation({
    mutationFn: () =>
      adminSdk.createBlogPost({
        titleEn: blogTitleEn.trim(),
        titleBn: blogTitleBn.trim() || blogTitleEn.trim(),
        coverImageUrl: blogCoverUrl.trim() || undefined,
        excerptEn: blogBody.replace(/<[^>]+>/g, '').trim().slice(0, 140),
        contentHtml: blogBody.includes('<') ? blogBody : `<p>${blogBody.trim().replace(/\n/g, '</p><p>')}</p>`,
        status: 'published',
        showInSlideshow: true,
      }),
    onSuccess: () => {
      setBlogTitleEn('');
      setBlogTitleBn('');
      setBlogCoverUrl('');
      setBlogBody('');
      Alert.alert('Published', 'Blog post is live on Blooming Blog with cover image!');
      invalidate();
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const uploadBlogMedia = async (asCover: boolean) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.85 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setBlogUploading(true);
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder: asCover ? 'bloomingbuy/blog/covers' : 'bloomingbuy/blog/media',
        isVideo: asset.type === 'video',
      });
      if (up.url) {
        if (asCover) setBlogCoverUrl(up.url);
        else {
          const snippet =
            up.resourceType === 'video'
              ? `\n<video src="${up.url}" controls></video>\n`
              : `\n<img src="${up.url}" alt="Blooming Blog" />\n`;
          setBlogBody((prev) => `${prev}${snippet}`);
        }
      }
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.response?.data?.error || e?.message);
    } finally {
      setBlogUploading(false);
    }
  };

  const togglePinMut = useMutation({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) => adminSdk.toggleBlogPin(id, isPinned),
    onSuccess: invalidate,
  });

  const inviteTeamMut = useMutation({
    mutationFn: () => {
      const cleanEmail = inviteEmail.trim().toLowerCase();
      const autoUser = inviteUsername.trim() || cleanEmail.split('@')[0].replace(/[^a-z0-9_]/gi, '').slice(0, 24);
      const tempPass = invitePassword.trim() || `Bloom#${Math.floor(100000 + Math.random() * 900000)}`;
      return adminSdk.addTeamMember({
        name: inviteName.trim(),
        username: autoUser,
        email: cleanEmail,
        password: tempPass,
        role: inviteRole,
      });
    },
    onSuccess: () => {
      setInviteName('');
      setInviteUsername('');
      setInviteEmail('');
      setInvitePassword('');
      Alert.alert('Invite Sent', 'Official invite emailed via Brevo (admin@bloomingbuy.shop).');
      invalidate();
    },
    onError: (e: any) => Alert.alert('Invite Failed', e?.response?.data?.error || e?.message),
  });

  const sendBrevoMut = useMutation({
    mutationFn: () =>
      adminSdk.brevoSend({
        from: mailFrom,
        to: mailTo.trim(),
        subject: mailSubject.trim(),
        body: mailBody.trim().replace(/\n/g, '<br/>'),
        text: mailBody.trim(),
      }),
    onSuccess: () => {
      setMailTo('');
      setMailSubject('');
      setMailBody('');
      Alert.alert('Sent', `Email dispatched from ${mailFrom} via Brevo SMTP.`);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Send Failed', e?.response?.data?.error || e?.message),
  });

  const adjustPointsMut = useMutation({
    mutationFn: () => adminSdk.adjustObPoints({ userId: pointsUserId.trim(), points: Number(pointsDelta) || 0, reason: pointsReason.trim() }),
    onSuccess: () => { setPointsUserId(''); Alert.alert('Updated', 'Customer Bloom Points adjusted.'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const saveSettingsMut = useMutation({
    mutationFn: () => adminSdk.updateGlobalSettings({ announcementBarEn: siteAnnouncement.trim(), supportEmail: siteSupportEmail.trim() }),
    onSuccess: () => { Alert.alert('Saved', 'Storefront global settings updated!'); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const saveReleaseMut = useMutation({
    mutationFn: () => adminSdk.updateMobileConfig(releaseApp, { latestVersion, minVersion, forceUpdate, releaseNotesEn }),
    onSuccess: () => { Alert.alert('Published', `Mobile release config updated for ${releaseApp.toUpperCase()}.`); invalidate(); },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const testPushMut = useMutation({
    mutationFn: () => adminSdk.testPush(),
    onSuccess: (res: any) => Alert.alert('Push Result', JSON.stringify(res)),
    onError: (e: any) => Alert.alert('Push Error', e?.response?.data?.error || e?.message),
  });

  const raw: any = dataQuery.data;
  const allItems: Array<Record<string, any>> = Array.isArray(raw)
    ? raw
    : raw?.users ||
      raw?.customers ||
      raw?.applications ||
      raw?.posts ||
      raw?.brands ||
      raw?.badges ||
      raw?.coupons ||
      raw?.campaigns ||
      raw?.members ||
      raw?.notifications ||
      raw?.logs ||
      raw?.releases ||
      raw?.data ||
      [];

  const list = search.trim()
    ? allItems.filter((it) => JSON.stringify(it).toLowerCase().includes(search.trim().toLowerCase()))
    : allItems;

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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={dataQuery.isRefetching} onRefresh={() => void dataQuery.refetch()} tintColor={palette.plum} />
        }
      >
        {/* Search Bar for list modules */}
        {['customers', 'brands', 'coupons', 'blog', 'audit-logs', 'team'].includes(moduleKey) ? (
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Filter records…"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary, borderColor: palette.border }]}
          />
        ) : null}

        {/* FINANCE & VAT LIVE EDITOR */}
        {moduleKey === 'finance-vat' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Live VAT & Payment Policy</Text>
            {raw?.summary?.totalRevenue != null ? (
              <Text style={[styles.sub, { color: palette.plum, fontWeight: '700' }]}>
                30-Day Revenue: {formatBdt(Number(raw.summary.totalRevenue || 0), 'en')} · VAT Collected: {formatBdt(Number(raw.summary.totalVat || 0), 'en')}
              </Text>
            ) : null}
            <Text style={[styles.label, { color: palette.textPrimary }]}>VAT Rate (%)</Text>
            <TextInput value={vatRate} onChangeText={setVatRate} keyboardType="decimal-pad" style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.textPrimary }]}>Product Prices are VAT Inclusive</Text>
              <Switch value={taxInclusive} onValueChange={setTaxInclusive} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
            </View>
            <Text style={[styles.label, { color: palette.textPrimary }]}>Future Gateway Fee (%)</Text>
            <TextInput value={gatewayFeeRate} onChangeText={setGatewayFeeRate} keyboardType="decimal-pad" style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.textPrimary }]}>Pass Gateway Fee to Customer</Text>
              <Switch value={passThrough} onValueChange={setPassThrough} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
            </View>
            <LuxuryButton label="Save Live Tax Policy" loading={saveVatMut.isPending} onPress={() => saveVatMut.mutate()} />
          </View>
        )}

        {/* CREATE COUPON FORM */}
        {moduleKey === 'coupons' && hasAdminPermission(admin?.role, 'coupons', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Create Storefront Coupon</Text>
            <TextInput value={couponCode} onChangeText={setCouponCode} autoCapitalize="characters" placeholder="Code (e.g. BLOOM15)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.rowGap}>
              {(['percent', 'fixed'] as const).map((t) => (
                <Pressable key={t} onPress={() => setCouponType(t)} style={[styles.pillBtn, { backgroundColor: couponType === t ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border }]}>
                  <Text style={{ color: couponType === t ? '#FFFFFF' : palette.textPrimary, fontWeight: '700', fontSize: 12 }}>{t.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={couponValue} onChangeText={setCouponValue} keyboardType="decimal-pad" placeholder="Value" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
              <TextInput value={couponMinOrder} onChangeText={setCouponMinOrder} keyboardType="decimal-pad" placeholder="Min Order (৳)" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
            </View>
            <LuxuryButton label="Create Coupon" loading={createCouponMut.isPending} disabled={!couponCode.trim()} onPress={() => createCouponMut.mutate()} icon={<Plus size={16} color="#FFFFFF" />} />
          </View>
        )}

        {/* CREATE BRAND FORM */}
        {moduleKey === 'brands' && hasAdminPermission(admin?.role, 'brands', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Add Brand (or Tap Existing Brand to Rename)</Text>
            <TextInput value={brandName} onChangeText={setBrandName} placeholder="Brand Name" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label="Add Brand" loading={createBrandMut.isPending} disabled={!brandName.trim()} onPress={() => createBrandMut.mutate()} />
          </View>
        )}

        {/* CREATE TRUST BADGE */}
        {moduleKey === 'trust-badges' && hasAdminPermission(admin?.role, 'trustBadges', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Create Trust Badge</Text>
            <TextInput value={badgeName} onChangeText={setBadgeName} placeholder="Badge Name (e.g. 100% Authentic)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={badgeDesc} onChangeText={setBadgeDesc} placeholder="Short description" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label="Create Trust Badge" loading={createBadgeMut.isPending} disabled={!badgeName.trim()} onPress={() => createBadgeMut.mutate()} />
          </View>
        )}

        {/* CREATE BLOG POST (With Cloudinary Cover & Inline Photo/Video Upload) */}
        {moduleKey === 'blog' && hasAdminPermission(admin?.role, 'blog', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Publish Blooming Blog Post</Text>
            <TextInput value={blogTitleEn} onChangeText={setBlogTitleEn} placeholder="Post Title (English) *" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={blogTitleBn} onChangeText={setBlogTitleBn} placeholder="পোস্টের শিরোনাম (বাংলা)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.rowGap}>
              <Pressable onPress={() => void uploadBlogMedia(true)} disabled={blogUploading} style={[styles.miniAction, { backgroundColor: palette.goldTint }]}>
                <ImageIcon size={14} color={palette.plum} />
                <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                  {blogUploading ? 'Uploading…' : blogCoverUrl ? 'Cover Uploaded ✓' : 'Upload Cover Image'}
                </Text>
              </Pressable>
              <Pressable onPress={() => void uploadBlogMedia(false)} disabled={blogUploading} style={[styles.miniAction, { backgroundColor: palette.goldTint }]}>
                <Plus size={14} color={palette.plum} />
                <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Insert Photo/Video</Text>
              </Pressable>
            </View>
            <TextInput value={blogBody} onChangeText={setBlogBody} multiline placeholder="Write post content or insert media above…" placeholderTextColor={palette.textMuted} style={[styles.input, { minHeight: 92, textAlignVertical: 'top', paddingTop: 10, color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label="Publish Post" loading={createBlogMut.isPending} disabled={!blogTitleEn.trim() || !blogBody.trim()} onPress={() => createBlogMut.mutate()} />
          </View>
        )}

        {/* BLOOM POINTS ADJUSTER */}
        {moduleKey === 'ob-points' && hasAdminPermission(admin?.role, 'obPoints', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Adjust Customer Bloom Points</Text>
            <TextInput value={pointsUserId} onChangeText={setPointsUserId} placeholder="Customer User ID (from Customers 360)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={pointsDelta} onChangeText={setPointsDelta} keyboardType="numeric" placeholder="Points (+/- e.g. 100)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={pointsReason} onChangeText={setPointsReason} placeholder="Reason" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label="Apply Bloom Points" loading={adjustPointsMut.isPending} disabled={!pointsUserId.trim()} onPress={() => adjustPointsMut.mutate()} />
          </View>
        )}

        {/* STOREFRONT SETTINGS */}
        {moduleKey === 'settings' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Global Storefront Settings</Text>
            <Text style={[styles.label, { color: palette.textPrimary }]}>Top Announcement Banner</Text>
            <TextInput value={siteAnnouncement} onChangeText={setSiteAnnouncement} placeholder="Announcement bar message" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <Text style={[styles.label, { color: palette.textPrimary }]}>Support Email (Brevo)</Text>
            <TextInput value={siteSupportEmail} onChangeText={setSiteSupportEmail} autoCapitalize="none" style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label="Save Global Settings" loading={saveSettingsMut.isPending} onPress={() => saveSettingsMut.mutate()} />
          </View>
        )}

        {/* TEAM INVITE & RBAC */}
        {moduleKey === 'team' && hasAdminPermission(admin?.role, 'adminUsers', 'edit') && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Invite Staff Member (Brevo Offer Email)</Text>
            <TextInput value={inviteName} onChangeText={setInviteName} placeholder="Full Name *" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={inviteEmail} onChangeText={setInviteEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email Address *" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={inviteUsername} onChangeText={setInviteUsername} autoCapitalize="none" placeholder="Username (auto from email if blank)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={invitePassword} onChangeText={setInvitePassword} secureTextEntry placeholder="Temp Password (auto-generated if blank)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.rowGap}>
              {(['admin', 'staff'] as const).map((r) => (
                <Pressable key={r} onPress={() => setInviteRole(r)} style={[styles.pillBtn, { backgroundColor: inviteRole === r ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border }]}>
                  <Text style={{ color: inviteRole === r ? '#FFFFFF' : palette.textPrimary, fontWeight: '700', fontSize: 12 }}>{r.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
            <LuxuryButton label="Send Official Invite" loading={inviteTeamMut.isPending} disabled={!inviteName.trim() || !inviteEmail.trim()} onPress={() => inviteTeamMut.mutate()} />
          </View>
        )}

        {/* BREVO EMAIL SEND */}
        {moduleKey === 'brevo-email' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Compose Email (Brevo SMTP)</Text>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Send From Mailbox</Text>
            <View style={styles.rowGap}>
              {(['admin@bloomingbuy.shop', 'contact@bloomingbuy.shop', 'no-reply@bloomingbuy.shop'] as const).map((addr) => (
                <Pressable
                  key={addr}
                  onPress={() => setMailFrom(addr)}
                  style={[
                    styles.pillBtn,
                    {
                      backgroundColor: mailFrom === addr ? palette.plumButton : palette.surfaceMuted,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: mailFrom === addr ? '#FFFFFF' : palette.textPrimary, fontWeight: '700', fontSize: 11.5 }}>
                    {addr}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={mailTo} onChangeText={setMailTo} autoCapitalize="none" keyboardType="email-address" placeholder="Recipient email" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={mailSubject} onChangeText={setMailSubject} placeholder="Subject" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={mailBody} onChangeText={setMailBody} multiline placeholder="Message body…" placeholderTextColor={palette.textMuted} style={[styles.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 10, color: palette.textPrimary, borderColor: palette.border }]} />
            <LuxuryButton label={`Send from ${mailFrom.split('@')[0]}@`} loading={sendBrevoMut.isPending} disabled={!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()} onPress={() => sendBrevoMut.mutate()} />
          </View>
        )}

        {/* MOBILE APP RELEASES & OTA CONTROL */}
        {moduleKey === 'mobile-releases' && (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>OTA & Store Update Controller</Text>
            <View style={styles.rowGap}>
              {(['store', 'admin'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    setReleaseApp(k);
                    const found = allItems.find((r) => (r.app || r.appKey) === k);
                    if (found) {
                      setLatestVersion(found.latestVersion || '1.0.0');
                      setMinVersion(found.minVersion || '1.0.0');
                      setForceUpdate(Boolean(found.forceUpdate));
                      setReleaseNotesEn(found.releaseNotesEn || '');
                    }
                  }}
                  style={[styles.pillBtn, { backgroundColor: releaseApp === k ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border }]}
                >
                  <Text style={{ color: releaseApp === k ? '#FFFFFF' : palette.textPrimary, fontWeight: '700', fontSize: 12 }}>
                    {k === 'store' ? 'Storefront App' : 'Admin CRM App'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={latestVersion} onChangeText={setLatestVersion} placeholder="Latest Version" style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={minVersion} onChangeText={setMinVersion} placeholder="Minimum Version" style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
            <TextInput value={releaseNotesEn} onChangeText={setReleaseNotesEn} multiline placeholder="Release Notes" style={[styles.input, { minHeight: 68, color: palette.textPrimary, borderColor: palette.border }]} />
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: palette.textPrimary }]}>Force Update Gate</Text>
              <Switch value={forceUpdate} onValueChange={setForceUpdate} trackColor={{ false: '#D6C6DC', true: '#B42318' }} />
            </View>
            <LuxuryButton label="Save Release Config" loading={saveReleaseMut.isPending} onPress={() => saveReleaseMut.mutate()} />
            <LuxuryButton label="Send Test Push" variant="outline" loading={testPushMut.isPending} onPress={() => testPushMut.mutate()} icon={<BellRing size={16} color="#4B004B" />} />
          </View>
        )}

        {/* RECORDS LIST */}
        {list.map((item, idx) => {
          const id = String(item.id || idx);
          return (
            <Pressable
              key={id}
              onPress={() => {
                if (moduleKey === 'customers') setSelectedCustomer(item);
              }}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={2}>
                  {item.titleEn || item.nameEn || item.businessName || item.name || item.code || item.subject || item.action || item.username || item.app || `#${id}`}
                </Text>
                {item.status || item.role || item.userType ? (
                  <BadgePill label={String(item.status || item.role || item.userType).toUpperCase()} tone="plum" />
                ) : null}
              </View>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                {[
                  item.email,
                  item.phone,
                  item.pointsBalance != null ? `Bloom Points: ${item.pointsBalance}` : '',
                  item.excerptEn,
                  item.recipient,
                  item.value != null ? `Value: ${item.value}` : '',
                  item.latestVersion ? `v${item.latestVersion}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>

              {moduleKey === 'wholesale' && (
                <View style={styles.rowGap}>
                  <Pressable onPress={() => approveWholesaleMut.mutate(id)} style={[styles.miniAction, { backgroundColor: palette.successSoft }]}>
                    <CheckCircle2 size={15} color={palette.success} />
                    <Text style={{ color: palette.success, fontWeight: '700', fontSize: 12 }}>Approve</Text>
                  </Pressable>
                  <Pressable onPress={() => revokeWholesaleMut.mutate(id)} style={[styles.miniAction, { backgroundColor: palette.dangerSoft }]}>
                    <XCircle size={15} color={palette.danger} />
                    <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Revoke</Text>
                  </Pressable>
                </View>
              )}

              {moduleKey === 'blog' && (
                <View style={styles.rowGap}>
                  <Pressable onPress={() => togglePinMut.mutate({ id, isPinned: !item.isPinned })} style={[styles.miniAction, { backgroundColor: palette.goldTint }]}>
                    <Pin size={14} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                      {item.isPinned ? 'Unpin' : 'Pin Post'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {moduleKey === 'brands' && (
                <View style={styles.rowGap}>
                  <Pressable onPress={() => setEditingBrand({ id, nameEn: String(item.nameEn || item.name || '') })} style={[styles.miniAction, { backgroundColor: palette.goldTint }]}>
                    <Edit3 size={14} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Rename Brand</Text>
                  </Pressable>
                </View>
              )}

              {moduleKey === 'coupons' && (
                <View style={styles.rowGap}>
                  <Pressable onPress={() => deleteCouponMut.mutate(id)} style={[styles.miniAction, { backgroundColor: palette.dangerSoft }]}>
                    <Trash2 size={14} color={palette.danger} />
                    <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Delete</Text>
                  </Pressable>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Customer 360 Quick Actions Modal */}
      <Modal visible={Boolean(selectedCustomer)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
              {selectedCustomer?.name || 'Customer 360'}
            </Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              ID: {selectedCustomer?.id} · {selectedCustomer?.email || 'No email'} · {selectedCustomer?.phone || 'No phone'}
            </Text>
            <Text style={[styles.sub, { color: palette.textPrimary, fontWeight: '700' }]}>
              Account Type: {String(selectedCustomer?.userType || 'retail').toUpperCase()} · Status: {String(selectedCustomer?.accountStatus || 'active').toUpperCase()}
            </Text>
            <View style={styles.rowGap}>
              <LuxuryButton
                label="Approve Wholesale"
                onPress={async () => {
                  await adminSdk.approveWholesale(String(selectedCustomer.id)).catch(() => {});
                  setSelectedCustomer(null);
                  invalidate();
                  Alert.alert('Wholesale Approved', 'Customer now has Personal | Wholesale mode.');
                }}
                style={{ flex: 1 }}
              />
              <LuxuryButton
                label="Toggle Suspend"
                variant="outline"
                onPress={async () => {
                  const nextStatus = selectedCustomer.accountStatus === 'suspended' ? 'active' : 'suspended';
                  await adminSdk.patchCustomerAccountStatus(String(selectedCustomer.id), { accountStatus: nextStatus });
                  setSelectedCustomer(null);
                  invalidate();
                  Alert.alert('Updated', `Account status set to ${nextStatus}.`);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <LuxuryButton label="Close" variant="outline" onPress={() => setSelectedCustomer(null)} />
          </View>
        </View>
      </Modal>

      {/* Brand Rename Modal */}
      <Modal visible={Boolean(editingBrand)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>Rename Brand</Text>
            <TextInput
              value={editingBrand?.nameEn || ''}
              onChangeText={(txt) => setEditingBrand((b) => (b ? { ...b, nameEn: txt } : null))}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <LuxuryButton label="Save Brand Name" loading={renameBrandMut.isPending} onPress={() => renameBrandMut.mutate()} />
            <LuxuryButton label="Cancel" variant="outline" onPress={() => setEditingBrand(null)} />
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
  input: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  pillBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  miniAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(20,10,24,0.72)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
});
