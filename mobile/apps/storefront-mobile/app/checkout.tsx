import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  CheckSquare,
  Gift,
  MapPin,
  ShieldCheck,
  Sparkles,
  Square,
  Truck,
  UserCheck,
} from 'lucide-react-native';
import {
  calculateDynamicCheckoutTotals,
  COD_LIMIT_DEFAULT,
  formatBdt,
  normalizeBdPhone,
} from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi, storeHttpClient } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';
import {
  PathaoAddressPicker,
  type VerifiedAddressSelection,
} from '../src/components/PathaoAddressPicker';

export default function CheckoutScreen() {
  const { locale, user, cart, bootstrap, clearCart } = useStoreApp();
  const isBn = locale === 'bn';

  // Go straight into Checkout (no blocking Login vs Guest wall!)
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [notes, setNotes] = useState('');

  // Logged-in saved addresses
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [useNewAddress, setUseNewAddress] = useState(!user);

  // Pathao-verified address state (for guest or adding new saved address)
  const [addr, setAddr] = useState<VerifiedAddressSelection>({
    line1: '',
    city: '',
    district: '',
    area: '',
    pathaoCityId: null,
    pathaoZoneId: null,
    pathaoAreaId: null,
  });

  // Live Courier Quote state
  const [courierFee, setCourierFee] = useState<number | null>(null);
  const [courierLabel, setCourierLabel] = useState('Steadfast Courier');
  const [courierEta, setCourierEta] = useState('1–3 days');
  const [courierVerified, setCourierVerified] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  // Coupon & Bloom Points
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    id: number;
    code: string;
    type: string;
    value: number;
    minOrder: number;
    freeShipping: boolean;
    freeService: boolean;
    freeVat: boolean;
  } | null>(null);
  const [redeemPoints, setRedeemPoints] = useState('0');
  const [placing, setPlacing] = useState(false);

  const couponsQ = useQuery({
    queryKey: ['storefront-coupons'],
    queryFn: () => storefrontApi.coupons(),
    staleTime: 60_000,
  });
  const availableCoupons = couponsQ.data?.coupons || [];

  const addressesQ = useQuery({
    queryKey: ['my-addresses'],
    queryFn: () => storefrontApi.addresses(),
    enabled: Boolean(user),
  });

  const pointsQ = useQuery({
    queryKey: ['my-ob-points'],
    queryFn: () => storefrontApi.obPointsBalance(),
    enabled: Boolean(user),
  });

  const savedAddresses: any[] = useMemo(() => {
    const raw = addressesQ.data;
    return Array.isArray(raw) ? raw : raw?.addresses || [];
  }, [addressesQ.data]);

  useEffect(() => {
    if (user) {
      if (!name) setName(user.name || '');
      if (!email) setEmail(user.email || '');
      if (!phone) setPhone(user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    if (user && savedAddresses.length > 0 && selectedAddressId == null && !useNewAddress) {
      const def = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
      setSelectedAddressId(Number(def.id));
    }
  }, [savedAddresses, selectedAddressId, useNewAddress, user]);

  const itemCount = cart.reduce((s, l) => s + l.qty, 0);

  // Automatic Incomplete Order Capture as soon as customer types a valid 11-digit BD phone
  useEffect(() => {
    const norm = normalizeBdPhone(phone).replace(/\D/g, '');
    const bd11 = norm.startsWith('8801') ? norm.slice(2) : norm;
    if (!/^01\d{9}$/.test(bd11) || cart.length === 0) return;
    const t = setTimeout(() => {
      const subtotal = cart.reduce((sum, l) => sum + Number(l.unitPrice || 0) * l.qty, 0);
      storeHttpClient
        .post('/checkout/incomplete', {
          phone: bd11,
          customerName: name.trim(),
          email: email.trim(),
          address: addr.line1.trim(),
          district: addr.district,
          thana: addr.city,
          source: 'mobile_app',
          subtotal,
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId || undefined,
            title: c.titleEn || c.titleBn,
            quantity: c.qty,
            unitPrice: c.unitPrice,
          })),
        })
        .catch(() => {});
    }, 700);
    return () => clearTimeout(t);
  }, [phone, name, email, addr.line1, addr.district, addr.city, cart]);

  // Live Courier API Delivery Fee Quote (works for BOTH Logged-In and Guest Checkout!)
  useEffect(() => {
    const usingSaved = Boolean(user && selectedAddressId && !useNewAddress);
    const hasGeoIds = Boolean(addr.pathaoCityId && addr.pathaoZoneId);
    const hasTextGeo = Boolean(addr.city.trim().length >= 3 && addr.district.trim().length >= 3);

    if (!usingSaved && !hasGeoIds && !hasTextGeo) {
      setCourierFee(null);
      setCourierVerified(false);
      setQuoteError('');
      return;
    }

    let cancelled = false;
    const delay = usingSaved || hasGeoIds ? 0 : 450;
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      setQuoteError('');
      storefrontApi
        .quoteDelivery(
          usingSaved
            ? { shippingAddressId: selectedAddressId!, itemCount }
            : {
                pathaoCityId: addr.pathaoCityId,
                pathaoZoneId: addr.pathaoZoneId,
                city: addr.city,
                district: addr.district,
                area: addr.area,
                itemCount,
              },
        )
        .then((res) => {
          if (cancelled) return;
          const q = res?.quote;
          if (q && Number.isFinite(q.price) && q.price > 0) {
            setCourierFee(Math.round(q.price));
            setCourierLabel(q.providerLabel || 'Steadfast Courier');
            if (q.estimatedDays) setCourierEta(String(q.estimatedDays));
            setCourierVerified(true);
          } else {
            setCourierFee(null);
            setCourierVerified(false);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setCourierFee(null);
          setCourierVerified(false);
          setQuoteError(
            err?.response?.data?.error ||
              (isBn ? 'লাইভ কুরিয়ার চার্জ যাচাই হয়নি, স্ট্যান্ডার্ড চার্জ প্রযোজ্য।' : 'Live courier quote unavailable; standard delivery applies.'),
          );
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    addr.area,
    addr.city,
    addr.district,
    addr.pathaoCityId,
    addr.pathaoZoneId,
    isBn,
    itemCount,
    selectedAddressId,
    useNewAddress,
    user,
  ]);

  const subtotal = cart.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const couponEligible = Boolean(
    appliedCoupon && (!appliedCoupon.minOrder || subtotal >= appliedCoupon.minOrder),
  );
  const activeCouponDiscount = useMemo(() => {
    if (!appliedCoupon || !couponEligible) return 0;
    if (appliedCoupon.type === 'percent') {
      const pct = Math.min(100, Math.max(0, Number(appliedCoupon.value) || 0));
      return Math.min(subtotal, Math.round(((subtotal * pct) / 100) * 100) / 100);
    }
    if (appliedCoupon.type === 'fixed') {
      return Math.min(subtotal, Math.max(0, Number(appliedCoupon.value) || 0));
    }
    return 0;
  }, [appliedCoupon, couponEligible, subtotal]);

  const taxPolicy = bootstrap?.checkout?.taxPolicy || {
    vatRate: 0.075,
    vatRatePercent: 7.5,
    priceInclusive: true,
    showVatOnCheckout: false,
    taxType: 'vat',
  };
  const showVatOnCheckout = Boolean(taxPolicy.showVatOnCheckout);
  const totals = calculateDynamicCheckoutTotals({
    merchandiseSubtotal: subtotal,
    couponDiscount: activeCouponDiscount,
    pointsDiscount: user ? Math.min(Number(redeemPoints) || 0, Number(pointsQ.data?.balance || 0)) : 0,
    couponFreeShipping: Boolean(couponEligible && appliedCoupon?.freeShipping),
    couponFreeVat: Boolean(couponEligible && appliedCoupon?.freeVat),
    shippingFeeOverride: courierFee,
    taxPolicy,
  });

  const effectiveShipping = totals.shippingFee;
  const finalTotal = totals.grandTotal;

  const handleApplyCoupon = async (overrideCode?: string) => {
    const codeToUse = (overrideCode ?? couponCode).trim().toUpperCase();
    if (!codeToUse || applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError('');
    try {
      const res = await storefrontApi.validateCoupon(codeToUse, subtotal, {
        email: email.trim() || user?.email || undefined,
        phone: phone.trim() || user?.phone || undefined,
      });
      const c = res?.coupon;
      if (c) {
        const freeShip = Boolean(res?.freeShipping || c.type === 'free_shipping' || c.type === 'free_fees');
        const freeSvc = Boolean(res?.freeService || c.type === 'free_service' || c.type === 'free_fees');
        const freeVat = Boolean(res?.freeVat || c.type === 'free_vat' || c.type === 'free_fees');
        const disc = Number(res?.discountAmount ?? 0);
        setAppliedCoupon({
          id: Number(c.id),
          code: String(c.code),
          type: String(c.type),
          value: Number(c.value || 0),
          minOrder: Number(c.minOrder || 0),
          freeShipping: freeShip,
          freeService: freeSvc,
          freeVat,
        });
        setCouponCode('');
        Alert.alert(
          isBn ? 'কুপন প্রয়োগ হয়েছে' : 'Coupon Applied',
          freeShip && disc <= 0
            ? `${c.code} (${isBn ? 'ফ্রি ডেলিভারি' : 'Free Delivery'})`
            : `${c.code} (-${formatBdt(disc, locale)})`,
        );
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || (isBn ? 'কুপন কোডটি সঠিক নয়।' : 'Could not apply coupon.');
      setCouponError(msg);
      Alert.alert(isBn ? 'কুপন প্রযোজ্য নয়' : 'Coupon Not Applicable', msg);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0) {
      Alert.alert('Empty Cart', 'Add items to your cart first.');
      return;
    }
    if (finalTotal > COD_LIMIT_DEFAULT) {
      Alert.alert('COD Limit', `Cash on Delivery is available up to ${formatBdt(COD_LIMIT_DEFAULT, locale)}.`);
      return;
    }

    setPlacing(true);
    try {
      if (user) {
        const trimmedEmail = email.trim();
        if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
          Alert.alert(
            isBn ? 'ইমেইল প্রয়োজন' : 'Email Required',
            isBn ? 'অর্ডার কনফার্মেশনের জন্য সঠিক ইমেইল লিখুন।' : 'Please enter a valid email address for your order confirmation.',
          );
          setPlacing(false);
          return;
        }
        // Logged-in checkout: ensure saved address exists & sync cart to server
        let addressIdToUse = !useNewAddress ? selectedAddressId : null;
        if (!addressIdToUse) {
          if (!addr.line1.trim() || !addr.city.trim() || !addr.district.trim()) {
            Alert.alert('Address Required', 'Please fill your Full Address, District, and City / Thana.');
            setPlacing(false);
            return;
          }
          const createdAddr = await storefrontApi.addAddress({
            label: 'Home',
            line1: addr.line1.trim(),
            city: addr.city.trim(),
            district: addr.district.trim(),
            postalCode: addr.postalCode?.trim() || undefined,
            pathaoCityId: addr.pathaoCityId,
            pathaoZoneId: addr.pathaoZoneId,
            pathaoCityName: addr.city.trim(),
            pathaoZoneName: addr.district.trim(),
            isDefault: savedAddresses.length === 0,
          });
          addressIdToUse = Number(createdAddr?.address?.id || createdAddr?.id);
        }

        // Sync mobile local cart lines to server cart before placing order
        for (const line of cart) {
          await storefrontApi.cartAdd(line.productId, line.qty, line.variantId);
        }

        const res = await storefrontApi.placeOrder({
          shippingAddressId: addressIdToUse,
          paymentMethod: 'cod',
          email: trimmedEmail,
          notes: notes.trim() || undefined,
          policiesAgreed: true,
          couponId: couponEligible ? appliedCoupon?.id : undefined,
          couponCode: couponEligible ? appliedCoupon?.code : undefined,
          obPointsToRedeem: Number(redeemPoints) || 0,
        });

        const orderNum = res?.order?.orderNumber || res?.orderNumber || res?.orderId || '';
        clearCart();
        Alert.alert(
          isBn ? 'অর্ডার গ্রহণ করা হয়েছে!' : 'Order Received!',
          isBn
            ? `আপনার অর্ডার #${orderNum} সফলভাবে গ্রহণ করা হয়েছে। ডেলিভারির সময় ক্যাশ পেমেন্ট করুন।`
            : `Your Cash on Delivery order #${orderNum} has been received. Full invoice & tracking are now in My Orders.`,
          [{ text: isBn ? 'অর্ডার দেখুন' : 'View My Orders', onPress: () => router.replace('/orders') }],
        );
      } else {
        // Guest Checkout (Email is OPTIONAL)
        if (!name.trim() || !phone.trim() || !addr.line1.trim() || !addr.city.trim() || !addr.district.trim()) {
          Alert.alert(
            isBn ? 'তথ্য অসম্পূর্ণ' : 'Missing Details',
            isBn ? 'নাম, মোবাইল নম্বর ও সম্পূর্ণ ঠিকানা দিন।' : 'Enter your name, mobile number, Full Address, District, and City.',
          );
          setPlacing(false);
          return;
        }
        const trimmedEmail = email.trim().toLowerCase();
        if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
          Alert.alert(
            isBn ? 'ভুল ইমেইল' : 'Invalid Email',
            isBn ? 'সঠিক ইমেইল লিখুন অথবা খালি রাখুন।' : 'Enter a valid email address or leave it blank.',
          );
          setPlacing(false);
          return;
        }
        const res = await storefrontApi.placeGuestOrder({
          name: name.trim(),
          email: trimmedEmail || undefined,
          phone: normalizeBdPhone(phone),
          paymentMethod: 'cod',
          notes: notes.trim() || undefined,
          policiesAgreed: true,
          couponId: couponEligible ? appliedCoupon?.id : undefined,
          couponCode: couponEligible ? appliedCoupon?.code : undefined,
          shippingAddress: {
            line1: addr.line1.trim(),
            city: addr.city.trim(),
            district: addr.district.trim(),
            postalCode: addr.postalCode?.trim() || undefined,
            pathaoCityId: addr.pathaoCityId || undefined,
            pathaoZoneId: addr.pathaoZoneId || undefined,
            pathaoCityName: addr.city.trim(),
            pathaoZoneName: addr.district.trim(),
          },
          items: cart.map((l) => ({
            productId: l.productId,
            quantity: l.qty,
            variantId: l.variantId || undefined,
          })),
        });

        const orderNum = res?.order?.orderNumber || res?.orderNumber || '';
        clearCart();
        Alert.alert(
          isBn ? 'অর্ডার গ্রহণ করা হয়েছে!' : 'Order Received!',
          trimmedEmail
            ? isBn
              ? `গেস্ট অর্ডার #${orderNum} সফলভাবে গ্রহণ করা হয়েছে! ইমেইলে অর্ডার সামারি পাঠানো হয়েছে।`
              : `Order #${orderNum} received! An order summary has been emailed to ${trimmedEmail}.`
            : isBn
              ? `গেস্ট অর্ডার #${orderNum} সফলভাবে গ্রহণ করা হয়েছে! অর্ডার নম্বর দিয়ে যেকোনো সময় ট্র্যাক করুন।`
              : `Order #${orderNum} received! Track anytime using your order number.`,
          [
            {
              text: isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order',
              onPress: () => router.replace({ pathname: '/track', params: { orderNumber: orderNum, phone } }),
            },
          ],
        );
      }
    } catch (err: any) {
      Alert.alert('Checkout Failed', err?.response?.data?.error || err?.message || 'Could not place order.');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Cheerful Member Benefits Banner + Big "Or," Divider (for Guests) */}
        {!user ? (
          <>
            <View style={styles.cheerfulBanner}>
              <BadgePill label={isBn ? 'মেম্বার সুবিধা · ফ্রি!' : 'MEMBER PERKS · FREE!'} tone="gold" />
              <Text style={styles.cheerfulTitle}>
                {isBn ? 'সাইন ইন করলেই ব্লুম পয়েন্ট ও ১-ক্লিক চেকআউট!' : 'Sign In & Unlock Bloom Points + 1-Tap Checkout!'}
              </Text>
              <Text style={styles.cheerfulSub}>
                {isBn
                  ? '🎁 ব্লুম পয়েন্ট ক্যাশব্যাক · 📍 সেভড ঠিকানা · 📦 সব অর্ডার ট্র্যাকিং'
                  : '🎁 Earn Bloom Points · 📍 Saved Addresses · 📦 All Orders in 1 Place'}
              </Text>
              <Pressable onPress={() => router.push('/auth')} style={styles.shortSignInBtn}>
                <UserCheck size={16} color="#4B004B" />
                <Text style={styles.shortSignInText}>{isBn ? 'সাইন ইন' : 'Sign In'}</Text>
              </Pressable>
            </View>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <View style={styles.orPill}>
                <Text style={styles.orText}>{isBn ? 'অথবা,' : 'Or,'}</Text>
              </View>
              <View style={styles.orLine} />
            </View>
          </>
        ) : null}

        {/* Step 1: Delivery Contact & Verified Steadfast Address */}
        <View style={styles.card}>
          <Text style={styles.heading}>
            {isBn ? '১. যোগাযোগ ও ডেলিভারি ঠিকানা' : '1. Contact & Delivery Address'}
          </Text>

          {!user ? (
            <>
              <Text style={styles.fieldLabel}>{isBn ? 'পূর্ণ নাম *' : 'Full Name *'}</Text>
              <Text style={styles.fieldHelper}>
                {isBn ? 'ডেলিভারি ম্যানের জন্য আপনার নাম (যেমন: নুসরাত জাহান)' : 'Recipient name for the delivery rider (e.g. Nusrat Jahan)'}
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={isBn ? 'যেমন: নুসরাত জাহান' : 'e.g. Nusrat Jahan'}
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{isBn ? 'মোবাইল নম্বর *' : 'Mobile Number *'}</Text>
              <Text style={styles.fieldHelper}>
                {isBn ? '১১ সংখ্যার সচল BD নম্বর (যেমন: 01712345678)' : '11-digit active BD mobile number (e.g. 01712345678)'}
              </Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="01712345678"
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)'}</Text>
              <Text style={styles.fieldHelper}>
                {isBn ? 'ইমেইলে ইনভয়েস চাইলে দিন — না দিলেও চলবে (যেমন: nusrat@gmail.com)' : 'Optional — only if you want email invoice (e.g. nusrat@gmail.com)'}
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder={isBn ? 'nusrat@gmail.com (ঐচ্ছিক)' : 'nusrat@gmail.com (Optional)'}
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={styles.input}
              />
              <PathaoAddressPicker value={addr} onChange={setAddr} locale={locale} />
            </>
          ) : (
            <>
              <Text style={styles.fieldLabel}>{isBn ? 'অর্ডার ইমেইল *' : 'Order Confirmation Email *'}</Text>
              <Text style={styles.fieldHelper}>
                {isBn ? 'ইনভয়েস ও ট্র্যাকিং আপডেটের জন্য সচল ইমেইল (যেমন: nusrat@gmail.com)' : 'Required for member invoice & tracking (e.g. nusrat@gmail.com)'}
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="nusrat@gmail.com"
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={styles.input}
              />
              {savedAddresses.length > 0 && !useNewAddress ? (
                <View style={{ gap: 8 }}>
                  {savedAddresses.map((sa: any) => {
                    const active = selectedAddressId === Number(sa.id);
                    return (
                      <Pressable
                        key={sa.id}
                        onPress={() => setSelectedAddressId(Number(sa.id))}
                        style={[styles.savedAddrCard, active && styles.savedAddrActive]}
                      >
                        <MapPin size={16} color={active ? STOREFRONT_COLORS.cta : STOREFRONT_COLORS.textMuted} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.savedAddrTitle}>
                            {sa.label || 'Address'} {sa.isDefault ? '· Default' : ''}
                          </Text>
                          <Text style={styles.savedAddrLine}>
                            {sa.line1}, {sa.district}, {sa.city}
                          </Text>
                        </View>
                        {active && <CheckCircle2 size={18} color={STOREFRONT_COLORS.cta} />}
                      </Pressable>
                    );
                  })}
                  <Pressable onPress={() => setUseNewAddress(true)} style={styles.addAddrToggle}>
                    <Text style={styles.addAddrToggleText}>
                      + {isBn ? 'নতুন কুরিয়ার-ভেরিফায়েড ঠিকানা যোগ করুন' : 'Use a new courier-verified address'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <PathaoAddressPicker value={addr} onChange={setAddr} locale={locale} />
                  {savedAddresses.length > 0 && (
                    <Pressable onPress={() => setUseNewAddress(false)} style={styles.addAddrToggle}>
                      <Text style={styles.addAddrToggleText}>
                        ← {isBn ? 'সেভড ঠিকানা থেকে বাছুন' : 'Choose from saved addresses'}
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
            </>
          )}

          {/* Live Courier Quote Status Pill */}
          <View style={styles.courierBox}>
            <Truck size={18} color={STOREFRONT_COLORS.plum} />
            <View style={{ flex: 1 }}>
              <Text style={styles.courierTitle}>
                {quoteLoading
                  ? isBn ? 'লাইভ কুরিয়ার চার্জ যাচাই হচ্ছে…' : 'Calculating live courier fee…'
                  : courierVerified && courierFee != null
                  ? isBn
                    ? `${courierLabel}: ${formatBdt(effectiveShipping, locale)} (${courierEta})`
                    : `${courierLabel}: ${formatBdt(effectiveShipping, locale)} · Est. ${courierEta}`
                  : isBn
                  ? 'জেলা ও থানা নির্বাচন করলে Steadfast ডেলিভারি চার্জ অটো দেখাবে'
                  : 'Select District & Police Station to auto-calculate Steadfast delivery fee'}
              </Text>
              {quoteError ? <Text style={styles.quoteErr}>{quoteError}</Text> : null}
            </View>
            {quoteLoading && <ActivityIndicator size="small" color={STOREFRONT_COLORS.plum} />}
          </View>
        </View>

        {/* Step 2: Order Notes & Promo Code (Optional) */}
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? '২. অর্ডার নোট ও প্রোমো কোড' : '2. Order Notes & Promo Code'}</Text>
          <Text style={styles.fieldLabel}>{isBn ? 'অর্ডার নোট (ঐচ্ছিক)' : 'Order Notes (Optional)'}</Text>
          <Text style={styles.fieldHelper}>
            {isBn ? 'ডেলিভারির সময় বা বিশেষ নির্দেশনা (যেমন: বিকেল ৫টার পর কল করে দিন)' : 'Delivery time or gate note (e.g. Call before arriving, deliver after 5 PM)'}
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder={isBn ? 'যেমন: বিকেল ৫টার পর ডেলিভারি দিন (ঐচ্ছিক)' : 'e.g. Call before arriving (Optional)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={[styles.input, { minHeight: 68 }]}
            multiline
          />

          <Text style={[styles.fieldLabel, { marginTop: 6 }]}>{isBn ? 'প্রোমো কোড (ঐচ্ছিক)' : 'Promo Code (Optional)'}</Text>
          <Text style={styles.fieldHelper}>
            {isBn ? 'ডিসকাউন্ট কোড থাকলে লিখে প্রয়োগ করুন (যেমন: WELCOME10)' : 'Have a discount code? Type it and tap Apply (e.g. WELCOME10)'}
          </Text>
          {availableCoupons.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
              {availableCoupons.map((c) => {
                const isMemberOnly = Boolean(c.loggedInOnly);
                const isLockedForGuest = isMemberOnly && !user;
                const isSelected = !isLockedForGuest && appliedCoupon?.code === c.code;
                const offerLabel =
                  c.type === 'percent'
                    ? `${c.value}% OFF`
                    : c.type === 'fixed'
                      ? `${formatBdt(c.value, locale)} OFF`
                      : c.type === 'free_shipping'
                        ? (isBn ? 'ফ্রি ডেলিভারি' : 'Free Shipping')
                        : (isBn ? 'ফি মওকুফ' : 'Fees Waived');
                return (
                  <Pressable
                    key={c.id}
                    disabled={isLockedForGuest}
                    onPress={() => {
                      if (!isLockedForGuest) void handleApplyCoupon(c.code);
                    }}
                    style={[
                      styles.couponChip,
                      isSelected && styles.couponChipActive,
                      isLockedForGuest && {
                        borderColor: '#D97706',
                        borderWidth: 2,
                        borderStyle: 'solid',
                        backgroundColor: '#FFFBEB',
                        opacity: 0.92,
                      },
                    ]}
                  >
                    <Text style={styles.couponChipCode}>
                      {isLockedForGuest ? `🔒 ${c.code}` : c.code}
                    </Text>
                    <Text style={styles.couponChipOffer}>{offerLabel}</Text>
                    {isMemberOnly ? (
                      <Text style={{ fontSize: 10, fontWeight: '800', color: '#B45309', marginTop: 2 }}>
                        {isLockedForGuest
                          ? isBn ? '★ মেম্বার এক্সক্লুসিভ (সাইন ইন করুন)' : '★ Members Only (Sign in)'
                          : isBn ? '★ মেম্বার অফার' : '★ Member Perk'}
                      </Text>
                    ) : null}
                    {c.minOrder > 0 ? (
                      <Text style={styles.couponChipMin}>Min {formatBdt(c.minOrder, locale)}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          <View style={styles.couponRow}>
            <TextInput
              value={couponCode}
              onChangeText={(txt) => {
                setCouponCode(txt.toUpperCase());
                if (couponError) setCouponError('');
              }}
              autoCapitalize="characters"
              placeholder={isBn ? 'কুপন কোড লিখুন' : 'Enter coupon code'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={[styles.input, { flex: 1 }]}
            />
            <LuxuryButton
              label={isBn ? 'প্রয়োগ' : 'Apply'}
              variant="outline"
              loading={applyingCoupon}
              onPress={() => void handleApplyCoupon()}
              locale={locale}
              style={{ minWidth: 92 }}
            />
          </View>
          {couponError ? <Text style={styles.couponErr}>{couponError}</Text> : null}
          {appliedCoupon ? (
            <View style={styles.appliedCouponBar}>
              <BadgePill
                label={
                  !couponEligible
                    ? `${appliedCoupon.code} (Min ${formatBdt(appliedCoupon.minOrder, locale)})`
                    : appliedCoupon.freeShipping && activeCouponDiscount <= 0
                      ? `✓ ${appliedCoupon.code} (${isBn ? 'ফ্রি ডেলিভারি' : 'Free Delivery'})`
                      : `✓ ${appliedCoupon.code} (-${formatBdt(activeCouponDiscount, locale)})`
                }
                tone={couponEligible ? 'success' : 'gold'}
              />
              <Pressable onPress={() => { setAppliedCoupon(null); setCouponError(''); }} style={{ padding: 6 }}>
                <Text style={styles.removeCouponText}>{isBn ? 'সরান' : 'Remove'}</Text>
              </Pressable>
            </View>
          ) : null}

          {user && Number(pointsQ.data?.balance || 0) > 0 ? (
            <View style={styles.pointsRow}>
              <Gift size={16} color={STOREFRONT_COLORS.goldInk} />
              <Text style={styles.pointsText}>
                {isBn
                  ? `ব্লুম পয়েন্ট ব্যালেন্স: ${pointsQ.data.balance}`
                  : `Bloom Points available: ${pointsQ.data.balance}`}
              </Text>
              <TextInput
                value={redeemPoints}
                onChangeText={setRedeemPoints}
                keyboardType="number-pad"
                style={styles.pointsInput}
              />
            </View>
          ) : null}
        </View>

        {/* Step 3: Payment Method (COD Only — Zero SSLCommerz Banners) */}
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? '৩. পেমেন্ট পদ্ধতি' : '3. Payment Method'}</Text>
          <View style={styles.codBox}>
            <Truck size={20} color={STOREFRONT_COLORS.plum} />
            <View style={{ flex: 1 }}>
              <Text style={styles.codTitle}>{isBn ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'}</Text>
              <Text style={styles.codSub}>
                {isBn
                  ? 'পণ্য হাতে পেয়ে নিশ্চিন্তে পেমেন্ট করুন।'
                  : 'Pay conveniently in cash when your parcel arrives.'}
              </Text>
            </View>
            <BadgePill label={isBn ? 'সক্রিয়' : 'Active'} tone="success" />
          </View>
          <View style={styles.onlineDisabled}>
            <Text style={styles.onlineDisabledText}>
              {isBn ? 'অনলাইন পেমেন্ট (শীঘ্রই আসছে)' : 'Online Payment (Coming Soon)'}
            </Text>
          </View>
        </View>

        {/* Step 4: Live Order & Dynamic VAT Breakdown */}
        <View style={styles.card}>
          <Text style={styles.heading}>{isBn ? 'অর্ডার সামারি' : 'Order Summary'}</Text>
          <View style={styles.row}>
            <Text style={styles.muted}>{isBn ? `সাবটোটাল (${itemCount}টি)` : `Subtotal (${itemCount} items)`}</Text>
            <Text style={styles.val}>{formatBdt(totals.merchandiseSubtotal, locale)}</Text>
          </View>
          {totals.couponDiscount + totals.pointsDiscount > 0 ? (
            <View style={styles.row}>
              <Text style={styles.muted}>{isBn ? 'ডিসকাউন্ট' : 'Discount'}</Text>
              <Text style={[styles.val, { color: STOREFRONT_COLORS.success }]}>
                -{formatBdt(totals.couponDiscount + totals.pointsDiscount, locale)}
              </Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.muted}>
              {isBn ? `ডেলিভারি (${courierVerified ? courierLabel : 'স্ট্যান্ডার্ড'})` : `Delivery (${courierVerified ? courierLabel : 'Standard'})`}
            </Text>
            <Text style={styles.val}>
              {effectiveShipping === 0 ? (isBn ? 'ফ্রি' : 'FREE') : formatBdt(effectiveShipping, locale)}
            </Text>
          </View>
          {(showVatOnCheckout || !taxPolicy.priceInclusive) ? (
            <View style={styles.row}>
              <Text style={styles.muted}>
                {taxPolicy.priceInclusive
                  ? isBn
                    ? `ভ্যাট (${taxPolicy.vatRatePercent}% মূল্যের অন্তর্ভুক্ত)`
                    : `Includes VAT (${taxPolicy.vatRatePercent}%)`
                  : isBn
                  ? `ভ্যাট (${taxPolicy.vatRatePercent}%)`
                  : `VAT (${taxPolicy.vatRatePercent}%)`}
              </Text>
              <Text style={styles.val}>{formatBdt(totals.vatAmount, locale)}</Text>
            </View>
          ) : null}
          <View style={[styles.row, styles.totalRow]}>
            <Text style={styles.totalLabel}>{isBn ? 'সর্বমোট প্রদেয়' : 'Total Payable'}</Text>
            <Text style={styles.totalVal}>{formatBdt(finalTotal, locale)}</Text>
          </View>
        </View>

        <LuxuryButton
          label={isBn ? `অর্ডার কনফার্ম করুন · ${formatBdt(finalTotal, locale)}` : `Confirm Order · ${formatBdt(finalTotal, locale)}`}
          loading={placing}
          onPress={handlePlaceOrder}
          icon={<Sparkles size={16} color="#FFFFFF" />}
          locale={locale}
        />

        <View style={styles.trustFoot}>
          <ShieldCheck size={15} color={STOREFRONT_COLORS.success} />
          <Text style={styles.trustFootText}>
            {isBn ? 'নিরাপদ অর্ডার · ১০০% অরিজিনাল পণ্য গ্যারান্টি' : 'Protected Checkout · 100% Authentic Product Guarantee'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 42 },
  cheerfulBanner: {
    borderRadius: RADIUS.xl,
    backgroundColor: '#5B0A5B',
    borderWidth: 2,
    borderColor: '#E6B85C',
    padding: 18,
    gap: 8,
  },
  cheerfulTitle: { fontSize: 18, fontWeight: '900', color: '#FFFFFF', lineHeight: 24 },
  cheerfulSub: { fontSize: 12.5, fontWeight: '700', color: '#FCE7F3', lineHeight: 19 },
  shortSignInBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 14,
  },
  shortSignInText: { fontSize: 14.5, fontWeight: '900', color: '#4B004B' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  orLine: { flex: 1, height: 1.5, backgroundColor: '#DFC79E' },
  orPill: {
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#DFC79E',
    backgroundColor: '#FFFFFF',
  },
  orText: { fontSize: 20, fontWeight: '900', color: '#4B004B' },
  fieldLabel: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, marginTop: 2 },
  fieldHelper: { fontSize: 11.5, color: STOREFRONT_COLORS.textSecondary, lineHeight: 17 },
  memberCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 2,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 20,
    gap: 12,
  },
  guestCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    padding: 20,
    gap: 12,
  },
  gateTitle: { fontSize: 20, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  perkList: { gap: 6 },
  perkItem: { fontSize: 13.5, color: STOREFRONT_COLORS.textPrimary, lineHeight: 20 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  heading: { fontSize: 15.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
  savedAddrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  savedAddrActive: {
    borderColor: STOREFRONT_COLORS.cta,
    borderWidth: 1.5,
    backgroundColor: '#FFFDF8',
  },
  savedAddrTitle: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  savedAddrLine: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  addAddrToggle: { paddingVertical: 6 },
  addAddrToggleText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  courierBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 4,
  },
  courierTitle: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  quoteErr: { fontSize: 11, color: STOREFRONT_COLORS.warning, marginTop: 2 },
  couponRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  couponChip: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: STOREFRONT_COLORS.plum,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 132,
  },
  couponChipActive: {
    borderColor: STOREFRONT_COLORS.success,
    backgroundColor: '#ECFDF5',
  },
  couponChipCode: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  couponChipOffer: { fontSize: 11.5, fontWeight: '600', color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  couponChipMin: { fontSize: 10.5, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
  couponErr: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  appliedCouponBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  removeCouponText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  pointsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: STOREFRONT_COLORS.border,
  },
  pointsText: { flex: 1, fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  pointsInput: {
    width: 74,
    height: 40,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
  codBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  codTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  codSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, marginTop: 2 },
  onlineDisabled: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    opacity: 0.6,
  },
  onlineDisabledText: { fontSize: 13, fontWeight: '600', color: STOREFRONT_COLORS.textMuted },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary },
  val: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  totalRow: { borderTopWidth: 1, borderTopColor: STOREFRONT_COLORS.border, paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  totalVal: { fontSize: 20, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  consentText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: STOREFRONT_COLORS.textSecondary },
  trustFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  trustFootText: { fontSize: 12, fontWeight: '600', color: STOREFRONT_COLORS.success },
});
