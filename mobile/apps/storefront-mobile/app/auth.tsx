import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Gift, ShieldCheck } from 'lucide-react-native';
import { normalizeBdPhone } from '@bloomingbuy/shared-core';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { storeTokenStorage } from '../src/lib/storage';
import { useStoreApp } from '../src/stores/useStoreApp';

WebBrowser.maybeCompleteAuthSession();

const BRAND_LOGO = require('../assets/bloomingbuy-logo.png');

function extractQueryParam(url: string, key: string): string | null {
  try {
    const qIdx = url.indexOf('?');
    if (qIdx === -1) return null;
    const params = new URLSearchParams(url.slice(qIdx + 1));
    return params.get(key);
  } catch {
    return null;
  }
}

export default function AuthScreen() {
  const { locale, setSession } = useStoreApp();
  const isBn = locale === 'bn';

  const [mode, setMode] = useState<'login' | 'otp' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [refStatus, setRefStatus] = useState<{ state: 'idle' | 'valid' | 'invalid'; referrerName?: string; bonus?: number }>({ state: 'idle' });
  const [otpTarget, setOtpTarget] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [notice, setNotice] = useState('');

  const storeOrigin = (
    (Constants.expoConfig?.extra?.storeUrl as string | undefined) || 'https://bloomingbuy.shop'
  ).replace(/\/$/, '');

  const normalizeIdentifier = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return trimmed.includes('@') ? trimmed.toLowerCase() : normalizeBdPhone(trimmed);
  };

  React.useEffect(() => {
    const clean = referralCode.trim().toUpperCase();
    if (clean.length < 3) {
      setRefStatus({ state: 'idle' });
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await storefrontApi.validateReferral(clean);
        if (cancelled) return;
        if (res?.valid) {
          setRefStatus({ state: 'valid', referrerName: res.referrerName, bonus: res.welcomeBonusPoints ?? 100 });
        } else {
          setRefStatus({ state: 'invalid' });
        }
      } catch {
        if (!cancelled) setRefStatus({ state: 'idle' });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [referralCode]);

  /** 100% Live Google Sign-In via Firebase bloomingbuybd Handoff + Chrome Custom Tab */
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setNotice('');
    try {
      const redirectUri = 'bloomingbuy://auth-callback';
      const handoffUrl = `${storeOrigin}/api/auth/google-handoff?from=mobile&locale=${locale}&next=${encodeURIComponent(redirectUri)}`;
      const res = await WebBrowser.openAuthSessionAsync(handoffUrl, redirectUri);
      if (res.type === 'success' && res.url) {
        const access = extractQueryParam(res.url, 'access');
        const refresh = extractQueryParam(res.url, 'refresh');
        if (access) {
          await storeTokenStorage.setTokens(access, refresh || undefined);
          const cleanRef = referralCode.trim().toUpperCase();
          if (cleanRef) {
            await storefrontApi.referralClaim(cleanRef).catch(() => {});
          }
          const meRes = await storefrontApi.me();
          if (meRes?.user) {
            await setSession(meRes.user, access, refresh);
            router.back();
            return;
          }
        }
        const errCode = extractQueryParam(res.url, 'error');
        if (errCode) {
          Alert.alert('Google Sign-In', isBn ? 'সাইন ইন বাতিল হয়েছে।' : 'Google sign-in was cancelled.');
        }
      }
    } catch (err: any) {
      Alert.alert('Google Sign-In Failed', err?.message || 'Could not complete Google sign-in.');
    } finally {
      setGoogleLoading(false);
    }
  };

  /** Password Sign-In (handles new-device HTTP 202 requiresEmailOtp automatically!) */
  const handlePasswordLogin = async () => {
    const norm = normalizeIdentifier(identifier);
    if (!norm || !password) {
      Alert.alert(isBn ? 'তথ্য দিন' : 'Missing Details', isBn ? 'ইমেইল/ফোন ও পাসওয়ার্ড দিন।' : 'Enter your email/phone and password.');
      return;
    }
    setLoading(true);
    setNotice('');
    try {
      const res = await storefrontApi.loginPassword(norm, password);
      if (res?.requiresEmailOtp) {
        const targetEmail = res.verificationTarget || norm;
        setOtpTarget(targetEmail);
        setIdentifier(targetEmail);
        setOtpSent(true);
        setMode('otp');
        setNotice(
          isBn
            ? `নিরাপত্তার জন্য ${targetEmail}-এ ৬ সংখ্যার ভেরিফিকেশন কোড পাঠানো হয়েছে।`
            : `For security on a new device, a 6-digit verification code was sent to ${targetEmail}.`
        );
        return;
      }
      if (res?.access && res?.user) {
        await setSession(res.user, res.access, res.refreshToken || res.refresh);
        router.back();
        return;
      }
      Alert.alert('Sign In', 'Unexpected server response. Please try OTP sign-in.');
    } catch (err: any) {
      Alert.alert('Sign In Failed', err?.response?.data?.error || err?.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  /** Send Login OTP (uses type: 'login' — exact backend contract) */
  const handleSendOtp = async () => {
    const norm = normalizeIdentifier(identifier);
    if (!norm) {
      Alert.alert('Enter Email or Phone', isBn ? 'ইমেইল বা মোবাইল নম্বর দিন।' : 'Please enter your email or phone number.');
      return;
    }
    setLoading(true);
    setNotice('');
    try {
      await storefrontApi.sendOtp(norm, 'login');
      setOtpTarget(norm);
      setOtpSent(true);
      setNotice(
        isBn
          ? `${norm}-এ ৬ সংখ্যার OTP পাঠানো হয়েছে। ইনবক্স/স্প্যাম চেক করুন।`
          : `A 6-digit code was sent to ${norm}. Check your inbox or SMS.`
      );
    } catch (err: any) {
      Alert.alert('OTP Error', err?.response?.data?.error || err?.message || 'Could not send OTP.');
    } finally {
      setLoading(false);
    }
  };

  /** Verify Login OTP */
  const handleVerifyOtp = async () => {
    const target = otpTarget || normalizeIdentifier(identifier);
    if (!target || otp.trim().length < 4) {
      Alert.alert('Enter OTP', isBn ? 'সঠিক OTP কোড দিন।' : 'Enter the 6-digit OTP code.');
      return;
    }
    setLoading(true);
    try {
      const cleanRef = referralCode.trim().toUpperCase();
      const res = await storefrontApi.verifyOtp(target, otp.trim(), 'login', cleanRef || undefined);
      if (res?.access && res?.user) {
        await setSession(res.user, res.access, res.refreshToken || res.refresh);
        router.back();
        return;
      }
      Alert.alert('Verification Failed', 'Could not create session.');
    } catch (err: any) {
      Alert.alert('Invalid OTP', err?.response?.data?.error || err?.message || 'Code is invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  /** Create New Customer Account */
  const handleRegister = async () => {
    if (!name.trim() || (!email.trim() && !phone.trim()) || password.length < 6) {
      Alert.alert(
        isBn ? 'তথ্য অসম্পূর্ণ' : 'Incomplete Details',
        isBn
          ? 'নাম, ইমেইল বা ফোন নম্বর এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
          : 'Enter your name, email or phone, and a password of at least 6 characters.'
      );
      return;
    }
    setLoading(true);
    try {
      const cleanRef = referralCode.trim().toUpperCase();
      const res = await storefrontApi.register({
        name: name.trim(),
        ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        ...(phone.trim() ? { phone: normalizeBdPhone(phone) } : {}),
        password,
        ...(cleanRef ? { referralCode: cleanRef } : {}),
      });
      if (res?.access && res?.user) {
        await setSession(res.user, res.access, res.refreshToken || res.refresh);
        if (cleanRef && !res?.referralApplied?.applied) {
          await storefrontApi.referralClaim(cleanRef).catch(() => {});
        }
        Alert.alert(
          isBn ? 'স্বাগতম!' : 'Welcome to Blooming Buy!',
          cleanRef && refStatus.state === 'valid'
            ? isBn
              ? `আপনার অ্যাকাউন্ট তৈরি হয়েছে এবং রেফারেল বোনাস (+${refStatus.bonus ?? 100} ব্লুম পয়েন্ট) যুক্ত হয়েছে!`
              : `Your account is ready and your +${refStatus.bonus ?? 100} Bloom Points referral bonus has been credited!`
            : isBn
              ? 'আপনার অ্যাকাউন্ট তৈরি হয়েছে এবং ব্লুম পয়েন্ট চালু হয়েছে।'
              : 'Your account is ready and Bloom Points are active.',
        );
        router.back();
        return;
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.errors?.[0]?.msg ||
        err?.message ||
        'Registration failed.';
      Alert.alert('Registration Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  /** Forgot Password Flow */
  const handleSendResetOtp = async () => {
    const norm = normalizeIdentifier(identifier);
    if (!norm) return;
    setLoading(true);
    try {
      await storefrontApi.forgotPassword(norm);
      setOtpTarget(norm);
      setOtpSent(true);
      setNotice(isBn ? `${norm}-এ রিসেট কোড পাঠানো হয়েছে।` : `Reset OTP sent to ${norm}.`);
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!otp.trim() || newPassword.length < 6) {
      Alert.alert('Check Details', 'Enter the OTP and a new password (min 6 chars).');
      return;
    }
    setLoading(true);
    try {
      await storefrontApi.resetPassword(otpTarget || normalizeIdentifier(identifier), otp.trim(), newPassword);
      Alert.alert('Password Updated', isBn ? 'নতুন পাসওয়ার্ড দিয়ে সাইন ইন করুন।' : 'Sign in with your new password.');
      setMode('login');
      setOtpSent(false);
      setOtp('');
      setPassword(newPassword);
    } catch (err: any) {
      Alert.alert('Reset Failed', err?.response?.data?.error || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <Image source={BRAND_LOGO} style={styles.logo} resizeMode="contain" />
            <Text style={styles.sub}>
              {isBn
                ? 'ব্লুম পয়েন্ট, সেভড ঠিকানা, অর্ডার ট্র্যাকিং ও ভেরিফায়েড হোলসেল সুবিধা পান।'
                : 'Earn Bloom Points, save addresses, track orders, and unlock verified Wholesale pricing.'}
            </Text>
          </View>

          {/* Benefits Strip */}
          <View style={styles.perkRow}>
            <Gift size={16} color={STOREFRONT_COLORS.goldInk} />
            <Text style={styles.perkText}>
              {isBn
                ? 'মেম্বার সুবিধা: প্রতি অর্ডারে ব্লুম পয়েন্ট + আগের গেস্ট অর্ডার অটো-লিঙ্ক!'
                : 'Member Perk: Earn Bloom Points on every order + past guest orders auto-link by email!'}
            </Text>
          </View>

          {/* Google Sign-In (Live Firebase Handoff) + Facebook Coming Soon */}
          <View style={styles.socialBox}>
            <LuxuryButton
              label={isBn ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}
              variant="plum"
              loading={googleLoading}
              onPress={handleGoogleSignIn}
              locale={locale}
            />
            <View style={styles.fbDisabled}>
              <Text style={styles.fbText}>Facebook</Text>
              <BadgePill label={isBn ? 'শীঘ্রই আসছে' : 'Coming Soon'} tone="neutral" />
            </View>
          </View>

          {/* Mode Tabs: Sign In | OTP | Create Account */}
          <View style={styles.tabs}>
            {(
              [
                ['login', isBn ? 'পাসওয়ার্ড' : 'Sign In'],
                ['otp', isBn ? 'OTP লগইন' : 'Email/Phone OTP'],
                ['register', isBn ? 'নতুন অ্যাকাউন্ট' : 'Create Account'],
              ] as const
            ).map(([k, lbl]) => (
              <Pressable
                key={k}
                onPress={() => {
                  setMode(k);
                  setNotice('');
                  if (k !== 'otp') setOtpSent(false);
                }}
                style={[styles.tabBtn, mode === k && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === k && styles.tabTextActive]} numberOfLines={1}>
                  {lbl}
                </Text>
              </Pressable>
            ))}
          </View>

          {notice ? (
            <View style={styles.noticeBox}>
              <ShieldCheck size={16} color={STOREFRONT_COLORS.success} />
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            {mode === 'login' && (
              <>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder={isBn ? 'ইমেইল অথবা 01XXXXXXXXX' : 'Email or 01XXXXXXXXX'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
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
                <Pressable
                  onPress={() => {
                    setMode('forgot');
                    setOtpSent(false);
                    setNotice('');
                  }}
                  style={styles.linkBtn}
                >
                  <Text style={styles.linkText}>
                    {isBn ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                  </Text>
                </Pressable>
              </>
            )}

            {mode === 'otp' && (
              <>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder={isBn ? 'ইমেইল অথবা 01XXXXXXXXX' : 'Email or 01XXXXXXXXX'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                {otpSent ? (
                  <>
                    <TextInput
                      value={otp}
                      onChangeText={setOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder={isBn ? '৬ সংখ্যার OTP কোড' : '6-digit OTP code'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={[styles.input, styles.otpInput]}
                    />
                    <LuxuryButton
                      label={isBn ? 'OTP যাচাই ও লগইন' : 'Verify & Sign In'}
                      loading={loading}
                      onPress={handleVerifyOtp}
                      locale={locale}
                    />
                    <Pressable onPress={handleSendOtp} style={styles.linkBtn}>
                      <Text style={styles.linkText}>{isBn ? 'আবার OTP পাঠান' : 'Resend OTP'}</Text>
                    </Pressable>
                  </>
                ) : (
                  <LuxuryButton
                    label={isBn ? '৬ সংখ্যার OTP পাঠান' : 'Send 6-Digit OTP'}
                    loading={loading}
                    onPress={handleSendOtp}
                    locale={locale}
                  />
                )}
              </>
            )}

            {mode === 'register' && (
              <>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder={isBn ? 'আপনার পূর্ণ নাম *' : 'Full Name *'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder={isBn ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder={isBn ? 'মোবাইল নম্বর (01XXXXXXXXX)' : 'Mobile Phone (01XXXXXXXXX)'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder={isBn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *' : 'Password (min 6 characters) *'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                <View style={{ gap: 4 }}>
                  <TextInput
                    value={referralCode}
                    onChangeText={(v) => setReferralCode(v.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12))}
                    autoCapitalize="characters"
                    placeholder={isBn ? 'রেফারেল কোড (ঐচ্ছিক — বোনাস পয়েন্ট পান)' : 'Referral Code (Optional — earn bonus Bloom Points)'}
                    placeholderTextColor={STOREFRONT_COLORS.textMuted}
                    style={[
                      styles.input,
                      refStatus.state === 'valid' && { borderColor: STOREFRONT_COLORS.success, backgroundColor: STOREFRONT_COLORS.successBg },
                    ]}
                  />
                  {refStatus.state === 'valid' ? (
                    <Text style={{ fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.success }}>
                      {isBn
                        ? `✓ ${refStatus.referrerName || 'সদস্যের'} রেফারেল গৃহীত — +${refStatus.bonus ?? 100} বোনাস ব্লুম পয়েন্ট!`
                        : `✓ Referred by ${refStatus.referrerName || 'a member'} — +${refStatus.bonus ?? 100} bonus Bloom Points!`}
                    </Text>
                  ) : refStatus.state === 'invalid' ? (
                    <Text style={{ fontSize: 11.5, color: STOREFRONT_COLORS.goldInk }}>
                      {isBn ? 'কোডটি পাওয়া যায়নি (ঐচ্ছিক, খালি রেখেও অ্যাকাউন্ট তৈরি করতে পারেন)।' : 'Code not found (optional — you can still create your account).'}
                    </Text>
                  ) : null}
                </View>
                <LuxuryButton
                  label={isBn ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create Blooming Buy Account'}
                  loading={loading}
                  onPress={handleRegister}
                  locale={locale}
                />
              </>
            )}

            {mode === 'forgot' && (
              <>
                <Text style={styles.forgotHeading}>
                  {isBn ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Your Password'}
                </Text>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  placeholder={isBn ? 'আপনার ইমেইল অথবা ফোন' : 'Your account email or phone'}
                  placeholderTextColor={STOREFRONT_COLORS.textMuted}
                  style={styles.input}
                />
                {otpSent ? (
                  <>
                    <TextInput
                      value={otp}
                      onChangeText={setOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder={isBn ? '৬ সংখ্যার রিসেট OTP' : '6-digit Reset OTP'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={[styles.input, styles.otpInput]}
                    />
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                      placeholder={isBn ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                      placeholderTextColor={STOREFRONT_COLORS.textMuted}
                      style={styles.input}
                    />
                    <LuxuryButton
                      label={isBn ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Update Password'}
                      loading={loading}
                      onPress={handleResetPassword}
                      locale={locale}
                    />
                  </>
                ) : (
                  <LuxuryButton
                    label={isBn ? 'রিসেট কোড পাঠান' : 'Send Reset OTP'}
                    loading={loading}
                    onPress={handleSendResetOtp}
                    locale={locale}
                  />
                )}
                <Pressable onPress={() => setMode('login')} style={styles.linkBtn}>
                  <Text style={styles.linkText}>{isBn ? 'সাইন ইন-এ ফিরে যান' : 'Back to Sign In'}</Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },
  brandBlock: { alignItems: 'center', gap: 6 },
  logo: { width: 195, height: 64 },
  sub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  perkText: { flex: 1, fontSize: 12, fontWeight: '600', color: STOREFRONT_COLORS.plum, lineHeight: 18 },
  socialBox: { gap: 10 },
  fbDisabled: {
    minHeight: 46,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    opacity: 0.72,
  },
  fbText: { fontSize: 14, fontWeight: '700', color: STOREFRONT_COLORS.textMuted },
  tabs: {
    flexDirection: 'row',
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: 4,
  },
  tabBtn: { flex: 1, minHeight: 42, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tabActive: { backgroundColor: STOREFRONT_COLORS.plum },
  tabText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  tabTextActive: { color: '#FFFFFF' },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: STOREFRONT_COLORS.successBg,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  noticeText: { flex: 1, fontSize: 12.5, color: STOREFRONT_COLORS.success, fontWeight: '600', lineHeight: 18 },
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
  otpInput: {
    textAlign: 'center',
    fontSize: 22,
    letterSpacing: 8,
    fontWeight: '800',
  },
  linkBtn: { alignItems: 'center', paddingVertical: 6 },
  linkText: { fontSize: 13, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  forgotHeading: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
});
