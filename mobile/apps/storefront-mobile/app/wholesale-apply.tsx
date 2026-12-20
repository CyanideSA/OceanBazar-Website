import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { Building2, CheckCircle2 } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function WholesaleApplyScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [businessName, setBusinessName] = useState('');
  const [tradeLicense, setTradeLicense] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [businessType, setBusinessType] = useState('Retail Boutique / Salon');
  const [monthlyVolume, setMonthlyVolume] = useState('50,000+ BDT');
  const [notes, setNotes] = useState('');

  const applyMut = useMutation({
    mutationFn: () =>
      storefrontApi.applyWholesale({
        businessName: businessName.trim(),
        tradeLicense: tradeLicense.trim() || 'PENDING-VERIFICATION',
        address: address.trim() || notes.trim() || 'Bangladesh',
        phone: phone.trim(),
        businessType: businessType.trim(),
        monthlyVolume: monthlyVolume.trim(),
        notes: [businessType, monthlyVolume, phone, notes].filter(Boolean).join(' · '),
      }),
    onSuccess: () => {
      Alert.alert(
        isBn ? 'আবেদন জমা হয়েছে!' : 'Application Submitted!',
        isBn
          ? 'অ্যাডমিন অনুমোদন করলেই আপনার অ্যাপে Personal | Wholesale সুইচার চালু হবে।'
          : 'Once approved by Blooming Buy Admin, the Personal | Wholesale mode switcher unlocks automatically in your app.',
        [{ text: 'OK', onPress: () => router.back() }],
      );
    },
    onError: (err: any) => Alert.alert('Submission Failed', err?.response?.data?.error || 'Could not submit application.'),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Building2 size={42} color={STOREFRONT_COLORS.plum} />
        <Text style={styles.title}>{isBn ? 'হোলসেল আবেদনের জন্য সাইন ইন করুন' : 'Sign in to apply for Wholesale Partner status'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  if (user.userType === 'wholesale') {
    return (
      <SafeAreaView style={styles.center}>
        <CheckCircle2 size={48} color={STOREFRONT_COLORS.success} />
        <BadgePill label="VERIFIED WHOLESALE PARTNER" tone="success" />
        <Text style={styles.title}>{isBn ? 'আপনার হোলসেল মোড সক্রিয় আছে!' : 'Your Wholesale Mode Is Active!'}</Text>
        <Text style={styles.sub}>
          {isBn
            ? 'হোম ও শপ স্ক্রিনের উপরে থাকা Personal | Wholesale বাটনে ট্যাপ করে বাল্ক রেট দেখুন।'
            : 'Use the Personal | Wholesale switcher at the top of Home & Shop to view bulk tier pricing.'}
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <BadgePill label="B2B PARTNER PROGRAM" tone="gold" />
          <Text style={styles.title}>{isBn ? 'ভেরিফায়েড হোলসেল পার্টনার আবেদন' : 'Apply for Verified Wholesale Account'}</Text>
          <Text style={styles.sub}>
            {isBn
              ? 'অনুমোদনের পর আপনার অ্যাপে Personal | Wholesale সুইচার ও বাল্ক প্রাইস আনলক হবে।'
              : 'Once verified by our team, you unlock bulk tier pricing, MOQ discounts, and the Personal | Wholesale switcher.'}
          </Text>

          <TextInput
            value={businessName}
            onChangeText={setBusinessName}
            placeholder={isBn ? 'প্রতিষ্ঠানের নাম *' : 'Business / Shop Name *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={tradeLicense}
            onChangeText={setTradeLicense}
            placeholder={isBn ? 'ট্রেড লাইসেন্স / এনআইডি নম্বর *' : 'Trade License / Tax ID *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder={isBn ? 'দোকান বা অফিসের ঠিকানা *' : 'Business / Shop Address *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder={isBn ? 'যোগাযোগের নম্বর *' : 'Business Phone *'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={businessType}
            onChangeText={setBusinessType}
            placeholder={isBn ? 'ব্যবসার ধরন' : 'Business Type (Boutique, Salon, Online Shop)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={monthlyVolume}
            onChangeText={setMonthlyVolume}
            placeholder={isBn ? 'মাসিক অর্ডার বাজেট' : 'Estimated Monthly Volume'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder={isBn ? 'আপনার পেজ বা দোকানের ঠিকানা / নোট' : 'Shop address / Facebook page / notes'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]}
          />
          <LuxuryButton
            label={isBn ? 'আবেদন জমা দিন' : 'Submit Wholesale Application'}
            loading={applyMut.isPending}
            disabled={!businessName.trim() || !phone.trim()}
            onPress={() => applyMut.mutate()}
            locale={locale}
          />
          <Text style={[styles.sub, { textAlign: 'center', marginTop: 4 }]}>
            {isBn
              ? 'সরাসরি বিজনেস বা হোলসেল যোগাযোগ: admin@bloomingbuy.shop'
              : 'Direct executive & wholesale inquiries: admin@bloomingbuy.shop'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  scroll: { padding: 16, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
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
});
