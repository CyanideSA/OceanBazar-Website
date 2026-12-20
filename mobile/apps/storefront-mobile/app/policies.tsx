import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { FileText, ShieldCheck } from 'lucide-react-native';
import { getFontFamily, getLineHeight, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../src/stores/useStoreApp';

type PolicyKey = 'terms' | 'privacy' | 'returns' | 'shipping' | 'warranty';

const POLICIES: Record<
  PolicyKey,
  {
    tabEn: string;
    tabBn: string;
    titleEn: string;
    titleBn: string;
    sections: Array<{ hEn: string; hBn: string; pEn: string; pBn: string }>;
  }
> = {
  terms: {
    tabEn: 'Terms & Conditions',
    tabBn: 'শর্তাবলী',
    titleEn: 'Terms & Conditions',
    titleBn: 'ব্যবহারের শর্তাবলী',
    sections: [
      {
        hEn: '1. Acceptance of Terms',
        hBn: '১. শর্তাবলী গ্রহণ',
        pEn: 'By accessing or placing an order through Blooming Buy (bloomingbuy.shop or our mobile app), you agree to our Terms & Conditions, Return Policy, Refund Policy, and Shipping Policy.',
        pBn: 'ব্লুমিং বাই ওয়েবসাইট বা অ্যাপের মাধ্যমে অর্ডার করার মাধ্যমে আপনি আমাদের শর্তাবলী, রিটার্ন, রিফান্ড এবং শিপিং নীতিমালায় সম্মত হচ্ছেন।',
      },
      {
        hEn: '2. Pricing, VAT & Cash on Delivery',
        hBn: '২. মূল্য, ভ্যাট এবং ক্যাশ অন ডেলিভারি',
        pEn: 'All prices are displayed in Bangladeshi Taka (BDT ৳) with transparent VAT disclosure. Orders are currently processed via Cash on Delivery (COD) — pay directly to the courier upon delivery.',
        pBn: 'সকল পণ্যের মূল্য বাংলাদেশি টাকায় (৳) এবং স্বচ্ছ ভ্যাটসহ দেখানো হয়। বর্তমানে সকল অর্ডার ক্যাশ অন ডেলিভারিতে (COD) সম্পন্ন হয়।',
      },
      {
        hEn: '3. Account Integrity & Wholesale Access',
        hBn: '৩. অ্যাকাউন্ট ও হোলসেল নীতি',
        pEn: 'Wholesale pricing and MOQ tiers apply strictly to Admin-verified wholesale partners. Misuse of referral codes, coupons, or fraudulent orders may result in account suspension.',
        pBn: 'হোলসেল মূল্য শুধুমাত্র অ্যাডমিন-ভেরিফায়েড হোলসেল পার্টনারদের জন্য প্রযোজ্য।',
      },
    ],
  },
  returns: {
    tabEn: 'Returns & Refunds',
    tabBn: 'রিটার্ন ও রিফান্ড',
    titleEn: 'Return & Refund Policy',
    titleBn: 'রিটার্ন ও রিফান্ড নীতিমালা',
    sections: [
      {
        hEn: '1. 7-Day Easy Return Window',
        hBn: '১. ৭ দিনের সহজ রিটার্ন সুবিধা',
        pEn: 'If you receive a damaged, defective, expired, or incorrect item, submit a return request within 7 days of delivery from the Returns & Refunds screen.',
        pBn: 'ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা ভুল পণ্য পেলে ডেলিভারির ৭ দিনের মধ্যে রিটার্ন রিকোয়েস্ট জমা দিন।',
      },
      {
        hEn: '2. Condition Requirements',
        hBn: '২. রিটার্নের শর্ত',
        pEn: 'Beauty, skincare, and cosmetic items must remain unopened, unused, with original seal and packaging intact (unless damaged in transit).',
        pBn: 'বিউটি ও স্কিনকেয়ার পণ্য অব্যবহৃত ও মূল সিল অক্ষত থাকতে হবে (ডেলিভারির সময় ক্ষতিগ্রস্ত না হলে)।',
      },
      {
        hEn: '3. Refund Payout Timeline',
        hBn: '৩. রিফান্ড প্রসেসিং সময়',
        pEn: 'Once our warehouse receives and inspects the returned parcel, eligible refunds are disbursed within 3–5 business days via bKash, Nagad, Rocket, or Bank Transfer.',
        pBn: 'পণ্য যাচাই সম্পন্ন হলে ৩-৫ কর্মদিবসের মধ্যে বিকাশ, নগদ, রকেট বা ব্যাংক ট্রান্সফারে রিফান্ড পাঠানো হয়।',
      },
    ],
  },
  shipping: {
    tabEn: 'Shipping',
    tabBn: 'শিপিং',
    titleEn: 'Shipping & Delivery Policy',
    titleBn: 'শিপিং ও ডেলিভারি নীতিমালা',
    sections: [
      {
        hEn: '1. Nationwide Courier Coverage',
        hBn: '১. সারাদেশে ডেলিভারি',
        pEn: 'We deliver to all 64 districts of Bangladesh via verified courier partners (Pathao & Steadfast) with live delivery quotes calculated from your selected city and zone.',
        pBn: 'আমরা পাঠাও ও স্টেডফাস্ট কুরিয়ারের মাধ্যমে বাংলাদেশের ৬৪ জেলায় পণ্য ডেলিভারি করি।',
      },
      {
        hEn: '2. Delivery Timeframes',
        hBn: '২. ডেলিভারির সময়সীমা',
        pEn: 'Inside Dhaka Metro: 1–2 business days. Outside Dhaka / Nationwide: 2–5 business days. Track every milestone live in the app.',
        pBn: 'ঢাকা সিটির ভেতরে ১-২ কর্মদিবস এবং ঢাকার বাইরে ২-৫ কর্মদিবসের মধ্যে ডেলিভারি করা হয়।',
      },
      {
        hEn: '3. Free Shipping Threshold',
        hBn: '৩. ফ্রি শিপিং সুবিধা',
        pEn: 'Orders meeting the free-shipping threshold (৳5,000+) automatically receive free standard delivery.',
        pBn: '৳৫,০০০ বা তার বেশি অর্ডারে স্ট্যান্ডার্ড ডেলিভারি সম্পূর্ণ ফ্রি।',
      },
    ],
  },
  privacy: {
    tabEn: 'Privacy',
    tabBn: 'প্রাইভেসি',
    titleEn: 'Privacy Policy',
    titleBn: 'গোপনীয়তা নীতিমালা',
    sections: [
      {
        hEn: '1. Data We Collect',
        hBn: '১. আমরা যে তথ্য সংগ্রহ করি',
        pEn: 'We collect only the information needed to fulfill orders, verify delivery addresses, credit Bloom Points, and provide customer support (name, email, phone, and delivery address).',
        pBn: 'অর্ডার ডেলিভারি, ব্লুম পয়েন্ট এবং সাপোর্ট প্রদানের জন্য প্রয়োজনীয় ন্যূনতম তথ্যই আমরা সংরক্ষণ করি।',
      },
      {
        hEn: '2. Zero Data Selling',
        hBn: '২. তথ্যের নিরাপত্তা',
        pEn: 'Blooming Buy never sells your personal information. Shipping details are shared strictly with our courier partners solely to deliver your parcel.',
        pBn: 'ব্লুমিং বাই কখনোই আপনার ব্যক্তিগত তথ্য তৃতীয় পক্ষের কাছে বিক্রি করে না।',
      },
      {
        hEn: '3. Contact for Privacy Requests',
        hBn: '৩. প্রাইভেসি যোগাযোগ',
        pEn: 'To request account data updates or deletion, contact contact@bloomingbuy.shop.',
        pBn: 'তথ্য আপডেট বা মুছতে contact@bloomingbuy.shop-এ ইমেইল করুন।',
      },
    ],
  },
  warranty: {
    tabEn: 'Authenticity',
    tabBn: 'অরিজিনালিটি',
    titleEn: '100% Authenticity & Quality Guarantee',
    titleBn: '১০০% অরিজিনালিটি ও কোয়ালিটি গ্যারান্টি',
    sections: [
      {
        hEn: '1. Verified Genuine Products',
        hBn: '১. শতভাগ অরিজিনাল পণ্য',
        pEn: 'Every product carrying a Blooming Buy Trust Badge is verified for authenticity, fresh batch code, and intact packaging before dispatch.',
        pBn: 'ব্লুমিং বাই-এর প্রতিটি পণ্য অরিজিনালিটি এবং মেয়াদ যাচাই করে পাঠানো হয়।',
      },
    ],
  },
};

export default function PoliciesScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';
  const initialKey = (['terms', 'returns', 'shipping', 'privacy', 'warranty'].includes(String(params.tab))
    ? params.tab
    : 'terms') as PolicyKey;
  const [tab, setTab] = useState<PolicyKey>(initialKey);

  const active = POLICIES[tab];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.tabWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBar}>
          {(Object.keys(POLICIES) as PolicyKey[]).map((k) => {
            const selected = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={[styles.tabPill, selected && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, selected && { color: '#FFFFFF' }]}>
                  {isBn ? POLICIES[k].tabBn : POLICIES[k].tabEn}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headCard}>
          <FileText size={22} color={STOREFRONT_COLORS.plum} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { fontFamily: getFontFamily(locale, 'heading') }]}>
              {isBn ? active.titleBn : active.titleEn}
            </Text>
            <Text style={styles.sub}>Blooming Buy · bloomingbuy.shop</Text>
          </View>
        </View>

        {active.sections.map((s, i) => (
          <View key={i} style={styles.card}>
            <Text style={styles.secH}>{isBn ? s.hBn : s.hEn}</Text>
            <Text style={[styles.secP, { lineHeight: getLineHeight(locale, 14) }]}>
              {isBn ? s.pBn : s.pEn}
            </Text>
          </View>
        ))}

        <View style={styles.footerNote}>
          <ShieldCheck size={16} color={STOREFRONT_COLORS.plum} />
          <Text style={styles.footerText}>
            {isBn ? 'যেকোনো প্রশ্নে যোগাযোগ করুন: contact@bloomingbuy.shop' : 'Questions? Email contact@bloomingbuy.shop'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  tabWrap: { borderBottomWidth: 1, borderBottomColor: STOREFRONT_COLORS.border, backgroundColor: STOREFRONT_COLORS.surface },
  tabBar: { paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  tabPillActive: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  tabText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  headCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    padding: 16,
  },
  title: { fontSize: 20, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  sub: { fontSize: 12, color: STOREFRONT_COLORS.textMuted, marginTop: 2 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 15,
    gap: 6,
  },
  secH: { fontSize: 14.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  secP: { fontSize: 13.5, color: STOREFRONT_COLORS.textPrimary },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  footerText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
