import React, { useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Gift, Package, ShieldCheck, Sparkles, Truck } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function NotificationsScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';
  const [enablingPush, setEnablingPush] = useState(false);

  const ordersQ = useQuery({
    queryKey: ['notif-orders'],
    queryFn: () => storefrontApi.orders(1),
    enabled: Boolean(user),
  });
  const flashQ = useQuery({
    queryKey: ['notif-flash', locale],
    queryFn: () => storefrontApi.flashSales(locale),
  });
  const pointsQ = useQuery({
    queryKey: ['notif-points'],
    queryFn: () => storefrontApi.obPointsLedger(1),
    enabled: Boolean(user),
  });

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(isBn ? 'অনুমতি প্রয়োজন' : 'Permission Needed', isBn ? 'ফোনের সেটিংস থেকে নোটিফিকেশন চালু করুন।' : 'Enable notifications in Android Settings to receive live order alerts.');
        return;
      }
      const dev = await Notifications.getDevicePushTokenAsync().catch(() => null);
      const fcmToken = typeof dev?.data === 'string' ? dev.data : '';
      if (fcmToken) {
        await storefrontApi.registerPushToken({
          fcmToken,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          locale,
          appVersion: Constants.expoConfig?.version || '1.0.0',
        });
      }
      Alert.alert(isBn ? 'চালু হয়েছে' : 'Push Alerts Active', isBn ? 'অর্ডার আপডেট ও ফ্ল্যাশ ডিল নোটিফিকেশন চালু আছে।' : 'You will now receive live order, delivery, and flash sale notifications.');
    } catch (err: any) {
      Alert.alert('Notification Setup', err?.message || 'Push notifications are enabled locally.');
    } finally {
      setEnablingPush(false);
    }
  };

  const orders: any[] = Array.isArray(ordersQ.data?.orders) ? ordersQ.data.orders : [];
  const campaigns: any[] = Array.isArray(flashQ.data?.campaigns) ? flashQ.data.campaigns : [];
  const ledger: any[] = Array.isArray(pointsQ.data?.ledger || pointsQ.data?.entries) ? (pointsQ.data?.ledger || pointsQ.data?.entries) : [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={ordersQ.isRefetching || flashQ.isRefetching}
            onRefresh={() => {
              void ordersQ.refetch();
              void flashQ.refetch();
              void pointsQ.refetch();
            }}
            tintColor={STOREFRONT_COLORS.plum}
          />
        }
      >
        {/* Push opt-in banner */}
        <View style={styles.pushBanner}>
          <View style={styles.bellWrap}>
            <Bell size={20} color={STOREFRONT_COLORS.plum} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.pushTitle}>
              {isBn ? 'লাইভ অর্ডার ও অফার নোটিফিকেশন' : 'Live Order & Offer Alerts'}
            </Text>
            <Text style={styles.pushSub}>
              {isBn
                ? 'কুরিয়ার আপডেট, ফ্ল্যাশ সেল ও ব্লুম পয়েন্ট অ্যালার্ট সরাসরি ফোনে পান।'
                : 'Get instant courier tracking updates, flash sales, and Bloom Points alerts.'}
            </Text>
          </View>
          <LuxuryButton
            label={isBn ? 'চালু করুন' : 'Enable'}
            loading={enablingPush}
            onPress={handleEnablePush}
            style={{ paddingHorizontal: 14, minHeight: 38 }}
          />
        </View>

        {/* Order status notifications */}
        {orders.slice(0, 6).map((o) => (
          <Pressable
            key={`ord-${o.id}`}
            onPress={() => router.push({ pathname: '/track', params: { orderNumber: o.orderNumber || o.id } })}
            style={styles.card}
          >
            <View style={styles.iconCircle}>
              <Truck size={18} color={STOREFRONT_COLORS.plum} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>
                  {isBn ? `অর্ডার #${o.orderNumber || o.id}` : `Order #${o.orderNumber || o.id}`}
                </Text>
                <BadgePill label={String(o.status || 'pending').toUpperCase()} tone="plum" />
              </View>
              <Text style={styles.cardSub}>
                {isBn ? 'মোট' : 'Total'}: {formatBdt(Number(o.total ?? o.totalAmount ?? 0), locale)} · {isBn ? 'ট্র্যাক করতে ট্যাপ করুন' : 'Tap to track live delivery'}
              </Text>
            </View>
          </Pressable>
        ))}

        {/* Flash deal alerts */}
        {campaigns.map((c) => (
          <Pressable key={`fl-${c.id}`} onPress={() => router.push('/(tabs)/shop')} style={styles.card}>
            <View style={[styles.iconCircle, { backgroundColor: '#FDF1D6' }]}>
              <Sparkles size={18} color={STOREFRONT_COLORS.goldInk} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>{isBn ? c.titleBn || c.titleEn || 'ফ্ল্যাশ ডিল লাইভ!' : c.titleEn || 'Flash Campaign Live!'}</Text>
              <Text style={styles.cardSub}>
                {isBn ? 'সীমিত সময়ের বিশেষ ছাড় চলছে — এখনই শপিং করুন।' : 'Limited-time savings are active now. Tap to shop!'}
              </Text>
            </View>
          </Pressable>
        ))}

        {/* Bloom Points ledger alerts */}
        {ledger.slice(0, 4).map((entry: any, i: number) => (
          <Pressable key={`pt-${entry.id || i}`} onPress={() => router.push('/rewards')} style={styles.card}>
            <View style={[styles.iconCircle, { backgroundColor: '#ECFDF3' }]}>
              <Gift size={18} color={STOREFRONT_COLORS.success} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>
                {Number(entry.points || 0) >= 0 ? `+${entry.points}` : entry.points} {isBn ? 'ব্লুম পয়েন্ট' : 'Bloom Points'}
              </Text>
              <Text style={styles.cardSub}>{entry.reason || entry.description || 'Loyalty reward update'}</Text>
            </View>
          </Pressable>
        ))}

        {/* Welcome / authenticity note */}
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <ShieldCheck size={18} color={STOREFRONT_COLORS.plum} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.cardTitle}>
              {isBn ? 'ব্লুমিং বাই-এ স্বাগতম!' : 'Welcome to Blooming Buy'}
            </Text>
            <Text style={styles.cardSub}>
              {isBn
                ? '১০০% অরিজিনাল পণ্য, সারাদেশে ক্যাশ অন ডেলিভারি এবং প্রতিটি অর্ডারে ব্লুম পয়েন্ট।'
                : '100% authentic products, nationwide Cash on Delivery, and Bloom Points on every order.'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 12, paddingBottom: 36 },
  pushBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    padding: 14,
  },
  bellWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  pushSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 17 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  cardSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 17 },
});
