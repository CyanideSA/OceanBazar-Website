import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  HelpCircle,
  Mail,
  MessageCircle,
  RotateCcw,
  Ticket,
  Truck,
} from 'lucide-react-native';
import { getFontFamily, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../src/stores/useStoreApp';

const FAQS = [
  {
    qEn: 'How does Cash on Delivery (COD) work?',
    qBn: 'ক্যাশ অন ডেলিভারি (COD) কীভাবে কাজ করে?',
    aEn: 'Pay in cash directly to the courier rider when your parcel arrives at your doorstep anywhere in Bangladesh. Online payment options are currently disabled for maximum convenience.',
    aBn: 'বাংলাদেশের যেকোনো প্রান্তে পণ্য হাতে পেয়ে ডেলিভারি রাইডারের কাছে নগদ অর্থ পরিশোধ করুন।',
  },
  {
    qEn: 'How can I track my shipment?',
    qBn: 'আমার অর্ডার কীভাবে ট্র্যাক করব?',
    aEn: 'Open Live Order Tracking with your Order Number and phone/email to view real-time courier milestones and shipment activity.',
    aBn: 'লাইভ অর্ডার ট্র্যাকিং পেজে অর্ডার নম্বর ও ফোন/ইমেইল দিয়ে রিয়েল-টাইম ডেলিভারি আপডেট দেখুন।',
  },
  {
    qEn: 'How do I return a damaged or wrong item?',
    qBn: 'ক্ষতিগ্রস্ত বা ভুল পণ্য কীভাবে রিটার্ন করব?',
    aEn: 'Go to Returns & Refunds within 7 days of delivery, pick your order from the dropdown list, and submit your request. Once approved and inspected, refunds are sent to bKash, Nagad, Rocket, or Bank.',
    aBn: 'ডেলিভারির ৭ দিনের মধ্যে রিটার্ন ও রিফান্ড পেজ থেকে আপনার অর্ডার সিলেক্ট করে রিকোয়েস্ট দিন।',
  },
  {
    qEn: 'How do Bloom Points & Referrals work?',
    qBn: 'ব্লুম পয়েন্ট ও রেফারেল কীভাবে কাজ করে?',
    aEn: 'Share your referral code with friends. When they sign up with your code, you earn +200 Bloom Points and they receive +100 Welcome Bloom Points immediately.',
    aBn: 'আপনার রেফারেল কোড শেয়ার করুন — বন্ধু সাইন আপ করলেই আপনি ২০০ এবং আপনার বন্ধু ১০০ ব্লুম পয়েন্ট পাবেন।',
  },
  {
    qEn: 'How do I apply for Wholesale Partner pricing?',
    qBn: 'হোলসেল পার্টনার অ্যাকাউন্ট কীভাবে পাব?',
    aEn: 'Visit the Wholesale Hub and submit your business details & trade license. Once our admin team approves your account, Wholesale mode and MOQ tiered rates unlock automatically.',
    aBn: 'হোলসেল হাব থেকে ব্যবসার তথ্য ও ট্রেড লাইসেন্স জমা দিন। অনুমোদনের সাথে সাথেই হোলসেল রেট আনলক হবে।',
  },
];

export default function SupportCenterScreen() {
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const cards = [
    {
      title: isBn ? 'লাইভ সাপোর্ট চ্যাট' : 'Live Support Chat',
      sub: isBn ? 'আমাদের কনসিয়ার্জ বা এজেন্টের সাথে কথা বলুন' : 'Instant help from Blooming Buy concierge & agents',
      Icon: MessageCircle,
      route: '/chat',
    },
    {
      title: isBn ? 'সাপোর্ট টিকেট' : 'Support Tickets',
      sub: isBn ? 'নতুন টিকেট খুলুন বা আগের টিকেটের উত্তর দেখুন' : 'Create a ticket & track resolution replies',
      Icon: Ticket,
      route: '/tickets',
    },
    {
      title: isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Track Your Order',
      sub: isBn ? 'কুরিয়ার ও শিপমেন্ট অ্যাক্টিভিটি দেখুন' : 'Real-time wavy shipment tracker & invoice',
      Icon: Truck,
      route: '/track',
    },
    {
      title: isBn ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refunds',
      sub: isBn ? 'রিটার্ন রিকোয়েস্ট ও ৭-ধাপ রিফান্ড ট্র্যাকিং' : 'Submit return requests & track refund progress',
      Icon: RotateCcw,
      route: '/returns',
    },
    {
      title: isBn ? 'যোগাযোগ করুন' : 'Contact Us',
      sub: 'contact@bloomingbuy.shop',
      Icon: Mail,
      route: '/contact',
    },
    {
      title: isBn ? 'বিজনেস ও ব্র্যান্ড ইনকোয়ারি' : 'Business Inquiries',
      sub: 'admin@bloomingbuy.shop',
      Icon: Building2,
      route: '/business-inquiries',
    },
    {
      title: isBn ? 'নীতিমালা ও শর্তাবলী' : 'Policies & Terms',
      sub: isBn ? 'রিটার্ন, শিপিং, প্রাইভেসি ও শর্তাবলী' : 'Terms, Privacy, Return, Refund & Shipping policies',
      Icon: FileText,
      route: '/policies',
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <HelpCircle size={28} color="#FFFFFF" />
          <Text style={[styles.heroTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? 'ব্লুমিং বাই সাপোর্ট সেন্টার' : 'Blooming Buy Support Center'}
          </Text>
          <Text style={styles.heroSub}>
            {isBn
              ? 'অর্ডার, ডেলিভারি, রিটার্ন বা হোলসেল — যেকোনো প্রয়োজনে আমরা আপনার পাশে আছি।'
              : 'Everything you need for orders, shipping, returns, wholesale, and account help.'}
          </Text>
        </View>

        <View style={styles.cardList}>
          {cards.map((c) => {
            const Icon = c.Icon;
            return (
              <Pressable key={c.route} onPress={() => router.push(c.route as any)} style={styles.actionRow}>
                <View style={styles.iconBox}>
                  <Icon size={19} color={STOREFRONT_COLORS.plum} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{c.title}</Text>
                  <Text style={styles.rowSub}>{c.sub}</Text>
                </View>
                <ChevronRight size={17} color={STOREFRONT_COLORS.textMuted} />
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.secHeading}>{isBn ? 'সাধারণ প্রশ্নোত্তর (FAQ)' : 'Frequently Asked Questions'}</Text>
        <View style={{ gap: 8 }}>
          {FAQS.map((f, i) => {
            const open = openIdx === i;
            return (
              <View key={i} style={styles.faqCard}>
                <Pressable onPress={() => setOpenIdx(open ? null : i)} style={styles.faqHead}>
                  <Text style={styles.faqQ}>{isBn ? f.qBn : f.qEn}</Text>
                  {open ? (
                    <ChevronUp size={16} color={STOREFRONT_COLORS.plum} />
                  ) : (
                    <ChevronDown size={16} color={STOREFRONT_COLORS.plum} />
                  )}
                </Pressable>
                {open ? <Text style={styles.faqA}>{isBn ? f.aBn : f.aEn}</Text> : null}
              </View>
            );
          })}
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
    backgroundColor: STOREFRONT_COLORS.plum,
    padding: 20,
    gap: 8,
  },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#F2E4C6', lineHeight: 19 },
  cardList: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  rowSub: { fontSize: 12, color: STOREFRONT_COLORS.textSecondary, marginTop: 1 },
  secHeading: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  faqCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 14,
    gap: 8,
  },
  faqHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  faqQ: { flex: 1, fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  faqA: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, lineHeight: 19 },
});
