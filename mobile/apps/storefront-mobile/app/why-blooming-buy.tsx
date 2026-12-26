import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Award, Building2, CheckCircle2, Gift, Headphones, ShieldCheck, Sparkles, Truck } from 'lucide-react-native';
import { getFontFamily, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../src/stores/useStoreApp';

const BRAND_LOGO = require('../assets/bloomingbuy-logo.png');

export default function WhyBloomingBuyScreen() {
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';

  const pillars = [
    {
      Icon: ShieldCheck,
      titleEn: '100% Authentic Guaranteed',
      titleBn: '১০০% অরিজিনাল গ্যারান্টি',
      bodyEn: 'Every skincare, cosmetic, nail, and lifestyle product is sourced from authorized distributors and checked before dispatch.',
      bodyBn: 'প্রতিটি স্কিনকেয়ার, কসমেটিক্স, নেইলস ও লাইফস্টাইল পণ্য অনুমোদিত সোর্স থেকে সংগৃহীত এবং যাচাইকৃত।',
    },
    {
      Icon: Truck,
      titleEn: 'Nationwide Cash on Delivery (COD)',
      titleBn: 'সারাদেশে ক্যাশ অন ডেলিভারি',
      bodyEn: 'Shop with zero payment risk — inspect your sealed Blooming Buy parcel on arrival and pay cash at your doorstep via Pathao & Steadfast.',
      bodyBn: 'কোনো অগ্রিম ঝুঁকি ছাড়াই শপিং করুন — পণ্য হাতে পেয়ে নগদ পরিশোধ করুন।',
    },
    {
      Icon: Gift,
      titleEn: 'Bloom Points Loyalty Rewards',
      titleBn: 'ব্লুম পয়েন্ট লয়্যালটি রিওয়ার্ড',
      bodyEn: 'Earn Bloom Points on every order and friend referral, then redeem points directly at checkout for instant savings.',
      bodyBn: 'প্রতিটি অর্ডার ও রেফারেলে ব্লুম পয়েন্ট জিতুন এবং পরবর্তী কেনাকাটায় ডিসকাউন্ট নিন।',
    },
    {
      Icon: Award,
      titleEn: 'Strict Multi-Point Quality Check',
      titleBn: 'কঠোর কোয়ালিটি কন্ট্রোল',
      bodyEn: 'Batch dates, seals, shades, and protective bubble packaging are inspected before every single order leaves our fulfillment hub.',
      bodyBn: 'প্রতিটি অর্ডার পাঠানোর আগে মেয়াদ, সিল এবং নিরাপদ প্যাকেজিং যাচাই করা হয়।',
    },
    {
      Icon: Building2,
      titleEn: 'Verified Wholesale Partner Program',
      titleBn: 'ভেরিফায়েড হোলসেল পার্টনার প্রোগ্রাম',
      bodyEn: 'Boutiques, salons, and retailers unlock exclusive MOQ volume tiers once verified by our Admin team.',
      bodyBn: 'বুটিক, পার্লার ও রিসেলাররা ভেরিফিকেশনের পর বিশেষ হোলসেল প্রাইসিং সুবিধা পান।',
    },
    {
      Icon: Headphones,
      titleEn: 'Human Concierge Support',
      titleBn: 'সরাসরি কাস্টমার সাপোর্ট',
      bodyEn: 'Chat live with our support specialists right inside the app, open tracked support tickets, or email contact@bloomingbuy.shop.',
      bodyBn: 'অ্যাপের ভেতর থেকে লাইভ চ্যাট বা টিকেটের মাধ্যমে দ্রুত সমাধান পান।',
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <Image source={BRAND_LOGO} style={{ width: 170, height: 50 }} contentFit="contain" />
          <View style={styles.eyebrowPill}>
            <Sparkles size={13} color={STOREFRONT_COLORS.goldInk} />
            <Text style={styles.eyebrowText}>{isBn ? 'কোয়ালিটি ও বিশ্বস্ততা' : 'QUALITY & INTEGRITY'}</Text>
          </View>
          <Text style={[styles.heroTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? 'কেন ব্লুমিং বাই?' : 'Why Shop with Blooming Buy?'}
          </Text>
          <Text style={styles.heroSub}>
            {isBn
              ? 'বাংলাদেশের সবচেয়ে বিশ্বস্ত বিউটি ও লাইফস্টাইল ডেস্টিনেশন — খাঁটি পণ্য, সহজ ক্যাশ অন ডেলিভারি এবং প্রিমিয়াম সেবা।'
              : 'Bangladesh’s trusted curated beauty & lifestyle destination — authentic products, worry-free Cash on Delivery, and concierge care.'}
          </Text>
        </View>

        <View style={{ gap: 12 }}>
          {pillars.map((p) => {
            const Icon = p.Icon;
            return (
              <View key={p.titleEn} style={styles.pillarCard}>
                <View style={styles.iconCircle}>
                  <Icon size={20} color={STOREFRONT_COLORS.plum} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.pillarTitle}>{isBn ? p.titleBn : p.titleEn}</Text>
                  <Text style={styles.pillarBody}>{isBn ? p.bodyBn : p.bodyEn}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.ctaBox}>
          <CheckCircle2 size={24} color={STOREFRONT_COLORS.plum} />
          <Text style={styles.ctaTitle}>
            {isBn ? 'আত্মবিশ্বাসের সাথে শপিং শুরু করুন' : 'Experience the Blooming Buy Difference'}
          </Text>
          <LuxuryButton
            label={isBn ? 'কালেকশন দেখুন' : 'Explore Collection'}
            onPress={() => router.push('/(tabs)/shop')}
            style={{ width: '100%' }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 16, paddingBottom: 40 },
  hero: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: '#FFFFFF',
  },
  eyebrowText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1, color: STOREFRONT_COLORS.plum },
  heroTitle: { fontSize: 24, fontWeight: '800', color: STOREFRONT_COLORS.plum, textAlign: 'center' },
  heroSub: { fontSize: 13.5, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
  pillarCard: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 15,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarTitle: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  pillarBody: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
  ctaBox: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  ctaTitle: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum, textAlign: 'center' },
});
