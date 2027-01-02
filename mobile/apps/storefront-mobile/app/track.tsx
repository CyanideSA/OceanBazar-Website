import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { io, type Socket } from 'socket.io-client';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Copy,
  FileText,
  RefreshCw,
  Truck,
} from 'lucide-react-native';
import { formatBdt } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { storeTokenStorage } from '../src/lib/storage';
import { printOrShareOrderInvoice } from '../src/lib/invoicePdf';
import { useStoreApp } from '../src/stores/useStoreApp';
import { OrderTrackingTimeline, type TrackingEventItem } from '../src/components/OrderTrackingTimeline';

function buildTrackingEvents(order: any): TrackingEventItem[] {
  const out: TrackingEventItem[] = [];
  if (Array.isArray(order?.timeline)) {
    for (const t of order.timeline) {
      out.push({
        at: t.at || t.timestamp || t.createdAt,
        message: t.message || t.note || t.label,
        status: t.status,
        location: t.location,
      });
    }
  }
  if (Array.isArray(order?.shipments)) {
    for (const s of order.shipments) {
      if (Array.isArray(s.events)) {
        for (const ev of s.events) {
          out.push({
            at: ev.at || ev.timestamp || ev.createdAt,
            message: ev.message || ev.description || ev.status,
            status: ev.status,
            location: ev.location,
          });
        }
      } else if (s.updatedAt || s.createdAt) {
        out.push({
          at: s.updatedAt || s.createdAt,
          message: `${String(s.carrier || 'Courier').toUpperCase()} — ${String(s.status || 'Assigned').replace(/_/g, ' ')}${s.trackingNumber ? ` (${s.trackingNumber})` : ''}`,
          status: s.status,
        });
      }
    }
  }
  if (out.length === 0 && order?.createdAt) {
    out.push({
      at: order.createdAt,
      message: 'Order placed and received by Blooming Buy',
      status: order.status || 'pending',
    });
  }
  return out;
}

