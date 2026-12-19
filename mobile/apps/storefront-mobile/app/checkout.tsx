import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, CheckCircle2, ShieldCheck } from 'lucide-react-native';
import {
  calculateDynamicCheckoutTotals,
  formatBdt,
  isValidBdPhone,
  normalizeBdPhone,
} from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function CheckoutScreen() {
  const { locale, cart, user, isAuthenticated, bootstrap, clearCart } = useStoreApp();
  const isBn = locale === 'bn';

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponFreeShipping, setCouponFreeShipping] = useState(false);
  const [complianceAccepted, setComplianceAccepted] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null);

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const totals = calculateDynamicCheckoutTotals({
    merchandiseSubtotal: subtotal,
    couponDiscount,
    couponFreeShipping,
    freeShippingThreshold: bootstrap?.checkout?.freeShippingThreshold ?? 5000,
    taxPolicy: bootstrap?.checkout?.taxPolicy,
  });

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const res = await storefrontApi.applyCoupon(couponCode.trim().toUpperCase(), subtotal);
      setCouponDiscount(Number(res?.discountAmount || res?.discount || 0));
      setCouponFreeShipping(Boolean(res?.freeShipping));
      Alert.alert(isBn ? 'কুপন প্রয়োগ হয়েছে' : 'Coupon Applied', `${couponCode.toUpperCase()} applied.`);
    } catch (err: any) {
      Alert.alert(isBn ? 'কুপন বৈধ নয়' : 'Invalid Coupon', err?.response?.data?.error || 'Could not apply coupon');
    }
  };

  const handlePlaceOrder = async () => {
    if (!name.trim() || !address.trim()) {
      Alert.alert(isBn ? 'তথ্য অসম্পূর্ণ' : 'Missing Details', isBn ? 'নাম এবং সম্পূর্ণ ঠিকানা দিন।' : 'Please enter your name and delivery address.');
      return;
    }
    if (!isValidBdPhone(phone)) {
      Alert.alert(isBn ? 'সঠিক ফোন নম্বর দিন' : 'Valid BD Phone Required', 'Enter an 11-digit Bangladesh number (01XXXXXXXXX).');
      return;
    }
    if (!complianceAccepted) {
      Alert.alert(
        isBn ? 'শর্তাবলী সম্মতি প্রয়োজন' : 'Policy Acceptance Required',
        isBn
          ? 'অর্ডার করার আগে টার্মস, রিটার্ন, রিফান্ড ও শিপিং পলিসিতে সম্মতি দিন।'
          : 'Please accept Terms, Return, Refund & Shipping policies before placing your order.'
      );
      return;
    }

    setPlacing(true);
    try {
      const payload = {
        paymentMethod: 'cod',
        customerName: name.trim(),
        customerPhone: normalizeBdPhone(phone),
        customerEmail: email.trim() || undefined,
        shippingAddress: { line1: address.trim(), city: city.trim() || 'Dhaka', district: city.trim() || 'Dhaka' },
        couponCode: couponCode.trim() ? couponCode.trim().toUpperCase() : undefined,
        acceptedPolicies: true,
        items: cart.map((c) => ({ productId: c.productId, variantId: c.variantId || undefined, quantity: c.qty })),
      };
      const res = isAuthenticated
        ? await storefrontApi.placeOrder(payload)
        : await storefrontApi.placeGuestOrder(payload);

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      clearCart();
      setPlacedOrderNumber(res?.order?.orderNumber || res?.orderNumber || res?.order?.id || 'CONFIRMED');
    } catch (err: any) {
      Alert.alert('Checkout Error', err?.response?.data?.error || 'Could not place order. Please retry.');
    } finally {
      setPlacing(false);
    }
  };

  if (placedOrderNumber) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.confirmBox}>
          <CheckCircle2 size={56} color={STOREFRONT_COLORS.success} />
          <BadgePill label={isBn ? 'অর্ডার গৃহীত হয়েছে' : 'Order Received'} tone="success" />
          <Text style={styles.confirmTitle}>
            {isBn ? 'ধন্যবাদ! আপনার অর্ডার কনফার্ম হয়েছে।' : 'Thank You! Your Order Is Received.'}
          </Text>
          <Text style={styles.confirmSub}>
            {isBn ? 'অর্ডার নম্বর:' : 'Order Reference:'} {placedOrderNumber}
          </Text>
          <Text style={styles.confirmNote}>
            {isBn
              ? 'ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে পেমেন্ট করুন। আপনার ইমেইলে অর্ডার সামারি পাঠানো হয়েছে।'
              : 'Cash on Delivery — Pay when your parcel arrives. An order summary has been emailed to you.'}
          </Text>
          <LuxuryButton
            label={isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track My Order'}
            onPress={() => router.replace('/orders')}
            locale={locale}
            style={{ width: '100%', marginTop: 12 }}
          />
          <LuxuryButton
            label={isBn ? 'হোমে ফিরুন' : 'Continue Shopping'}
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
            locale={locale}
            style={{ width: '100%' }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Guest vs Member Conversion Card */}
        {!isAuthenticated ? (
          <View style={styles.memberCard}>
            <Text style={styles.memberTitle}>
              {isBn ? 'মেম্বার হিসেবে সাইন ইন করলে ব্লুম পয়েন্ট পাবেন!' : 'Sign in to earn Bloom Points on this order'}
            </Text>
            <Text style={styles.memberSub}>
              {isBn
                ? 'অথবা নিচে সরাসরি গেস্ট চেকআউট করুন — পরে সাইন আপ করলে ইমেইল দিয়ে অর্ডার যুক্ত হবে।'
                : 'Or continue below as a Guest — if you register later with the same email, your orders link automatically.'}
            </Text>
            <LuxuryButton
              label={isBn ? 'সাইন ইন করুন' : 'Sign In First'}
              variant="gold"
              onPress={() => router.push('/auth')}
              locale={locale}
              style={{ marginTop: 6 }}
            />
          </View>
        ) : null}

        {/* Delivery Form */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isBn ? 'ডেলিভারি তথ্য' : 'Delivery Information'}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder={isBn ? 'মোবাইল নম্বর (01XXXXXXXXX) *' : 'Mobile Number (01XXXXXXXXX) *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder={isBn ? 'ইমেইল (অর্ডার সামারির জন্য)' : 'Email (for order summary & auto-linking)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder={isBn ? 'জেলা / শহর (যেমন: Dhaka)' : 'City / District (e.g. Dhaka)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={address}
            onChangeText={setAddress}
            multiline
            placeholder={isBn ? 'বাসা, রোড, এলাকা *' : 'House, Road, Area *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
          />
        </View>

        {/* Coupon Box */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isBn ? 'কুপন কোড' : 'Promo Coupon'}</Text>
          <View style={styles.couponRow}>
            <TextInput
              value={couponCode}
              onChangeText={setCouponCode}
              autoCapitalize="characters"
              placeholder="BLOOM10"
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={[styles.input, { flex: 1 }]}
            />
            <LuxuryButton label={isBn ? 'প্রয়োগ' : 'Apply'} variant="plum" onPress={handleApplyCoupon} locale={locale} />
          </View>
        </View>

        {/* Payment Method (COD Only — Zero SSLCommerz Banners) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</Text>
          <View style={styles.codBox}>
            <ShieldCheck size={20} color={STOREFRONT_COLORS.success} />
            <View style={{ flex: 1 }}>
              <Text style={styles.codTitle}>{isBn ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'}</Text>
              <Text style={styles.codSub}>
                {isBn
                  ? 'পণ্য হাতে পেয়ে যাচাই করে পেমেন্ট করুন। অনলাইন পেমেন্ট শীঘ্রই আসছে।'
                  : 'Pay in cash when your order arrives. Online payment gateways coming soon.'}
              </Text>
            </View>
          </View>
        </View>

        {/* Dynamic VAT & Order Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isBn ? 'অর্ডার সামারি' : 'Order Summary'}</Text>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{isBn ? 'পণ্যের মূল্য' : 'Subtotal'}</Text>
            <Text style={styles.sumVal}>{formatBdt(totals.merchandiseSubtotal, locale)}</Text>
          </View>
          {totals.couponDiscount > 0 ? (
            <View style={styles.sumRow}>
              <Text style={styles.sumLabel}>{isBn ? 'কুপন ছাড়' : 'Coupon Discount'}</Text>
              <Text style={[styles.sumVal, { color: STOREFRONT_COLORS.success }]}>
                -{formatBdt(totals.couponDiscount, locale)}
              </Text>
            </View>
          ) : null}
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>
              {totals.priceInclusive
                ? isBn
                  ? `ভ্যাট (${totals.vatRatePercent}% মূল্যে অন্তর্ভুক্ত)`
                  : `VAT (${totals.vatRatePercent}% included)`
                : isBn
                ? `ভ্যাট (${totals.vatRatePercent}%)`
                : `VAT (${totals.vatRatePercent}%)`}
            </Text>
            <Text style={styles.sumVal}>{formatBdt(totals.vatAmount, locale)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{isBn ? 'ডেলিভারি চার্জ' : 'Delivery Fee'}</Text>
            <Text style={styles.sumVal}>
              {totals.shippingFee === 0 ? (isBn ? 'ফ্রি' : 'FREE') : formatBdt(totals.shippingFee, locale)}
            </Text>
          </View>
          <View style={[styles.sumRow, styles.grandRow]}>
            <Text style={styles.grandLabel}>{isBn ? 'সর্বমোট প্রদেয়' : 'Total Payable'}</Text>
            <Text style={styles.grandVal}>{formatBdt(totals.grandTotal, locale)}</Text>
          </View>
        </View>

        {/* Mandatory Website Compliance Checkbox */}
        <Pressable onPress={() => setComplianceAccepted((v) => !v)} style={styles.checkRow}>
          <View style={[styles.checkbox, complianceAccepted && styles.checkboxChecked]}>
            {complianceAccepted ? <Check size={14} color="#FFFFFF" /> : null}
          </View>
          <Text style={styles.checkLabel}>
            {isBn
              ? 'আমি ব্লুমিং বাই-এর শর্তাবলী, রিটার্ন, রিফান্ড এবং শিপিং পলিসি পড়েছি এবং সম্মত।'
              : 'I agree to Blooming Buy’s Terms & Conditions, Return, Refund, and Shipping Policies.'}
          </Text>
        </Pressable>

        <LuxuryButton
          label={isBn ? `অর্ডার কনফার্ম করুন · ${formatBdt(totals.grandTotal, locale)}` : `Confirm COD Order · ${formatBdt(totals.grandTotal, locale)}`}
          loading={placing}
          disabled={cart.length === 0}
          onPress={handlePlaceOrder}
          locale={locale}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  memberCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 6,
  },
  memberTitle: { fontSize: 15, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  memberSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  input: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
  couponRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  codBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: STOREFRONT_COLORS.successBg,
    padding: 12,
  },
  codTitle: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  codSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sumLabel: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary },
  sumVal: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  grandRow: { borderTopWidth: 1, borderTopColor: STOREFRONT_COLORS.border, marginTop: 6, paddingTop: 10 },
  grandLabel: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  grandVal: { fontSize: 20, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  checkbox: {
    height: 24,
    width: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  checkboxChecked: { backgroundColor: STOREFRONT_COLORS.cta, borderColor: STOREFRONT_COLORS.cta },
  checkLabel: { flex: 1, fontSize: 12, color: STOREFRONT_COLORS.textSecondary, lineHeight: 18 },
  confirmBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  confirmTitle: { fontSize: 22, fontWeight: '800', color: STOREFRONT_COLORS.plum, textAlign: 'center' },
  confirmSub: { fontSize: 15, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  confirmNote: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
});
