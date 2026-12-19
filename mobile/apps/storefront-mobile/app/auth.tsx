import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { normalizeBdPhone } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function AuthScreen() {
  const { locale, setSession } = useStoreApp();
  const isBn = locale === 'bn';

  const [tab, setTab] = useState<'otp' | 'password'>('otp');
  const [target, setTarget] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const isEmail = target.includes('@');

  const handleSendOtp = async () => {
    if (!target.trim()) return;
    setLoading(true);
    try {
      const normalized = isEmail ? target.trim().toLowerCase() : normalizeBdPhone(target);
      await storefrontApi.sendOtp(normalized, isEmail ? 'email' : 'phone');
      setOtpSent(true);
    } catch (err: any) {
      Alert.alert('OTP Error', err?.response?.data?.error || 'Could not send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setLoading(true);
    try {
      const normalized = isEmail ? target.trim().toLowerCase() : normalizeBdPhone(target);
      const res = await storefrontApi.verifyOtp(normalized, otp.trim(), isEmail ? 'email' : 'phone');
      if (res?.access && res?.user) {
        await setSession(res.user, res.access, res.refreshToken || res.refresh);
        router.back();
      }
    } catch (err: any) {
      Alert.alert('Verification Failed', err?.response?.data?.error || 'Invalid OTP code');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    setLoading(true);
    try {
      const identifier = isEmail ? target.trim().toLowerCase() : normalizeBdPhone(target);
      const res = await storefrontApi.loginPassword(identifier, password);
      if (res?.access && res?.user) {
        await setSession(res.user, res.access, res.refreshToken || res.refresh);
        router.back();
      }
    } catch (err: any) {
      Alert.alert('Sign In Failed', err?.response?.data?.error || 'Check your credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.brand}>Blooming Buy</Text>
        <Text style={styles.sub}>
          {isBn
            ? 'ব্লুম পয়েন্ট, দ্রুত অর্ডার ও ভেরিফায়েড হোলসেল সুবিধা পেতে সাইন ইন করুন।'
            : 'Sign in for Bloom Points, faster checkout, and verified Wholesale access.'}
        </Text>

        {/* Social Auth: Google Live (Firebase bloomingbuybd), Facebook Coming Soon */}
        <View style={styles.socialBox}>
          <LuxuryButton
            label={isBn ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}
            variant="plum"
            onPress={() =>
              Alert.alert(
                'Google Sign-In',
                'Native Google Sign-In connects directly to Firebase project bloomingbuybd via POST /api/auth/firebase once google-services.json is attached in the native build.'
              )
            }
            locale={locale}
          />
          <View style={styles.fbDisabled}>
            <Text style={styles.fbText}>Facebook</Text>
            <BadgePill label={isBn ? 'শীঘ্রই আসছে' : 'Coming Soon'} tone="neutral" />
          </View>
        </View>

        <View style={styles.tabs}>
          <Pressable onPress={() => setTab('otp')} style={[styles.tabBtn, tab === 'otp' && styles.tabActive]}>
            <Text style={[styles.tabText, tab === 'otp' && styles.tabTextActive]}>
              {isBn ? 'ফোন / ইমেইল OTP' : 'Phone / Email OTP'}
            </Text>
          </Pressable>
          <Pressable onPress={() => setTab('password')} style={[styles.tabBtn, tab === 'password' && styles.tabActive]}>
            <Text style={[styles.tabText, tab === 'password' && styles.tabTextActive]}>
              {isBn ? 'পাসওয়ার্ড' : 'Password'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <TextInput
            value={target}
            onChangeText={setTarget}
            autoCapitalize="none"
            placeholder={isBn ? 'ইমেইল অথবা 01XXXXXXXXX' : 'Email or 01XXXXXXXXX'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />

          {tab === 'otp' ? (
            otpSent ? (
              <>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder={isBn ? '৬ সংখ্যার OTP কোড' : '6-digit OTP code'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                <LuxuryButton
                  label={isBn ? 'OTP যাচাই করুন' : 'Verify & Sign In'}
                  loading={loading}
                  onPress={handleVerifyOtp}
                  locale={locale}
                />
              </>
            ) : (
              <LuxuryButton
                label={isBn ? 'OTP কোড পাঠান' : 'Send 6-Digit OTP'}
                loading={loading}
                onPress={handleSendOtp}
                locale={locale}
              />
            )
          ) : (
            <>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={isBn ? 'পাসওয়ার্ড' : 'Password'}
                placeholderTextColor={STOREFRONT_COLORS.textMuted}
                style={styles.input}
              />
              <LuxuryButton
                label={isBn ? 'সাইন ইন করুন' : 'Sign In'}
                loading={loading}
                onPress={handlePasswordLogin}
                locale={locale}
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
  scroll: { padding: 20, gap: 16 },
  brand: { fontSize: 28, fontWeight: '800', color: STOREFRONT_COLORS.plum, textAlign: 'center' },
  sub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
  socialBox: { gap: 10 },
  fbDisabled: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    opacity: 0.7,
  },
  fbText: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.textMuted },
  tabs: {
    flexDirection: 'row',
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderRadius: RADIUS.pill,
    padding: 4,
  },
  tabBtn: { flex: 1, minHeight: 42, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: STOREFRONT_COLORS.plum },
  tabText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tabTextActive: { color: '#FFFFFF' },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 12,
  },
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
