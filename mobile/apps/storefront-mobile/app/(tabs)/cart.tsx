import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react-native';
import {
  calculateDynamicCheckoutTotals,
  formatBdt,
  optimizeCloudinaryUrl,
} from '@bloomingbuy/shared-core';
import { LuxuryButton, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function CartScreen() {
  const { locale, cart, bootstrap, updateCartQty, removeFromCart } = useStoreApp();
  const isBn = locale === 'bn';

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const threshold = bootstrap?.checkout?.freeShippingThreshold ?? 5000;
  const totals = calculateDynamicCheckoutTotals({
    merchandiseSubtotal: subtotal,
    freeShippingThreshold: threshold,
    taxPolicy: bootstrap?.checkout?.taxPolicy,
  });

  const freeShipPct = Math.min(100, Math.round((subtotal / Math.max(1, threshold)) * 100));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.heading}>{isBn ? 'আপনার কার্ট' : 'Your Cart'}</Text>
        <Text style={styles.sub}>{cart.length} {isBn ? 'আইটেম' : 'items'}</Text>
      </View>

      {cart.length === 0 ? (
        <View style={styles.emptyBox}>
          <ShoppingBag size={44} color={STOREFRONT_COLORS.goldInk} />
          <Text style={styles.emptyTitle}>
            {isBn ? 'আপনার কার্ট এখন খালি' : 'Your cart is empty'}
          </Text>
          <Text style={styles.emptySub}>
            {isBn
              ? 'আসল স্কিনকেয়ার, বিউটি ও হোলসেল পণ্য ঘুরে দেখুন।'
              : 'Explore authentic beauty & lifestyle essentials across Bangladesh.'}
          </Text>
          <LuxuryButton
            label={isBn ? 'শপিং শুরু করুন' : 'Start Shopping'}
            onPress={() => router.push('/(tabs)/shop')}
            locale={locale}
            style={{ marginTop: 12, minWidth: 200 }}
          />
        </View>
      ) : (
        <>
          {/* Gamified Free Shipping Progress Bar */}
          <View style={styles.shipBanner}>
            <View style={styles.shipRow}>
              <Truck size={16} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.shipText}>
                {totals.freeShippingUnlocked
                  ? isBn
                    ? 'অভিনন্দন! আপনি ফ্রি ডেলিভারি আনলক করেছেন।'
                    : 'Unlocked FREE Delivery on this order!'
                  : isBn
                  ? `আরও ${formatBdt(totals.amountToFreeShipping, locale)} যোগ করলে ফ্রি ডেলিভারি!`
                  : `Add ${formatBdt(totals.amountToFreeShipping, locale)} more for FREE delivery!`}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${freeShipPct}%` }]} />
            </View>
          </View>

          <FlatList
            data={cart}
            keyExtractor={(item) => `${item.productId}-${item.variantId || 'base'}`}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <View style={styles.itemCard}>
                <Image
                  source={{ uri: optimizeCloudinaryUrl(item.imageUrl, 240) }}
                  style={styles.thumb}
                  contentFit="cover"
                />
                <View style={styles.itemInfo}>
                  <Text numberOfLines={2} style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemPrice}>
                    {formatBdt(item.unitPrice, locale)} × {item.qty} = {formatBdt(item.unitPrice * item.qty, locale)}
                  </Text>
                  <View style={styles.qtyRow}>
                    <Pressable
                      onPress={() => updateCartQty(item.productId, item.qty - 1, item.variantId)}
                      style={styles.qtyBtn}
                    >
                      <Minus size={14} color={STOREFRONT_COLORS.plum} />
                    </Pressable>
                    <Text style={styles.qtyVal}>{item.qty}</Text>
                    <Pressable
                      onPress={() => updateCartQty(item.productId, item.qty + 1, item.variantId)}
                      style={styles.qtyBtn}
                    >
                      <Plus size={14} color={STOREFRONT_COLORS.plum} />
                    </Pressable>
                    <Pressable
                      onPress={() => removeFromCart(item.productId, item.variantId)}
                      style={styles.delBtn}
                    >
                      <Trash2 size={16} color={STOREFRONT_COLORS.danger} />
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
          />

          {/* Sticky Bottom Checkout Summary */}
          <View style={styles.footer}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>
                {isBn ? 'সর্বমোট (ডেলিভারি সহ)' : 'Estimated Total'}
              </Text>
              <Text style={styles.totalVal}>{formatBdt(totals.grandTotal, locale)}</Text>
            </View>
            <Text style={styles.vatNote}>
              {totals.priceInclusive
                ? isBn
                  ? `মূল্যের মধ্যে ${totals.vatRatePercent}% ভ্যাট (${formatBdt(totals.vatAmount, locale)}) অন্তর্ভুক্ত`
                  : `Includes ${totals.vatRatePercent}% VAT (${formatBdt(totals.vatAmount, locale)})`
                : isBn
                ? `${totals.vatRatePercent}% ভ্যাট (${formatBdt(totals.vatAmount, locale)}) যোগ করা হয়েছে`
                : `+ ${totals.vatRatePercent}% VAT (${formatBdt(totals.vatAmount, locale)})`}
            </Text>
            <LuxuryButton
              label={isBn ? 'চেকআউটে যান (ক্যাশ অন ডেলিভারি)' : 'Proceed to Checkout (COD)'}
              onPress={() => router.push('/checkout')}
              locale={locale}
              style={{ marginTop: 10 }}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', padding: 16 },
  heading: { fontSize: 24, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 13, fontWeight: '600', color: STOREFRONT_COLORS.textMuted },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  emptyTitle: { fontSize: 19, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  emptySub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center' },
  shipBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    padding: 12,
    gap: 8,
  },
  shipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shipText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum, flex: 1 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: STOREFRONT_COLORS.cta },
  list: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  itemCard: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 12,
  },
  thumb: { height: 76, width: 76, borderRadius: RADIUS.md, backgroundColor: STOREFRONT_COLORS.canvas },
  itemInfo: { flex: 1, gap: 4 },
  itemTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  itemPrice: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  qtyBtn: {
    height: 34,
    width: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum, minWidth: 22, textAlign: 'center' },
  delBtn: { marginLeft: 'auto', minHeight: TOUCH_MIN - 12, paddingHorizontal: 8, justifyContent: 'center' },
  footer: {
    borderTopWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 14, fontWeight: '600', color: STOREFRONT_COLORS.textSecondary },
  totalVal: { fontSize: 20, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  vatNote: { fontSize: 11, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
});
