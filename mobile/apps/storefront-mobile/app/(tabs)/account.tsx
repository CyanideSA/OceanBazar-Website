import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import {
  Building2,
  ChevronRight,
  Gift,
  Globe,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  Truck,
  UserCheck,
} from 'lucide-react-native';
import { BadgePill, InAppUpdaterCard, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { storeOtaDriver } from '../../src/lib/storage';
import { useStoreApp } from '../../src/stores/useStoreApp';

const BRAND_LOGO = require('../../assets/bloomingbuy-logo.png');

export default function AccountTab() {
  const { locale, setLocale, user, clearSession, bootstrap } = useStoreApp();
  const isBn = locale === 'bn';
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  const menuItems = [
    {
      label: isBn ? 'আমার অর্ডার ও ইনভয়েস' : 'My Orders & Invoices',
      sub: isBn ? 'অর্ডার হিস্ট্রি, রিঅর্ডার ও পিডিএফ ইনভয়েস' : 'Order history, reorder & 1-page PDF invoices',
      icon: Package,
      onPress: () => router.push('/orders'),
    },
    {
      label: isBn ? 'অর্ডার ট্র্যাক করুন (গেস্ট/মেম্বার)' : 'Track Order (Guest & Member)',
      sub: isBn ? 'অর্ডার নম্বর দিয়ে লাইভ স্ট্যাটাস দেখুন' : 'Live courier & order status lookup',
      icon: Truck,
      onPress: () => router.push('/track'),
    },
    {
      label: isBn ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refunds',
      sub: isBn ? 'রিটার্ন রিকোয়েস্ট ও স্ট্যাটাস ট্র্যাক করুন' : 'Request returns and track refund progress',
      icon: RotateCcw,
      onPress: () => router.push('/returns'),
    },
    {
      label: isBn ? 'ব্লুম পয়েন্ট ও রেফারেল' : 'Bloom Points & Referrals',
      sub: isBn ? 'পয়েন্ট ব্যালেন্স, টিয়ার ও বন্ধু রেফার করুন' : 'Points ledger, tier status & referral code',
      icon: Gift,
      onPress: () => router.push('/rewards'),
    },
    {
      label: isBn ? 'সেভড ডেলিভারি ঠিকানা' : 'Saved Addresses',
      sub: isBn ? 'কুরিয়ার-ভেরিফায়েড ঠিকানা ম্যানেজ করুন' : 'Manage Pathao-verified delivery addresses',
      icon: MapPin,
      onPress: () => router.push('/addresses'),
    },
    {
      label: isBn ? 'ভেরিফায়েড হোলসেল পার্টনার' : 'Wholesale Partner Account',
      sub:
        user?.userType === 'wholesale'
          ? isBn ? 'সক্রিয় ✓ — হোম/শপ থেকে সুইচ করুন' : 'Verified ✓ — Switch mode on Home/Shop'
          : isBn ? 'বাল্ক প্রাইসের জন্য আবেদন করুন' : 'Apply for verified wholesale tier pricing',
      icon: Building2,
      onPress: () => router.push('/wholesale-apply'),
    },
    {
      label: isBn ? 'লাইভ সাপোর্ট চ্যাট' : 'Live Support Chat',
      sub: isBn ? 'ব্লুমিং বাই টিমের সাথে সরাসরি কথা বলুন' : 'Chat live with Blooming Buy support',
      icon: MessageCircle,
      onPress: () => router.push('/chat'),
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <Image source={BRAND_LOGO} style={{ width: 140, height: 38 }} resizeMode="contain" />
          <BadgePill label={isBn ? 'ক্যাশ অন ডেলিভারি' : 'COD Store'} tone="gold" />
        </View>

        {/* Profile / Sign In Card */}
        {user ? (
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(user.name || 'B').slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{user.name}</Text>
              <Text style={styles.userMeta}>{user.email || user.phone}</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                <BadgePill
                  label={user.userType === 'wholesale' ? 'WHOLESALE PARTNER' : 'BLOOMING MEMBER'}
                  tone={user.userType === 'wholesale' ? 'magenta' : 'plum'}
                />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.guestCard}>
            <Text style={styles.guestTitle}>
              {isBn ? 'আপনার ব্লুমিং বাই অ্যাকাউন্ট' : 'Your Blooming Buy Account'}
            </Text>
            <Text style={styles.guestSub}>
              {isBn
                ? 'সাইন ইন করলে ব্লুম পয়েন্ট, সেভড ঠিকানা এবং সব অর্ডার একসাথে পাবেন।'
                : 'Sign in with Google, OTP, or password to unlock Bloom Points, saved addresses & returns.'}
            </Text>
            <LuxuryButton
              label={isBn ? 'সাইন ইন / অ্যাকাউন্ট খুলুন' : 'Sign In / Create Account'}
              onPress={() => router.push('/auth')}
              icon={<UserCheck size={16} color="#FFFFFF" />}
              locale={locale}
            />
          </View>
        )}

        {/* Menu List */}
        <View style={styles.menuCard}>
          {menuItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Pressable
                key={item.label}
                onPress={item.onPress}
                style={[styles.menuRow, idx < menuItems.length - 1 && styles.menuBorder]}
              >
                <View style={styles.iconBox}>
                  <Icon size={18} color={STOREFRONT_COLORS.plum} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuSub}>{item.sub}</Text>
                </View>
                <ChevronRight size={18} color={STOREFRONT_COLORS.textMuted} />
              </Pressable>
            );
          })}
        </View>

        {/* Language Toggle (বাংলা / English) */}
        <View style={styles.langCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Globe size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.menuLabel}>{isBn ? 'ভাষা (বাংলা / English)' : 'Language (বাংলা / English)'}</Text>
          </View>
          <View style={styles.langBtns}>
            <Pressable
              onPress={() => setLocale('bn', true)}
              style={[styles.langBtn, locale === 'bn' && styles.langBtnActive]}
            >
              <Text style={[styles.langBtnText, locale === 'bn' && { color: '#FFFFFF' }]}>বাংলা</Text>
            </Pressable>
            <Pressable
              onPress={() => setLocale('en', true)}
              style={[styles.langBtn, locale === 'en' && styles.langBtnActive]}
            >
              <Text style={[styles.langBtnText, locale === 'en' && { color: '#FFFFFF' }]}>English</Text>
            </Pressable>
          </View>
        </View>

        {/* Settings -> App Updates (Dual In-App OTA + Play/App Store) */}
        <InAppUpdaterCard
          appName="Blooming Buy"
          currentVersion={appVersion}
          locale={locale}
          otaDriver={storeOtaDriver}
          fetchRelease={async () => {
            const b = bootstrap || (await storefrontApi.bootstrap().catch(() => null));
            return b?.store || null;
          }}
        />

        {user ? (
          <LuxuryButton
            label={isBn ? 'সাইন আউট করুন' : 'Sign Out'}
            variant="outline"
            icon={<LogOut size={16} color={STOREFRONT_COLORS.plum} />}
            onPress={() =>
              Alert.alert(isBn ? 'সাইন আউট' : 'Sign Out', isBn ? 'আপনি কি সাইন আউট করতে চান?' : 'Sign out of Blooming Buy?', [
                { text: isBn ? 'বাতিল' : 'Cancel', style: 'cancel' },
                { text: isBn ? 'সাইন আউট' : 'Sign Out', style: 'destructive', onPress: () => void clearSession() },
              ])
            }
            locale={locale}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#F2E4C6' },
  userName: { fontSize: 17, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  userMeta: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  guestCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 18,
    gap: 10,
  },
  guestTitle: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  guestSub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
  menuCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: STOREFRONT_COLORS.border },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  menuSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, marginTop: 1 },
  langCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 10,
  },
  langBtns: { flexDirection: 'row', gap: 8 },
  langBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langBtnActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  langBtnText: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
