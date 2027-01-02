import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Package, ShieldCheck, TrendingDown, Truck } from 'lucide-react-native';
import { BadgePill, getFontFamily, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function WholesaleHubScreen() {
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const statusQ = useQuery({
    queryKey: ['wholesale-status'],
    queryFn: () => storefrontApi.wholesaleStatus(),
    enabled: Boolean(user),
  });

  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [tradeLicense, setTradeLicense] = useState('');
  const [contactPerson, setContactPerson] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState('');
  const [expectedVolume, setExpectedVolume] = useState('');
  const [notes, setNotes] = useState('');

  const applyMut = useMutation({
    mutationFn: () =>
      storefrontApi.applyWholesale({
        businessName: businessName.trim(),
        businessType: businessType.trim() || undefined,
        tradeLicense: tradeLicense.trim(),
        contactPerson: contactPerson.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        address: address.trim(),
        expectedVolume: expectedVolume.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      Alert.alert(
        isBn ? 'আবেদন জমা হয়েছে!' : 'Application Submitted!',
        isBn
          ? 'আমাদের অ্যাডমিন টিম আপনার তথ্য যাচাই করে অনুমোদন দেবেন। অনুমোদিত হলে হোলসেল রেট আনলক হবে।'
          : 'Our admin team has been notified at admin@bloomingbuy.shop. Once approved, Wholesale pricing unlocks automatically.',
      );
      void qc.invalidateQueries({ queryKey: ['wholesale-status'] });
    },
    onError: (err: any) => Alert.alert('Wholesale Application', err?.response?.data?.error || 'Could not submit application.'),
  });

  const application = statusQ.data?.application;
  const isApproved = user?.userType === 'wholesale' || application?.status === 'approved';
  const isPending = application?.status === 'pending';

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Hero Banner */}
        <View style={styles.hero}>
          <Building2 size={28} color="#FFFFFF" />
          <Text style={styles.heroEyebrow}>BLOOMING BUY B2B</Text>
          <Text style={[styles.heroTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? 'হোলসেল হাব' : 'Wholesale Hub'}
          </Text>
          <Text style={styles.heroSub}>
            {isBn
              ? 'দোকান, বুটিক, পার্লার ও কর্পোরেট ক্রেতাদের জন্য সরাসরি ভলিউম ডিসকাউন্ট ও প্রাইওরিটি সাপ্লাই।'
              : 'Exclusive tiered MOQ rates, priority stock allocation, and dedicated support for retailers, salons, and boutiques.'}
          </Text>
        </View>

        {/* Benefits Grid */}
        <View style={styles.benefitsGrid}>
          {[
            { Icon: TrendingDown, label: isBn ? 'হোলসেল টিয়ার ছাড়' : 'MOQ Tier Discounts' },
            { Icon: ShieldCheck, label: isBn ? '১০০% অরিজিনাল স্টক' : '100% Authentic Stock' },
            { Icon: Package, label: isBn ? 'বাল্ক সাপ্লাই' : 'Priority Bulk Supply' },
            { Icon: Truck, label: isBn ? 'সারাদেশে ডেলিভারি' : 'Nationwide Logistics' },
          ].map((b) => {
            const Icon = b.Icon;
            return (
              <View key={b.label} style={styles.benefitCard}>
                <Icon size={18} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.benefitLbl}>{b.label}</Text>
              </View>
            );
          })}
        </View>

        {/* Application Status / Form */}
        {!user ? (
          <View style={styles.card}>
            <Text style={styles.title}>{isBn ? 'হোলসেল আবেদন করতে সাইন ইন করুন' : 'Sign in to Apply for Wholesale Access'}</Text>
            <Text style={styles.sub}>
              {isBn
                ? 'প্রথমে একটি ফ্রি অ্যাকাউন্টে লগইন করুন, তারপর ব্যবসার তথ্য জমা দিন।'
                : 'Sign in with your Blooming Buy account to submit your B2B partner verification.'}
            </Text>
            <LuxuryButton label={isBn ? 'সাইন ইন করুন' : 'Sign In'} onPress={() => router.push('/auth')} />
          </View>
        ) : isApproved ? (
          <View style={[styles.card, { borderColor: STOREFRONT_COLORS.success, backgroundColor: STOREFRONT_COLORS.successBg }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={22} color={STOREFRONT_COLORS.success} />
              <Text style={[styles.title, { color: STOREFRONT_COLORS.success }]}>
                {isBn ? 'হোলসেল পার্টনার অনুমোদিত ✓' : 'Verified Wholesale Partner ✓'}
              </Text>
            </View>
            <Text style={styles.sub}>
              {isBn
                ? 'আপনার অ্যাকাউন্টে হোলসেল মোড আনলক আছে। হোমপেজ থেকে পার্সোনাল বা হোলসেল মোড সুইচ করুন।'
                : 'Your account has verified Wholesale access. Switch between Personal & Wholesale mode anytime from the top bar.'}
            </Text>
            <LuxuryButton label={isBn ? 'হোলসেল শপিং করুন' : 'Shop Wholesale Catalog'} onPress={() => router.push('/(tabs)/shop')} />
          </View>
        ) : isPending ? (
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={styles.title}>{isBn ? 'আবেদন পর্যালোচনাধীন' : 'Application Under Review'}</Text>
              <BadgePill label="PENDING" tone="gold" />
            </View>
            <Text style={styles.sub}>
              {isBn
                ? `ব্যবসা: ${application.business_name}। অ্যাডমিন টিম যাচাই করার পর আপনাকে ইমেইলে জানানো হবে।`
                : `Business: ${application.business_name}. Our admin team is reviewing your application and will notify you by email.`}
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title}>{isBn ? 'হোলসেল পার্টনার আবেদন ফর্ম' : 'Apply for Verified Wholesale Account'}</Text>
            <Text style={styles.sub}>
              {isBn
                ? 'সঠিক ব্যবসার তথ্য ও ট্রেড লাইসেন্স দিন। অনুমোদনের সাথে সাথেই হোলসেল প্রাইসিং চালু হবে।'
                : 'Submit your business details & trade license. Approved partners unlock MOQ wholesale pricing automatically.'}
            </Text>
            <TextInput
              value={businessName}
              onChangeText={setBusinessName}
              placeholder={isBn ? 'প্রতিষ্ঠানের নাম *' : 'Business / Company Name *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={businessType}
              onChangeText={setBusinessType}
              placeholder={isBn ? 'ব্যবসার ধরন (বুটিক / পার্লার / শপ)' : 'Business Type (Boutique / Salon / Retailer)'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={tradeLicense}
              onChangeText={setTradeLicense}
              placeholder={isBn ? 'ট্রেড লাইসেন্স / TIN নম্বর *' : 'Trade License / Tax ID *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={contactPerson}
              onChangeText={setContactPerson}
              placeholder={isBn ? 'যোগাযোগকারীর নাম *' : 'Contact Person Name *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder={isBn ? 'ইমেইল ঠিকানা' : 'Business Email'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder={isBn ? 'মোবাইল নম্বর' : 'Phone Number'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder={isBn ? 'ব্যবসার পূর্ণ ঠিকানা *' : 'Full Business Address *'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={expectedVolume}
              onChangeText={setExpectedVolume}
              placeholder={isBn ? 'মাসিক সম্ভাব্য অর্ডার পরিমাণ' : 'Expected Monthly Order Volume (e.g. ৳1,00,000)'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.input}
            />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholder={isBn ? 'আপনার ব্যবসা সম্পর্কে বিস্তারিত…' : 'Tell us about your store & products needed…'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={[styles.input, { minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }]}
            />
            <LuxuryButton
              label={isBn ? 'হোলসেল আবেদন জমা দিন' : 'Submit Wholesale Application'}
              loading={applyMut.isPending}
              disabled={!businessName.trim() || !tradeLicense.trim() || !address.trim()}
              onPress={() => applyMut.mutate()}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { borderRadius: RADIUS.xl, backgroundColor: STOREFRONT_COLORS.plum, padding: 20, gap: 6 },
  heroEyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, color: STOREFRONT_COLORS.gold },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#F2E4C6', lineHeight: 19 },
  benefitsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  benefitCard: {
    width: '48%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 13,
    gap: 6,
  },
  benefitLbl: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 11,
  },
  title: { fontSize: 16.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
  input: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
});
