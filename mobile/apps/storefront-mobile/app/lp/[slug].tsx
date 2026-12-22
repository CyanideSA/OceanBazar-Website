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
import { ArrowLeft, CheckCircle2, ShieldCheck, Truck } from 'lucide-react-native';
import { formatBdt, normalizeBdPhone } from '@bloomingbuy/shared-core';
import { LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storeHttpClient } from '../../src/lib/api';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function MobileLandingPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [qty, setQty] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [thana, setThana] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ orderNumber: string; total: number } | null>(null);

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

  const product = data?.product;
  const lp = data?.landingPage;
  const activeVar = product?.variants?.find((v: any) => v.id === selectedVariantId);
  const unitPrice = Number(activeVar?.priceOverride ?? product?.price ?? 0);
  const shippingFee = district.toLowerCase().includes('dhaka') ? 70 : 130;
  const subtotal = unitPrice * qty;
  const total = subtotal + shippingFee;

  useEffect(() => {
    const bd11 = normalizeBdPhone(phone).replace(/\D/g, '').slice(-11);
    if (!/^01\d{9}$/.test(bd11) || !product || done) return;
    const t = setTimeout(() => {
      storeHttpClient
        .post('/checkout/incomplete', {
          phone: bd11,
          customerName: name.trim(),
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
  }, [phone, name, address, district, thana, qty, subtotal, done, product, lp?.slug, selectedVariantId, unitPrice]);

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
        address: address.trim(),
        district,
        thana: thana.trim() || district,
        quantity: qty,
        variantId: selectedVariantId || undefined,
        shippingFee,
      });
      setDone({ orderNumber: res.data.order.orderNumber, total: res.data.order.total });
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

  const primaryImg = product.assets?.[0]?.url;
  const benefits: string[] = Array.isArray(lp.modulesConfig?.benefits) && lp.modulesConfig.benefits.length > 0
    ? lp.modulesConfig.benefits
    : ['100% Authentic & Verified', 'Cash on Delivery across Bangladesh'];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}><ArrowLeft size={22} color={STOREFRONT_COLORS.plum} /></Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{(isBn && lp.titleBn) || lp.titleEn}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {primaryImg ? <Image source={{ uri: primaryImg }} style={styles.heroImg} /> : null}
        <Text style={styles.title}>{(isBn && lp.titleBn) || lp.titleEn}</Text>
        <Text style={styles.price}>{formatBdt(unitPrice)}</Text>

        <View style={styles.card}>
          {benefits.map((b, i) => (
            <View key={i} style={styles.row}>
              <CheckCircle2 size={16} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.benefit}>{b}</Text>
            </View>
          ))}
        </View>

        {done ? (
          <View style={[styles.card, { borderColor: '#10B981', backgroundColor: '#ECFDF5' }]}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#065F46' }}>
              {isBn ? 'অর্ডার সফলভাবে গৃহীত হয়েছে!' : 'Order Received!'}
            </Text>
            <Text style={{ marginTop: 6, color: '#047857' }}>
              #{done.orderNumber} · {formatBdt(done.total)} (COD)
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.row}>
              <Truck size={18} color={STOREFRONT_COLORS.plum} />
              <Text style={styles.formHeading}>{isBn ? 'ক্যাশ অন ডেলিভারি অর্ডার ফর্ম' : '1-Tap Cash on Delivery Order'}</Text>
            </View>
            <TextInput style={styles.input} placeholder={isBn ? 'আপনার নাম *' : 'Full Name *'} value={name} onChangeText={setName} />
            <TextInput style={styles.input} placeholder="01XXXXXXXXX *" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
            <TextInput style={styles.input} placeholder={isBn ? 'জেলা (যেমন: Dhaka)' : 'District (e.g. Dhaka)'} value={district} onChangeText={setDistrict} />
            <TextInput style={styles.input} placeholder={isBn ? 'থানা / এলাকা' : 'Thana / Area'} value={thana} onChangeText={setThana} />
            <TextInput style={[styles.input, { minHeight: 64 }]} multiline placeholder={isBn ? 'সম্পূর্ণ ঠিকানা *' : 'Full Delivery Address *'} value={address} onChangeText={setAddress} />
            <View style={[styles.row, { justifyContent: 'space-between', marginTop: 4 }]}>
              <Text style={{ fontWeight: '700', color: STOREFRONT_COLORS.plum }}>Qty: {qty}</Text>
              <View style={styles.row}>
                <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}><Text style={styles.qtyTxt}>−</Text></Pressable>
                <Pressable onPress={() => setQty((q) => Math.min(20, q + 1))} style={styles.qtyBtn}><Text style={styles.qtyTxt}>+</Text></Pressable>
              </View>
            </View>
            <Text style={styles.totalTxt}>
              {isBn ? 'মোট (ডেলিভারিসহ): ' : 'Total Payable (COD): '} {formatBdt(total)}
            </Text>
            <LuxuryButton
              title={submitting ? (isBn ? 'অর্ডার হচ্ছে…' : 'Placing Order…') : (isBn ? `অর্ডার কনফার্ম করুন · ${formatBdt(total)}` : `Confirm COD Order · ${formatBdt(total)}`)}
              onPress={submitOrder}
              loading={submitting}
            />
            <View style={[styles.row, { justifyContent: 'center', marginTop: 6 }]}>
              <ShieldCheck size={14} color="#9A742A" />
              <Text style={{ fontSize: 11, color: '#6B5B77' }}>100% Authentic · Blooming Buy</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.ivory },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: STOREFRONT_COLORS.ivory },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: '#E9DEC7' },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  heroImg: { width: '100%', aspectRatio: 1, borderRadius: RADIUS.lg, backgroundColor: '#F5EEDF' },
  title: { fontSize: 22, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  price: { fontSize: 24, fontWeight: '900', color: '#830283' },
  card: { backgroundColor: '#FFF', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: '#E9DEC7', padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefit: { flex: 1, fontSize: 13, color: '#35263F' },
  formHeading: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  input: { backgroundColor: STOREFRONT_COLORS.ivory, borderWidth: 1, borderColor: '#DFD2B8', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  qtyBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#F5EEDF', alignItems: 'center', justifyContent: 'center' },
  qtyTxt: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  totalTxt: { fontSize: 16, fontWeight: '900', color: STOREFRONT_COLORS.plum, marginVertical: 4 },
});