export default function TrackOrderScreen() {
  const params = useLocalSearchParams<{ orderNumber?: string; phone?: string; orderId?: string }>();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [orderNumber, setOrderNumber] = useState(String(params.orderNumber || ''));
  const [contact, setContact] = useState(String(params.phone || user?.phone || user?.email || ''));
  const [loading, setLoading] = useState(false);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [liveNote, setLiveNote] = useState('');

  const recentOrdersQ = useQuery({
    queryKey: ['track-recent-orders'],
    queryFn: () => storefrontApi.orders(1),
    enabled: Boolean(user),
  });

  // Real-time Socket.IO delivery:update listener (exact Web OrderDetailClient parity!)
  useEffect(() => {
    if (!user?.id) return;
    let socket: Socket | null = null;
    let mounted = true;
    (async () => {
      const token = await storeTokenStorage.getAccessToken();
      if (!mounted || !token) return;
      const apiUrl = ((Constants.expoConfig?.extra?.apiUrl as string) || 'https://api.bloomingbuy.shop/api').replace(/\/api\/?$/, '');
      socket = io(apiUrl, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('connect', () => {
        socket?.emit('join:user', user.id);
      });
      socket.on('delivery:update', (payload: any) => {
        if (!mounted) return;
        setLiveNote(`Live courier update: ${String(payload?.status || '').replace(/_/g, ' ')}`);
        if (order?.id && (!payload?.orderId || String(payload.orderId) === String(order.id))) {
          void handleRefreshLive(String(order.id));
        }
      });
    })();
    return () => {
      mounted = false;
      socket?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, order?.id]);

  // Auto-load when navigated from My Orders or Order Confirmation
  useEffect(() => {
    if (params.orderId && user) {
      void loadAuthenticatedOrder(String(params.orderId));
    } else if (params.orderNumber && (params.phone || user?.phone || user?.email)) {
      void handleTrack(String(params.orderNumber), String(params.phone || user?.phone || user?.email || ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.orderId, params.orderNumber]);

  const loadAuthenticatedOrder = async (id: string) => {
    setLoading(true);
    try {
      const [detailRes, trackRes] = await Promise.all([
        storefrontApi.orderDetail(id),
        storefrontApi.orderTracking(id).catch(() => null),
      ]);
      const base = detailRes?.order || detailRes;
      setOrder({
        ...base,
        ...(trackRes?.timeline ? { timeline: trackRes.timeline } : {}),
        ...(trackRes?.shipments ? { shipments: trackRes.shipments } : {}),
      });
    } catch {
      /* fallback */
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshLive = async (id: string) => {
    setRefreshingLive(true);
    try {
      const trackRes = await storefrontApi.orderTracking(id);
      setOrder((prev: any) => ({
        ...(prev || {}),
        status: trackRes?.status || prev?.status,
        timeline: trackRes?.timeline || prev?.timeline,
        shipments: trackRes?.shipments || prev?.shipments,
      }));
    } catch {
      /* non-fatal */
    } finally {
      setRefreshingLive(false);
    }
  };

  const handleTrack = async (numOverride?: string, contactOverride?: string) => {
    const oNum = (numOverride ?? orderNumber).trim().toUpperCase();
    const c = (contactOverride ?? contact).trim();
    if (!oNum || !c) {
      Alert.alert(isBn ? 'তথ্য দিন' : 'Required', isBn ? 'অর্ডার নম্বর এবং ফোন বা ইমেইল দিন।' : 'Enter order number and phone or email.');
      return;
    }
    setLoading(true);
    try {
      const res = await storefrontApi.trackPublic(oNum, c, c.includes('@') ? c.toLowerCase() : undefined);
      setOrder(res?.order || res);
    } catch (err: any) {
      setOrder(null);
      Alert.alert('Order Not Found', err?.response?.data?.error || 'Could not find a matching order.');
    } finally {
      setLoading(false);
    }
  };

  const addr = order?.shippingAddress || order?.shipping_address || {};
  const trackingEvents = order ? buildTrackingEvents(order) : [];
  const recentOrders: any[] = Array.isArray(recentOrdersQ.data?.orders) ? recentOrdersQ.data.orders : [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Live Order Tracking'}</Text>
          <Text style={styles.sub}>
            {isBn
              ? 'গেস্ট বা মেম্বার — অর্ডার নম্বর ও ফোন/ইমেইল দিয়ে রিয়েল-টাইম কুরিয়ার ও শিপমেন্ট অ্যাক্টিভিটি দেখুন।'
              : 'Guest or member — enter your order number and phone/email for live wavy shipment tracking & courier activity.'}
          </Text>
          <TextInput
            value={orderNumber}
            onChangeText={setOrderNumber}
            autoCapitalize="characters"
            placeholder={isBn ? 'অর্ডার নম্বর (যেমন: OB-...)' : 'Order Number (e.g. OB-...)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={contact}
            onChangeText={setContact}
            autoCapitalize="none"
            placeholder={isBn ? 'ফোন নম্বর অথবা ইমেইল' : 'Phone number or Email'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <LuxuryButton
            label={isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}
            loading={loading}
            onPress={() => void handleTrack()}
            locale={locale}
          />
        </View>

        {/* Quick Tap Recent Orders for Logged-In Members */}
        {user && recentOrders.length > 0 && !order ? (
          <View style={styles.card}>
            <Text style={styles.secLabel}>{isBn ? 'আপনার সাম্প্রতিক অর্ডারসমূহ' : 'Your Recent Orders'}</Text>
            {recentOrders.slice(0, 5).map((ro) => (
              <Pressable
                key={ro.id}
                onPress={() => void loadAuthenticatedOrder(String(ro.id))}
                style={styles.recentRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderNoSm}>#{ro.orderNumber || ro.id}</Text>
                  <Text style={styles.sub}>
                    {ro.createdAt ? new Date(ro.createdAt).toLocaleDateString() : ''} · {formatBdt(Number(ro.total ?? ro.totalAmount ?? 0), locale)}
                  </Text>
                </View>
                <BadgePill label={String(ro.status || 'pending').replace(/_/g, ' ').toUpperCase()} tone="plum" />
              </Pressable>
            ))}
          </View>
        ) : null}

        {liveNote ? (
          <View style={styles.liveBanner}>
            <Text style={styles.liveBannerText}>{liveNote}</Text>
          </View>
        ) : null}

        {order ? (
          <View style={styles.card}>
            {/* Order Header */}
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderNo}>#{order.orderNumber || order.id}</Text>
                <Text style={styles.sub}>
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''} · Cash on Delivery (COD)
                </Text>
              </View>
              {order.id && user ? (
                <Pressable
                  onPress={() => void handleRefreshLive(String(order.id))}
                  style={styles.refreshBtn}
                >
                  <RefreshCw size={14} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.refreshText}>{refreshingLive ? '…' : isBn ? 'রিফ্রেশ' : 'Refresh'}</Text>
                </Pressable>
              ) : null}
            </View>

            {/* WAVY OCEAN & BOBBING BOAT TRACKING TIMELINE + SHIPMENT ACTIVITY */}
            <OrderTrackingTimeline
              status={order.status}
              events={trackingEvents}
              estimatedDate={order.estimatedDelivery || order.shipments?.[0]?.estimatedDelivery || null}
              locale={locale}
            />

            {/* Courier Shipment Info with Copy AWB */}
            {Array.isArray(order.shipments) && order.shipments.length > 0 ? (
              <View style={styles.shipBox}>
                <Truck size={18} color={STOREFRONT_COLORS.plum} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.shipTitle}>
                    {String(order.shipments[0].carrier || 'Courier').toUpperCase()} · {order.shipments[0].trackingNumber || 'Assigned'}
                  </Text>
                  <Text style={styles.sub}>
                    {isBn ? 'কুরিয়ার স্ট্যাটাস:' : 'Courier Status:'} {String(order.shipments[0].status || 'in_transit').replace(/_/g, ' ')}
                  </Text>
                </View>
                {order.shipments[0].trackingNumber ? (
                  <Pressable
                    onPress={() => {
                      void Clipboard.setStringAsync(String(order.shipments[0].trackingNumber));
                      Alert.alert(isBn ? 'কপি হয়েছে' : 'Copied', String(order.shipments[0].trackingNumber));
                    }}
                    style={styles.copyBtn}
                  >
                    <Copy size={14} color={STOREFRONT_COLORS.plum} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Shipping Destination */}
            {(addr.fullName || addr.line1 || addr.city) ? (
              <View style={styles.infoBox}>
                <Text style={styles.secLabel}>{isBn ? 'ডেলিভারি ঠিকানা' : 'Delivery Destination'}</Text>
                <Text style={styles.itemName}>{addr.fullName || addr.name}</Text>
                <Text style={styles.sub}>
                  {[addr.line1 || addr.street, addr.district || addr.pathaoZoneName, addr.city || addr.pathaoCityName]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
            ) : null}

            {/* Items & Totals */}
            {Array.isArray(order.items) && order.items.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.secLabel}>{isBn ? 'অর্ডারকৃত পণ্যসমূহ' : 'Order Items'}</Text>
                {order.items.map((it: any, idx: number) => (
                  <View key={idx} style={styles.rowBetween}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {it.productTitle || it.title} × {it.quantity}
                    </Text>
                    <Text style={styles.itemPrice}>
                      {formatBdt(Number(it.lineTotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 1)), locale)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.totalBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.sub}>{isBn ? 'কুরিয়ার ডেলিভারি চার্জ' : 'Courier Delivery Fee'}</Text>
                <Text style={styles.itemPrice}>{formatBdt(Number(order.shippingFee ?? order.deliveryFee ?? 0), locale)}</Text>
              </View>
              <View style={[styles.rowBetween, { marginTop: 4 }]}>
                <Text style={[styles.secLabel, { marginBottom: 0 }]}>{isBn ? 'মোট প্রদেয় (COD)' : 'Total Payable (COD)'}</Text>
                <Text style={styles.total}>{formatBdt(Number(order.total ?? order.totalAmount ?? 0), locale)}</Text>
              </View>
            </View>

            <LuxuryButton
              label={isBn ? '১-পৃষ্ঠার ইনভয়েস ডাউনলোড / প্রিন্ট করুন' : 'View / Print 1-Page Invoice (PDF)'}
              variant="outline"
              onPress={() => void printOrShareOrderInvoice(order)}
              icon={<FileText size={16} color={STOREFRONT_COLORS.plum} />}
              locale={locale}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 12,
  },
  heading: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.plum,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNo: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  orderNoSm: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  liveBanner: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.successBg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.success,
  },
  liveBannerText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.success },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
  },
  refreshText: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  shipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  shipTitle: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  copyBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    gap: 2,
  },
  secLabel: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.plum, textTransform: 'uppercase', letterSpacing: 0.5 },
  itemName: { fontSize: 13.5, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary, flex: 1 },
  itemPrice: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  totalBox: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  total: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
});
