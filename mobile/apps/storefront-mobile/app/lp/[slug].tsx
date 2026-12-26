import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Gift,
  Globe,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  UserCheck,
  Zap,
} from 'lucide-react-native';
import { formatBdt, normalizeBdPhone } from '@bloomingbuy/shared-core';
import { LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi, storeHttpClient } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';
import ButterflyBackdrop from '../../src/components/ButterflyBackdrop';

function useCountdownText(endsAt?: string | null) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return '';
  const diff = Math.max(0, new Date(endsAt).getTime() - tick);
  if (diff <= 0) return '';
  const sec = Math.floor(diff / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d > 0 ? `${d}d ` : ''}${pad(h)}h : ${pad(m)}m : ${pad(s)}s`;
}

export default function MobileLandingPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { locale, setLocale, user, addToCart } = useStoreApp();
  const isBn = locale === 'bn';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [qty, setQty] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [district, setDistrict] = useState('Dhaka');
  const [thana, setThana] = useState('');
  const [address, setAddress] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; freeShipping: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ orderId: string; orderNumber: string; total: number; isMember?: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    storeHttpClient
      .get(`/landing-pages/${encodeURIComponent(String(slug || ''))}`)
      .then((res) => {
        if (!active) return;
        setData(res.data);
        const firstVar = res.data?.product?.variants?.[0]?.id;
        if (firstVar) setSelectedVariantId(firstVar);
      })
      .catch(() => setData(null))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (!user) return;
    if (!name && user.name) setName(user.name);
    if (!email && user.email) setEmail(user.email);
    if (!phone && user.phone) setPhone(user.phone);
    storefrontApi
      .addresses()
      .then((r: any) => {
        const list = Array.isArray(r) ? r : r?.addresses || [];
        setSavedAddresses(list);
        if (list.length > 0 && !selectedAddressId) {
          const def = list.find((a: any) => a.isDefault) || list[0];
          setSelectedAddressId(Number(def.id));
          setAddress([def.line1, def.line2].filter(Boolean).join(', '));
          if (def.district) setDistrict(def.district);
          if (def.city) setThana(def.city);
        }
      })
      .catch(() => {});
  }, [user]);

  const product = data?.product;
  const lp = data?.landingPage;
  const flashSale = data?.flashSale;
  const countdownText = useCountdownText(flashSale?.isLive ? flashSale.endsAt : null);

  const activeVar = product?.variants?.find((v: any) => v.id === selectedVariantId);
  const unitPrice = Number(activeVar?.priceOverride ?? product?.price ?? 0);
  const rawShippingFee = district.toLowerCase().includes('dhaka') ? 70 : 130;
  const shippingFee = appliedCoupon?.freeShipping ? 0 : rawShippingFee;
  const subtotal = unitPrice * qty;
  const couponDisc = appliedCoupon ? Math.min(subtotal, appliedCoupon.discount) : 0;
  const total = Math.max(0, subtotal - couponDisc + shippingFee);

  useEffect(() => {
    const bd11 = normalizeBdPhone(phone).replace(/\D/g, '').slice(-11);
    if (!/^01\d{9}$/.test(bd11) || !product || done) return;
    const t = setTimeout(() => {
      storeHttpClient
        .post('/checkout/incomplete', {
          phone: bd11,
          customerName: name.trim(),
          email: email.trim(),
          address: address.trim(),
          district,
          thana,
          source: 'mobile_landing_page',
          landingPageSlug: lp?.slug,
          subtotal,
          items: [{ productId: product.id, variantId: selectedVariantId || undefined, title: product.titleEn, quantity: qty, unitPrice }],
        })
        .catch(() => {});
    }, 700);
    return () => clearTimeout(t);
  }, [phone, name, email, address, district, thana, qty, subtotal, done, product, lp?.slug, selectedVariantId, unitPrice]);

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await storefrontApi.validateCoupon(code, subtotal, {
        email: email.trim() || user?.email || undefined,
        phone: phone.trim() || user?.phone || undefined,
      });
      setAppliedCoupon({
        code: res?.coupon?.code || code,
        discount: Number(res?.discountAmount || 0),
        freeShipping: Boolean(res?.freeShipping),
      });
      setCouponInput('');
    } catch (e: any) {
      Alert.alert(isBn ? 'কুপন প্রযোজ্য নয়' : 'Invalid Coupon', e?.response?.data?.error || 'Could not apply coupon.');
    }
  };

  const submitOrder = async () => {
    if (!name.trim() || !phone.trim() || !address.trim()) {
      Alert.alert(isBn ? 'তথ্য দিন' : 'Required Fields', isBn ? 'নাম, মোবাইল নম্বর ও ঠিকানা দিন।' : 'Enter name, phone, and full address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await storeHttpClient.post(`/landing-pages/${encodeURIComponent(lp.slug)}/order`, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address: address.trim(),
        district,
        thana: thana.trim() || district,
        quantity: qty,
        variantId: selectedVariantId || undefined,
        shippingFee: rawShippingFee,
        couponCode: appliedCoupon?.code || undefined,
        shippingAddressId: user && selectedAddressId ? selectedAddressId : undefined,
      });
      setDone({
        orderId: res.data.order.id,
        orderNumber: res.data.order.orderNumber,
        total: res.data.order.total,
        isMember: Boolean(res.data.isAuthenticatedOrder),
      });
    } catch (e: any) {
      Alert.alert('Order Failed', e?.response?.data?.error || 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={STOREFRONT_COLORS.plum} />
      </SafeAreaView>
    );
  }
  if (!lp || !product) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={{ color: STOREFRONT_COLORS.plum, fontWeight: '700' }}>Offer page not found</Text>
      </SafeAreaView>
    );
  }

  const primaryImg = (product.assets || []).find((a: any) => a.assetType !== 'video' && a.assetType !== 'banner')?.url || product.assets?.[0]?.url;
  const productBanners: Array<{ id: string; imageUrl: string; title?: string | null }> = Array.isArray(product.banners)
    ? product.banners
    : (product.assets || [])
        .filter((a: any) => a.assetType === 'banner' && a.url)
        .map((a: any) => ({ id: String(a.id), imageUrl: a.url }));
  const rawDescHtml = String((isBn && product.descriptionBn) || product.descriptionEn || '');
  const descMediaUrls: string[] = Array.from(
    rawDescHtml.matchAll(/<img[^>]+src=["']([^"']+)["']/gi),
  )
    .map((m) => m[1])
    .filter(Boolean);
  const cleanDescText = rawDescHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const heroProductTitle = product.titleEn || lp.titleEn;
  const bnProductSub =
    isBn && product.titleBn && product.titleBn.trim().toLowerCase() !== String(heroProductTitle).trim().toLowerCase()
      ? product.titleBn.trim()
      : '';
  const discPct = product.compareAt && product.compareAt > unitPrice
    ? Math.round(((product.compareAt - unitPrice) / product.compareAt) * 100)
    : flashSale?.discountPct || 0;
  const benefits: string[] = Array.isArray(lp.modulesConfig?.benefits) && lp.modulesConfig.benefits.length > 0
    ? lp.modulesConfig.benefits
    : isBn
      ? ['১০০% অরিজিনাল ও যাচাইকৃত পণ্য', 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি']
      : ['100% Authentic & Verified Quality', 'Fast Cash on Delivery across Bangladesh'];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ButterflyBackdrop />
      {/* Flash Sale Banner */}
      {flashSale?.isLive && countdownText ? (
        <View style={styles.flashRibbon}>
          <Zap size={14} color="#FDE047" />
          <Text style={styles.flashRibbonTxt} numberOfLines={1}>
            {flashSale.name} · {countdownText}
          </Text>
        </View>
      ) : null}

      {/* Header with Language Switcher */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}><ArrowLeft size={22} color="#FFFFFF" /></Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{heroProductTitle}</Text>
        <Pressable
          onPress={() => setLocale(isBn ? 'en' : 'bn')}
          style={styles.langPill}
        >
          <Globe size={13} color="#4B004B" />
          <Text style={styles.langPillTxt}>{isBn ? 'English' : 'বাংলা'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.badgeRow}>
            <View style={styles.sparkleBadge}>
              <Image
                source={{ uri: 'https://bloomingbuy.shop/brand/blooming-butterfly.png' }}
                style={{ width: 14, height: 14 }}
                resizeMode="contain"
              />
              <Text style={styles.sparkleTxt}>
                {product.brand ? `${product.brand} · Blooming Buy` : 'Blooming Buy Exclusive'}
              </Text>
            </View>
            {discPct > 0 ? (
              <View style={styles.discountBadge}>
                <Flame size={12} color="#FFFFFF" />
                <Text style={styles.discountTxt}>SAVE {discPct}%</Text>
              </View>
            ) : null}
          </View>
          {primaryImg ? <Image source={{ uri: primaryImg }} style={styles.heroImg} resizeMode="contain" /> : null}
          <Text style={styles.title}>{heroProductTitle}</Text>
          {bnProductSub ? (
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#830283', marginTop: 2 }}>{bnProductSub}</Text>
          ) : null}
          {(isBn ? lp.subtitleBn || lp.subtitleEn : lp.subtitleEn) ? (
            <Text style={styles.subtitle}>{isBn ? lp.subtitleBn || lp.subtitleEn : lp.subtitleEn}</Text>
          ) : null}
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatBdt(unitPrice, locale)}</Text>
            {product.compareAt && product.compareAt > unitPrice ? (
              <Text style={styles.compareAt}>{formatBdt(product.compareAt, locale)}</Text>
            ) : null}
          </View>
          {Number(product.orderCount ?? lp.ordersCount ?? 0) > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <CheckCircle2 size={13} color="#B45309" />
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#7C4A03' }}>
                  {Number(product.orderCount ?? lp.ordersCount ?? 0).toLocaleString()}+ {isBn ? 'অর্ডার সম্পন্ন' : 'Orders'}
                </Text>
              </View>
            </View>
          ) : null}

          {product.variants?.length > 0 ? (
            <View style={styles.variantRow}>
              {product.variants.map((v: any) => {
                const active = selectedVariantId === v.id;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setSelectedVariantId(v.id)}
                    style={[styles.varChip, active && styles.varChipActive]}
                  >
                    <Text style={[styles.varChipTxt, active && styles.varChipTxtActive]}>
                      {(isBn && v.nameBn) || v.nameEn}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Benefits Card */}
        <View style={styles.card}>
          {benefits.map((b, i) => (
            <View key={i} style={styles.row}>
              <CheckCircle2 size={16} color="#D9266E" />
              <Text style={styles.benefit}>{b}</Text>
            </View>
          ))}
        </View>

        {/* Product Banners */}
        {productBanners.length > 0 ? (
          <View style={{ gap: 10 }}>
            {productBanners.map((b, idx) => (
              <Image
                key={b.id || idx}
                source={{ uri: b.imageUrl }}
                style={{ width: '100%', aspectRatio: 3, borderRadius: 16, backgroundColor: '#FAF8F4' }}
                resizeMode="cover"
              />
            ))}
          </View>
        ) : null}

        {/* Product Description & Attached Description Media (Images / GIFs) */}
        {(cleanDescText || descMediaUrls.length > 0) ? (
          <View style={styles.card}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: '#4B004B' }}>
              {isBn ? 'পণ্যের বিবরণ' : `About ${heroProductTitle}`}
            </Text>
            {cleanDescText ? (
              <Text style={{ fontSize: 13.5, lineHeight: 22, color: '#3A2945' }}>{cleanDescText}</Text>
            ) : null}
            {descMediaUrls.map((u, idx) => (
              <Image
                key={`${u}-${idx}`}
                source={{ uri: u }}
                style={{ width: '100%', height: 240, borderRadius: 14, backgroundColor: '#FAF8F4' }}
                resizeMode="contain"
              />
            ))}
          </View>
        ) : null}

        {/* Member vs Guest Banner */}
        <View style={styles.memberBar}>
          {user ? (
            <>
              <UserCheck size={18} color="#047857" />
              <Text style={styles.memberTxt}>
                {isBn
                  ? `মেম্বার: ${user.name} · ডেলিভারিতে +${Math.floor(total)} ব্লুম পয়েন্ট!`
                  : `Member: ${user.name} · Earn +${Math.floor(total)} Bloom Points on delivery!`}
              </Text>
            </>
          ) : (
            <>
              <Gift size={18} color="#D9266E" />
              <Text style={styles.memberTxt}>
                {isBn ? 'গেস্ট অর্ডার করুন অথবা সাইন ইন করে ব্লুম পয়েন্ট নিন' : 'Order as Guest or Sign In for Bloom Points'}
              </Text>
              <Pressable onPress={() => router.push('/auth')} style={styles.signInChip}>
                <Text style={styles.signInChipTxt}>{isBn ? 'সাইন ইন' : 'Sign In'}</Text>
              </Pressable>
            </>
          )}
        </View>

        {done ? (
          <View style={[styles.card, { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}>
            <Text style={{ fontSize: 19, fontWeight: '900', color: '#065F46' }}>
              ✓ {isBn ? 'অর্ডার সফলভাবে গৃহীত হয়েছে!' : 'Order Received!'}
            </Text>
            <Text style={{ marginTop: 4, color: '#047857', fontWeight: '700' }}>
              #{done.orderNumber} · {formatBdt(done.total, locale)} (COD)
            </Text>
            <LuxuryButton
              label={isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}
              onPress={() =>
                done.isMember
                  ? router.replace('/orders')
                  : router.replace({ pathname: '/track', params: { orderNumber: done.orderNumber, phone } })
              }
              locale={locale}
            />
          </View>
        ) : (
          <View style={styles.formCard}>
            <View style={styles.row}>
              <Truck size={18} color="#4B004B" />
              <Text style={styles.formHeading}>{isBn ? '১-ট্যাপ ক্যাশ অন ডেলিভারি অর্ডার' : '1-Tap Cash on Delivery Order'}</Text>
            </View>

            {user && savedAddresses.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {savedAddresses.map((sa) => {
                  const active = selectedAddressId === Number(sa.id);
                  return (
                    <Pressable
                      key={sa.id}
                      onPress={() => {
                        setSelectedAddressId(Number(sa.id));
                        setAddress([sa.line1, sa.line2].filter(Boolean).join(', '));
                        if (sa.district) setDistrict(sa.district);
                        if (sa.city) setThana(sa.city);
                      }}
                      style={[styles.addrChip, active && styles.addrChipActive]}
                    >
                      <Text style={styles.addrChipTxt}>{sa.label || 'Saved'} · {sa.district}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <TextInput style={styles.input} placeholder={isBn ? 'আপনার নাম *' : 'Full Name *'} value={name} onChangeText={setName} />
            <TextInput style={styles.input} placeholder="01XXXXXXXXX *" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
            <TextInput style={styles.input} placeholder={isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)'} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
            <TextInput style={styles.input} placeholder={isBn ? 'জেলা (যেমন: Dhaka)' : 'District (e.g. Dhaka)'} value={district} onChangeText={setDistrict} />
            <TextInput style={styles.input} placeholder={isBn ? 'থানা / এলাকা' : 'Thana / Area'} value={thana} onChangeText={setThana} />
            <TextInput style={[styles.input, { minHeight: 64 }]} multiline placeholder={isBn ? 'সম্পূর্ণ ঠিকানা *' : 'Full Delivery Address *'} value={address} onChangeText={setAddress} />

            {/* Coupon */}
            <View style={styles.row}>
              <Tag size={15} color="#9A742A" />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder={isBn ? 'কুপন কোড' : 'Promo code'}
                autoCapitalize="characters"
                value={couponInput}
                onChangeText={setCouponInput}
              />
              <Pressable onPress={applyCoupon} style={styles.couponBtn}>
                <Text style={styles.couponBtnTxt}>{isBn ? 'প্রয়োগ' : 'Apply'}</Text>
              </Pressable>
            </View>
            {appliedCoupon ? (
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#047857' }}>
                ✓ {appliedCoupon.code} {appliedCoupon.freeShipping ? '(Free Delivery)' : `(-${formatBdt(couponDisc, locale)})`}
              </Text>
            ) : null}

            <View style={[styles.row, { justifyContent: 'space-between', marginTop: 4 }]}>
              <Text style={{ fontWeight: '800', color: '#4B004B' }}>{isBn ? `পরিমাণ: ${qty}` : `Qty: ${qty}`}</Text>
              <View style={styles.row}>
                <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}><Text style={styles.qtyTxt}>−</Text></Pressable>
                <Pressable onPress={() => setQty((q) => Math.min(20, q + 1))} style={styles.qtyBtn}><Text style={styles.qtyTxt}>+</Text></Pressable>
              </View>
            </View>

            <Text style={styles.totalTxt}>
              {isBn ? 'মোট (ডেলিভারিসহ): ' : 'Total Payable (COD): '} {formatBdt(total, locale)}
            </Text>

            <LuxuryButton
              label={submitting ? (isBn ? 'অর্ডার হচ্ছে…' : 'Placing Order…') : (isBn ? `অর্ডার কনফার্ম করুন · ${formatBdt(total, locale)}` : `Confirm COD Order · ${formatBdt(total, locale)}`)}
              onPress={submitOrder}
              loading={submitting}
              locale={locale}
            />
            <LuxuryButton
              label={isBn ? 'ব্যাগে যোগ করে চেকআউটে যান' : 'Add to Bag & Go to Checkout'}
              variant="outline"
              onPress={() => {
                addToCart(
                  {
                    id: product.id,
                    title: (isBn && product.titleBn) || product.titleEn,
                    titleEn: product.titleEn,
                    titleBn: product.titleBn || product.titleEn,
                    primaryImage: primaryImg || null,
                    retailPrice: unitPrice,
                    stock: product.stock || 50,
                    moq: 1,
                    pricing: { retail: { price: unitPrice }, wholesale: null },
                  } as any,
                  qty,
                  selectedVariantId || null,
                );
                router.push('/checkout');
              }}
              locale={locale}
            />

            <View style={[styles.row, { justifyContent: 'center', marginTop: 4 }]}>
              <ShieldCheck size={14} color="#9A742A" />
              <Text style={{ fontSize: 11, color: '#6B5B77', fontWeight: '600' }}>100% Authentic · Blooming Buy</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF6FA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF6FA' },
  flashRibbon: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#E11D48', paddingVertical: 7, paddingHorizontal: 12 },
  flashRibbonTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#4B004B' },
  headerTitle: { flex: 1, fontSize: 15.5, fontWeight: '800', color: '#FFFFFF' },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  langPillTxt: { fontSize: 11.5, fontWeight: '800', color: '#4B004B' },
  scroll: { padding: 14, gap: 14, paddingBottom: 42 },
  heroCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.xl, borderWidth: 1.5, borderColor: '#F3D4E4', padding: 14, gap: 10, elevation: 3 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sparkleBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  sparkleTxt: { fontSize: 11, fontWeight: '800', color: '#4B004B' },
  discountBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E11D48', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  discountTxt: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  heroImg: { width: '100%', aspectRatio: 1, borderRadius: RADIUS.lg, backgroundColor: '#FAF8F4' },
  title: { fontSize: 21, fontWeight: '900', color: '#4B004B', lineHeight: 28 },
  subtitle: { fontSize: 13.5, color: '#5A4766', lineHeight: 20 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  price: { fontSize: 26, fontWeight: '900', color: '#C8237D' },
  compareAt: { fontSize: 15, color: '#9A8CA6', textDecorationLine: 'line-through' },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  varChip: { borderWidth: 1.5, borderColor: '#E6D6C0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#FAF8F4' },
  varChipActive: { borderColor: '#830283', backgroundColor: '#FAF0FF' },
  varChipTxt: { fontSize: 12, fontWeight: '700', color: '#4A3B54' },
  varChipTxtActive: { color: '#4B004B' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#F0DFC8', padding: 14, gap: 10 },
  formCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.xl, borderWidth: 2, borderColor: '#D9B982', padding: 16, gap: 10, elevation: 3 },
  memberBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#FDE68A', padding: 12 },
  memberTxt: { flex: 1, fontSize: 12, fontWeight: '700', color: '#4B004B' },
  signInChip: { backgroundColor: '#4B004B', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  signInChipTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  addrChip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#FAF8F4' },
  addrChipActive: { borderColor: '#4B004B', backgroundColor: '#FAF0FF' },
  addrChipTxt: { fontSize: 12, fontWeight: '700', color: '#4B004B' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefit: { flex: 1, fontSize: 13, color: '#35263F', fontWeight: '600' },
  formHeading: { fontSize: 16, fontWeight: '900', color: '#4B004B' },
  input: { backgroundColor: '#FAF8F4', borderWidth: 1, borderColor: '#DFD2B8', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#1E1326' },
  couponBtn: { backgroundColor: '#4B004B', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11 },
  couponBtnTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  qtyBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F5EEDF', alignItems: 'center', justifyContent: 'center' },
  qtyTxt: { fontSize: 18, fontWeight: '800', color: '#4B004B' },
  totalTxt: { fontSize: 17, fontWeight: '900', color: '#4B004B', marginVertical: 4 },
});
