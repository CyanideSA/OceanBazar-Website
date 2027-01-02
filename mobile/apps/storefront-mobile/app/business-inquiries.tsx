import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { Building2, CheckCircle2, Globe, Mail, Send, ShieldCheck } from 'lucide-react-native';
import { getFontFamily, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

const TYPES = [
  { key: 'brand', en: 'Brand / Supplier', bn: 'ব্র্যান্ড / সাপ্লায়ার' },
  { key: 'retailer', en: 'Retailer / Boutique', bn: 'রিটেইলার / বুটিক' },
  { key: 'corporate', en: 'Corporate Gifting', bn: 'কর্পোরেট গিফটিং' },
  { key: 'wholesale', en: 'Wholesale', bn: 'হোলসেল' },
  { key: 'other', en: 'Partnership', bn: 'পার্টনারশিপ' },
];

export default function BusinessInquiriesScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [fullName, setFullName] = useState(user?.name || '');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [businessType, setBusinessType] = useState('brand');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const submitMut = useMutation({
    mutationFn: () =>
      storefrontApi.submitBusinessInquiry({
        fullName: fullName.trim(),
        businessName: businessName.trim() || undefined,
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        businessType,
        country: 'Bangladesh',
        message: message.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setMessage('');
    },
    onError: (err: any) => Alert.alert('Error', err?.response?.data?.error || 'Could not submit business inquiry.'),
  });

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Building2 size={28} color="#FFFFFF" />
          <Text style={styles.eyebrow}>PARTNER WITH BLOOMING BUY</Text>
          <Text style={[styles.heroTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? 'বিজনেস ও ব্র্যান্ড ইনকোয়ারি' : 'Business Inquiries'}
          </Text>
          <Text style={styles.heroSub}>
            {isBn
              ? 'ব্র্যান্ড কোলাবোরেশন, সাপ্লাই, কর্পোরেট অর্ডার ও ডিস্ট্রিবিউশন পার্টনারশিপের জন্য আমাদের সাথে যোগাযোগ করুন।'
              : 'Partner with Blooming Buy for brand distribution, corporate gifting, bulk procurement, and retail collaboration.'}
          </Text>
          <View style={styles.emailPill}>
            <Mail size={14} color="#FFFFFF" />
            <Text style={styles.emailText}>admin@bloomingbuy.shop</Text>
          </View>
        </View>

        <View style={styles.highlightsRow}>
          <View style={styles.hlCard}>
            <Globe size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.hlTitle}>{isBn ? 'সারাদেশে নেটওয়ার্ক' : '64 Districts Reach'}</Text>
          </View>
          <View style={styles.hlCard}>
            <ShieldCheck size={18} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.hlTitle}>{isBn ? 'অথরাইজড ব্র্যান্ড' : 'Verified Brands'}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'ইনকোয়ারি ফর্ম জমা দিন' : 'Submit a Business Inquiry'}</Text>
          {sent ? (
            <View style={styles.sentBox}>
              <CheckCircle2 size={30} color={STOREFRONT_COLORS.success} />
              <Text style={styles.sentTitle}>
                {isBn ? 'আপনার ইনকোয়ারি গৃহীত হয়েছে!' : 'Inquiry Received!'}
              </Text>
              <Text style={styles.sub}>
                {isBn
                  ? 'আমাদের বিজনেস টিম (admin@bloomingbuy.shop) শীঘ্রই আপনার সাথে যোগাযোগ করবে।'
                  : 'Our business partnerships team at admin@bloomingbuy.shop has received your inquiry and will get back to you.'}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.typeWrap}>
                {TYPES.map((t) => {
                  const active = businessType === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => setBusinessType(t.key)}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                    >
                      <Text style={[styles.typeText, active && { color: '#FFFFFF' }]}>
                        {isBn ? t.bn : t.en}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput value={fullName} onChangeText={setFullName} placeholder={isBn ? 'আপনার পূর্ণ নাম *' : 'Full Name *'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={businessName} onChangeText={setBusinessName} placeholder={isBn ? 'প্রতিষ্ঠান বা ব্র্যান্ডের নাম' : 'Company / Brand Name'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder={isBn ? 'বিজনেস ইমেইল *' : 'Business Email *'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={isBn ? 'মোবাইল নম্বর' : 'Phone Number'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput
                value={message}
                onChangeText={setMessage}
                multiline
                placeholder={isBn ? 'আপনার প্রস্তাব বা বিস্তারিত লিখুন *' : 'Tell us about your proposal, products, or bulk needs *'}
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={[styles.input, { minHeight: 100, textAlignVertical: 'top', paddingTop: 12 }]}
              />
              <LuxuryButton
                label={isBn ? 'ইনকোয়ারি পাঠান' : 'Submit Business Inquiry'}
                loading={submitMut.isPending}
                disabled={!fullName.trim() || !email.trim() || !message.trim()}
                onPress={() => submitMut.mutate()}
                icon={<Send size={15} color="#FFFFFF" />}
              />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { borderRadius: RADIUS.xl, backgroundColor: STOREFRONT_COLORS.plum, padding: 20, gap: 8 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, color: STOREFRONT_COLORS.gold },
  heroTitle: { fontSize: 23, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#F2E4C6', lineHeight: 19 },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  emailText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  highlightsRow: { flexDirection: 'row', gap: 10 },
  hlCard: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hlTitle: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum, flex: 1 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 11,
  },
  title: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 19 },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  typeChipActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  typeText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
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
  sentBox: { alignItems: 'center', padding: 20, gap: 8, backgroundColor: STOREFRONT_COLORS.successBg, borderRadius: RADIUS.lg },
  sentTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.success },
});
