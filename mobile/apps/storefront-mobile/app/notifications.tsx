import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, Gift, ShieldCheck, Sparkles, Truck } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { formatBdt } from '@bloomingbuy/shared-core';
import { storefrontApi } from '../src/lib/api';
import { storeTokenStorage } from '../src/lib/storage';
import { useStoreApp } from '../src/stores/useStoreApp';

async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  const channels = [
    { id: 'orders', name: 'Order & Delivery Updates' },
    { id: 'chat', name: 'Live Support Messages' },
    { id: 'deals', name: 'Flash Deals & Offers' },
    { id: 'general', name: 'General Alerts' },
  ];
  for (const ch of channels) {
    await Notifications.setNotificationChannelAsync(ch.id, {
      name: ch.name,
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 220, 140, 220],
      lightColor: '#830283',
    }).catch(() => {});
  }
}

export default function NotificationsScreen() {
  const qc = useQueryClient();
  const { locale, user, pushEnabled, setPushEnabled } = useStoreApp();
  const isBn = locale === 'bn';

  const [enablingPush, setEnablingPush] = useState(false);
  const [permStatus, setPermStatus] = useState<string>('undetermined');

  useEffect(() => {
    void (async () => {
      await ensureAndroidChannels();
      const cur = await Notifications.getPermissionsAsync().catch(() => null);
      if (cur?.status) {
        setPermStatus(cur.status);
        if (cur.status === 'granted' && !pushEnabled) {
          setPushEnabled(true);
        }
      }
    })();
  }, [pushEnabled, setPushEnabled]);

  const serverNotifsQ = useQuery({
    queryKey: ['storefront-notifications'],
    queryFn: () => storefrontApi.storefrontNotifications().catch(() => ({ notifications: [] })),
    enabled: Boolean(user),
  });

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

  const markReadMut = useMutation({
    mutationFn: (id: string) => storefrontApi.markNotificationRead(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['storefront-notifications'] }),
  });

  const markAllMut = useMutation({
    mutationFn: () => storefrontApi.markAllNotificationsRead(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['storefront-notifications'] }),
  });

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      await ensureAndroidChannels();
      let { status, canAskAgain } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        const req = await Notifications.requestPermissionsAsync();
        status = req.status;
        canAskAgain = req.canAskAgain;
      }
      setPermStatus(status);

      if (status !== 'granted') {
        Alert.alert(
          isBn ? 'নোটিফিকেশন অনুমতি প্রয়োজন' : 'Notification Permission Needed',
          isBn
            ? 'অর্ডার ও ফ্ল্যাশ ডিল অ্যালার্ট পেতে ফোনের সেটিংস থেকে নোটিফিকেশন চালু করুন।'
            : 'Please allow notifications in your phone Settings to receive live order & offer alerts.',
          [
            { text: isBn ? 'বাতিল' : 'Cancel', style: 'cancel' },
            ...(canAskAgain === false || Platform.OS === 'android'
              ? [{ text: isBn ? 'সেটিংস খুলুন' : 'Open Settings', onPress: () => void Linking.openSettings() }]
              : []),
          ],
        );
        return;
      }

      const deviceId = storeTokenStorage.getDeviceId ? await storeTokenStorage.getDeviceId() : undefined;
      const dev = await Notifications.getDevicePushTokenAsync().catch(() => null);
      const fcmToken = typeof dev?.data === 'string' ? dev.data : '';
      if (fcmToken) {
        await storefrontApi.registerPushToken({
          fcmToken,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          locale,
          appVersion: Constants.expoConfig?.version || '1.0.0',
          deviceId,
        });
      }

      setPushEnabled(true);

      // Fire an immediate local confirmation notification so the customer sees it working right away!
      await Notifications.scheduleNotificationAsync({
        content: {
          title: isBn ? 'ব্লুমিং বাই অ্যালার্ট চালু হয়েছে!' : 'Blooming Buy Alerts Enabled!',
          body: isBn
            ? 'অর্ডার আপডেট, লাইভ চ্যাট রিপ্লাই ও ফ্ল্যাশ ডিল এখন সরাসরি আপনার ফোনে আসবে।'
            : 'Live order tracking, support replies, and flash deal alerts are now active on your phone.',
          sound: true,
        },
        trigger: null,
      }).catch(() => {});

      Alert.alert(
        isBn ? 'অ্যালার্ট চালু হয়েছে ✓' : 'Push Alerts Active ✓',
        isBn
          ? 'অর্ডার আপডেট, রিটার্ন, লাইভ চ্যাট ও ফ্ল্যাশ ডিল নোটিফিকেশন এখন চালু আছে।'
          : 'You will now receive live order, delivery, chat, and flash sale notifications.',
      );
    } catch (err: any) {
      Alert.alert('Notification Setup', err?.message || 'Could not enable alerts.');
    } finally {
      setEnablingPush(false);
    }
  };

  const alertsActive = permStatus === 'granted' && pushEnabled;
  const serverNotifs: any[] = Array.isArray(serverNotifsQ.data?.notifications) ? serverNotifsQ.data.notifications : [];
  const unreadCount = serverNotifs.filter((n) => !n.read_status && !n.read).length;
  const orders: any[] = Array.isArray(ordersQ.data?.orders) ? ordersQ.data.orders : [];
  const campaigns: any[] = Array.isArray(flashQ.data?.campaigns) ? flashQ.data.campaigns : [];
  const ledger: any[] = Array.isArray(pointsQ.data?.ledger || pointsQ.data?.entries)
    ? pointsQ.data?.ledger || pointsQ.data?.entries
    : [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={serverNotifsQ.isRefetching || ordersQ.isRefetching || flashQ.isRefetching}
            onRefresh={() => {
              void serverNotifsQ.refetch();
              void ordersQ.refetch();
              void flashQ.refetch();
              void pointsQ.refetch();
            }}
            tintColor={STOREFRONT_COLORS.plum}
          />
        }
      >
        {/* Push Opt-In Banner (Fixed with Channel Setup + Real State + Test Alert) */}
        <View style={styles.pushBanner}>
          <View style={styles.bellWrap}>
            {alertsActive ? (
              <BellRing size={20} color={STOREFRONT_COLORS.success} />
            ) : (
              <Bell size={20} color={STOREFRONT_COLORS.plum} />
            )}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={styles.pushTitle}>
                {isBn ? 'লাইভ অর্ডার ও অফার নোটিফিকেশন' : 'Live Order & Offer Alerts'}
              </Text>
              {alertsActive ? (
                <BadgePill label={isBn ? 'চালু ✓' : 'Active ✓'} tone="success" />
              ) : null}
            </View>
            <Text style={styles.pushSub}>
              {isBn
                ? 'কুরিয়ার আপডেট, লাইভ চ্যাট, ফ্ল্যাশ সেল ও ব্লুম পয়েন্ট অ্যালার্ট সরাসরি ফোনে পান।'
                : 'Get instant courier tracking updates, live chat replies, flash sales, and Bloom Points alerts.'}
            </Text>
          </View>
          <LuxuryButton
            label={alertsActive ? (isBn ? 'টেস্ট করুন' : 'Test') : (isBn ? 'চালু করুন' : 'Enable')}
            variant={alertsActive ? 'outline' : 'primary'}
            loading={enablingPush}
            onPress={handleEnablePush}
            style={{ paddingHorizontal: 14, minHeight: 38 }}
          />
        </View>

        {/* Server Inbox Notifications (Order / Return / Refund / Admin Broadcasts) */}
        {serverNotifs.length > 0 ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.secHeading}>
                {isBn ? `অ্যাকাউন্ট নোটিফিকেশন (${serverNotifs.length})` : `Inbox Alerts (${serverNotifs.length})`}
              </Text>
              {unreadCount > 0 ? (
                <Pressable onPress={() => markAllMut.mutate()} style={styles.markAllBtn}>
                  <CheckCheck size={14} color={STOREFRONT_COLORS.cta} />
                  <Text style={styles.markAllText}>{isBn ? 'সব পড়া হয়েছে' : 'Mark all read'}</Text>
                </Pressable>
              ) : null}
            </View>
            {serverNotifs.map((n: any) => {
              const isRead = Boolean(n.read_status || n.read);
              return (
                <Pressable
                  key={n.id}
                  onPress={() => {
                    if (!isRead) markReadMut.mutate(String(n.id));
                    const k = String(n.kind || '').toLowerCase();
                    if (k.includes('return') || k.includes('refund')) router.push('/returns');
                    else if (k.includes('order') || k.includes('delivery')) {
                      router.push({ pathname: '/track', params: n.entity_id ? { orderNumber: String(n.entity_id) } : undefined });
                    }
                  }}
                  style={[styles.card, !isRead && styles.cardUnread]}
                >
                  <View style={styles.iconCircle}>
                    <Bell size={18} color={STOREFRONT_COLORS.plum} />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{n.title}</Text>
                      {!isRead ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.cardSub}>{n.message}</Text>
                    {n.created_at ? (
                      <Text style={styles.timeText}>
                        {new Date(n.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Order status notifications */}
        {orders.slice(0, 6).map((o) => (
          <Pressable
            key={`ord-${o.id}`}
            onPress={() => router.push({ pathname: '/track', params: { orderId: o.id, orderNumber: o.orderNumber || o.id } })}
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
                <BadgePill label={String(o.status || 'pending').replace(/_/g, ' ').toUpperCase()} tone="plum" />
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
              <Text style={styles.cardSub}>{entry.reason || entry.note || entry.description || 'Loyalty reward update'}</Text>
            </View>
          </Pressable>
        ))}

        {/* Welcome note */}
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
  secHeading: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase', letterSpacing: 0.4 },
  markAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  markAllText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.cta },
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
  cardUnread: {
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: '#FFFDF8',
  },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: STOREFRONT_COLORS.cta },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum, flex: 1 },
  cardSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 17 },
  timeText: { fontSize: 10.5, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
});
