import React from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Briefcase,
  Globe,
  LogOut,
  MessageSquare,
  Package,
  Share2,
} from 'lucide-react-native';
import { calculateBloomPointsValue, formatBdt, getBloomTier } from '@bloomingbuy/shared-core';
import { BadgePill, InAppUpdaterCard, LuxuryButton, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../../src/lib/api';
import { storeOtaDriver } from '../../src/lib/storage';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function AccountScreen() {
  const { locale, setLocale, user, isAuthenticated, clearSession, bootstrap } = useStoreApp();
  const isBn = locale === 'bn';

  const pointsQ = useQuery({
    queryKey: ['bloom-points'],
    queryFn: storefrontApi.bloomPoints,
    enabled: isAuthenticated,
  });

  const pointsBalance = Number(pointsQ.data?.balance ?? 0);
  const tier = getBloomTier(Number(user?.lifetimeSpend || 0));
  const pointsValueBdt = calculateBloomPointsValue(pointsBalance);
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  const handleShareApp = async () => {
    await Share.share({
      message: isBn
        ? 'ব্লুমিং বাই থেকে ১০০% আসল বিউটি ও লাইফস্টাইল পণ্য কিনুন: https://bloomingbuy.shop'
        : 'Shop 100% authentic beauty & lifestyle picks at Blooming Buy: https://bloomingbuy.shop',
    });
  };

  const handleWholesaleApply = () => {
    if (!isAuthenticated) {
      router.push('/auth');
      return;
    }
    Alert.alert(
      isBn ? 'হোলসেল অ্যাকাউন্ট আবেদন' : 'Wholesale Account Application',
      isBn
        ? 'অ্যাডমিন যাচাই করার পর আপনার অ্যাপে পার্সোনাল ও হোলসেল সুইচার চালু হয়ে যাবে।'
        : 'Once Admins verify your business application, the Personal | Wholesale switcher unlocks automatically at the top of your app.',
      [
        { text: isBn ? 'বাতিল' : 'Cancel', style: 'cancel' },
        {
          text: isBn ? 'আবেদন পাঠান' : 'Submit Request',
          onPress: async () => {
            try {
              await storefrontApi.applyWholesale({
                companyName: `${user?.name || 'Customer'} Store`,
                phone: user?.phone || '',
                email: user?.email || '',
              });
              Alert.alert(isBn ? 'সফল' : 'Submitted', isBn ? 'আপনার হোলসেল আবেদন জমা হয়েছে।' : 'Your wholesale application is under review.');
            } catch {
              Alert.alert('Info', 'Please complete your business profile or contact support via Live Chat.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>{isBn ? 'আমার অ্যাকাউন্ট ও সেটিংস' : 'Account & Settings'}</Text>

        {/* Auth / Profile Card */}
        {isAuthenticated && user ? (
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(user.name || 'B').slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{user.name}</Text>
              <Text style={styles.userSub}>{user.email || user.phone}</Text>
              <View style={styles.badgeRow}>
                <BadgePill label={`${tier} · Bloom Points`} tone="gold" />
                {user.userType === 'wholesale' ? (
                  <BadgePill label={isBn ? 'ভেরিফায়েড হোলসেল ✓' : 'Verified Wholesale ✓'} tone="magenta" />
                ) : null}
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.guestCard}>
            <Text style={styles.guestTitle}>
              {isBn ? 'ব্লুম পয়েন্ট ও অর্ডার ট্র্যাকিং পান' : 'Sign in for Bloom Points & Fast Reorder'}
            </Text>
            <Text style={styles.guestSub}>
              {isBn
                ? 'সাইন ইন করলে আপনার আগের গেস্ট অর্ডারগুলোও ইমেইল অনুযায়ী স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                : 'Your past guest orders auto-link by email the moment you sign in.'}
            </Text>
            <LuxuryButton
              label={isBn ? 'সাইন ইন / রেজিস্টার করুন' : 'Sign In / Create Account'}
              onPress={() => router.push('/auth')}
              locale={locale}
              style={{ marginTop: 10 }}
            />
          </View>
        )}

        {/* Bloom Points Wallet */}
        {isAuthenticated ? (
          <View style={styles.walletCard}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                <Award size={20} color={STOREFRONT_COLORS.gold} />
                <Text style={styles.walletLabel}>{isBn ? 'ব্লুম পয়েন্ট ওয়ালেট' : 'Bloom Points Wallet'}</Text>
              </View>
              <BadgePill label={tier} tone="gold" />
            </View>
            <Text style={styles.walletPts}>
              {pointsBalance.toLocaleString()} {isBn ? 'পয়েন্ট' : 'pts'}
            </Text>
            <Text style={styles.walletVal}>
              {isBn ? 'সমমূল্য ছাড়:' : 'Redeemable value:'} {formatBdt(pointsValueBdt, locale)}
            </Text>
          </View>
        ) : null}

        {/* Quick Links */}
        <View style={styles.menuCard}>
          <Pressable onPress={() => router.push('/orders')} style={styles.menuItem}>
            <Package size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.menuText}>{isBn ? 'আমার অর্ডার ও ট্র্যাকিং' : 'Orders & Live Tracking'}</Text>
          </Pressable>

          <Pressable onPress={() => router.push('/chat')} style={styles.menuItem}>
            <MessageSquare size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.menuText}>{isBn ? 'লাইভ সাপোর্ট চ্যাট' : 'Live Support Chat'}</Text>
          </Pressable>

          {user?.userType !== 'wholesale' ? (
            <Pressable onPress={handleWholesaleApply} style={styles.menuItem}>
              <Briefcase size={18} color={STOREFRONT_COLORS.cta} />
              <Text style={styles.menuText}>
                {isBn ? 'হোলসেল অ্যাকাউন্টের জন্য আবেদন করুন' : 'Apply for Verified Wholesale Account'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable onPress={handleShareApp} style={styles.menuItem}>
            <Share2 size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.menuText}>{isBn ? 'রেফার করুন ও অ্যাপ শেয়ার করুন' : 'Refer & Share Blooming Buy'}</Text>
          </Pressable>

          <Pressable onPress={() => setLocale(isBn ? 'en' : 'bn', true)} style={styles.menuItem}>
            <Globe size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.menuText}>
              {isBn ? 'ভাষা পরিবর্তন করুন (English)' : 'Switch Language (বাংলা)'}
            </Text>
          </Pressable>
        </View>

        {/* Settings -> App Updates (Instant Contabo OTA + Google Play / App Store) */}
        <InAppUpdaterCard
          appName="Blooming Buy"
          currentVersion={appVersion}
          currentOtaVersion={bootstrap?.store?.otaVersion || '1.0.0-ota.1'}
          locale={locale}
          otaDriver={storeOtaDriver}
          fetchRelease={async () => {
            const boot = await storefrontApi.bootstrap();
            return boot?.store || null;
          }}
        />

        {isAuthenticated ? (
          <Pressable
            onPress={async () => {
              await clearSession();
            }}
            style={styles.logoutBtn}
          >
            <LogOut size={16} color={STOREFRONT_COLORS.danger} />
            <Text style={styles.logoutText}>{isBn ? 'লগ আউট করুন' : 'Sign Out'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  heading: { fontSize: 24, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
  },
  avatar: {
    height: 54,
    width: 54,
    borderRadius: 27,
    backgroundColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: STOREFRONT_COLORS.goldSoft, fontSize: 20, fontWeight: '800' },
  userName: { fontSize: 17, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  userSub: { fontSize: 12, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  guestCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 18,
    gap: 6,
  },
  guestTitle: { fontSize: 17, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  guestSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  walletCard: {
    borderRadius: RADIUS.xl,
    backgroundColor: STOREFRONT_COLORS.plum,
    padding: 18,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletLabel: { color: STOREFRONT_COLORS.goldSoft, fontSize: 13, fontWeight: '700' },
  walletPts: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 4 },
  walletVal: { color: STOREFRONT_COLORS.goldSoft, fontSize: 12 },
  menuCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  menuItem: {
    minHeight: TOUCH_MIN + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  menuText: { fontSize: 14, fontWeight: '600', color: STOREFRONT_COLORS.plum, flex: 1 },
  logoutBtn: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: STOREFRONT_COLORS.dangerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.danger },
});
