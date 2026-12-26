import React, { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Globe, Mail, MessageCircle, Send, Ticket } from 'lucide-react-native';
import { getFontFamily, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function ContactUsScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: storefrontApi.settings });

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const sendMut = useMutation({
    mutationFn: () =>
      storefrontApi.submitContact({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        subject: subject.trim() || 'Customer Support Inquiry',
        message: message.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setSubject('');
      setMessage('');
    },
    onError: (err: any) => Alert.alert('Error', err?.response?.data?.error || 'Could not send message.'),
  });

  const supportEmail =
    settingsQ.data?.supportEmail && !String(settingsQ.data.supportEmail).toLowerCase().includes('oceanbazar')
      ? String(settingsQ.data.supportEmail)
      : 'contact@bloomingbuy.shop';

  const socials = [
    { label: 'Facebook', url: settingsQ.data?.facebookUrl },
    { label: 'Instagram', url: settingsQ.data?.instagramUrl },
    { label: 'YouTube', url: settingsQ.data?.youtubeUrl },
  ].filter((s) => Boolean(s.url));

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={[styles.heroTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? 'যোগাযোগ করুন' : 'Contact Blooming Buy'}
          </Text>
          <Text style={styles.heroSub}>
            {isBn
              ? 'আমাদের কনসিয়ার্জ টিম প্রতিদিন আপনার প্রশ্নের উত্তর দিতে প্রস্তুত।'
              : 'Reach our support team via Live Chat, Support Tickets, or direct email.'}
          </Text>
        </View>

        {/* Direct Channels (NO WhatsApp) */}
        <View style={styles.card}>
          <Pressable onPress={() => void Linking.openURL(`mailto:${supportEmail}`)} style={styles.channelRow}>
            <View style={styles.iconBox}>
              <Mail size={18} color={STOREFRONT_COLORS.plum} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.chLbl}>{isBn ? 'কাস্টমার সাপোর্ট ইমেইল' : 'Customer Support Email'}</Text>
              <Text style={styles.chVal}>{supportEmail}</Text>
            </View>
          </Pressable>
          <Pressable onPress={() => void Linking.openURL('mailto:admin@bloomingbuy.shop')} style={styles.channelRow}>
            <View style={styles.iconBox}>
              <Mail size={18} color={STOREFRONT_COLORS.goldInk} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.chLbl}>{isBn ? 'বিজনেস ও অ্যাডমিন' : 'Business & Partnerships'}</Text>
              <Text style={styles.chVal}>admin@bloomingbuy.shop</Text>
            </View>
          </Pressable>
          <View style={styles.quickRow}>
            <LuxuryButton
              label={isBn ? 'লাইভ চ্যাট' : 'Live Chat'}
              onPress={() => router.push('/chat')}
              icon={<MessageCircle size={15} color="#FFFFFF" />}
              style={{ flex: 1 }}
            />
            <LuxuryButton
              label={isBn ? 'সাপোর্ট টিকেট' : 'Tickets'}
              variant="outline"
              onPress={() => router.push('/tickets')}
              icon={<Ticket size={15} color={STOREFRONT_COLORS.plum} />}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {/* Contact Form */}
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'সরাসরি মেসেজ পাঠান' : 'Send Us a Message'}</Text>
          {sent ? (
            <View style={styles.sentBox}>
              <CheckCircle2 size={28} color={STOREFRONT_COLORS.success} />
              <Text style={styles.sentTitle}>
                {isBn ? 'আপনার মেসেজ পাঠানো হয়েছে!' : 'Message Sent Successfully!'}
              </Text>
              <Text style={styles.chLbl}>
                {isBn ? 'আমাদের টিম শীঘ্রই আপনার ইমেইলে উত্তর দেবে।' : 'Our team will reply to your email shortly.'}
              </Text>
            </View>
          ) : (
            <>
              <TextInput value={name} onChangeText={setName} placeholder={isBn ? 'আপনার নাম *' : 'Your Name *'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder={isBn ? 'ইমেইল *' : 'Email Address *'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={isBn ? 'ফোন নম্বর (ঐচ্ছিক)' : 'Phone (Optional)'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput value={subject} onChangeText={setSubject} placeholder={isBn ? 'বিষয় *' : 'Subject *'} placeholderTextColor={STOREFRONT_COLORS.textMuted} style={styles.input} />
              <TextInput
                value={message}
                onChangeText={setMessage}
                multiline
                placeholder={isBn ? 'আপনার মেসেজ লিখুন *' : 'How can we help you? *'}
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={[styles.input, { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }]}
              />
              <LuxuryButton
                label={isBn ? 'মেসেজ পাঠান' : 'Send Message'}
                loading={sendMut.isPending}
                disabled={!name.trim() || !email.trim() || !message.trim()}
                onPress={() => sendMut.mutate()}
                icon={<Send size={15} color="#FFFFFF" />}
              />
            </>
          )}
        </View>

        {socials.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.title}>{isBn ? 'সোশ্যাল মিডিয়া' : 'Follow Blooming Buy'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {socials.map((s) => (
                <Pressable key={s.label} onPress={() => void Linking.openURL(String(s.url))} style={styles.socialChip}>
                  <Globe size={14} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.socialText}>{s.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { borderRadius: RADIUS.xl, backgroundColor: STOREFRONT_COLORS.plum, padding: 20, gap: 6 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#F2E4C6', lineHeight: 19 },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 11,
  },
  title: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  channelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: STOREFRONT_COLORS.goldTint, alignItems: 'center', justifyContent: 'center' },
  chLbl: { fontSize: 11.5, color: STOREFRONT_COLORS.textMuted },
  chVal: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  quickRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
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
  sentBox: { alignItems: 'center', padding: 20, gap: 6, backgroundColor: STOREFRONT_COLORS.successBg, borderRadius: RADIUS.lg },
  sentTitle: { fontSize: 15.5, fontWeight: '800', color: STOREFRONT_COLORS.success },
  socialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  socialText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
