import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Lock, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { adminSdk } from '../src/lib/api';
import { adminTokenStorage } from '../src/lib/storage';
import { useAdminApp } from '../src/stores/useAdminApp';

const LOGIN_BG = require('../assets/login-bg.jpg');
const BRAND_LOGO = require('../assets/bloomingbuy-logo.png');

export default function AdminLoginScreen() {
  const router = useRouter();
  const setAdmin = useAdminApp((s) => s.setAdmin);

  const [step, setStep] = useState<'credentials' | 'totp'>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tempToken, setTempToken] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setError('');
    if (!username.trim() || !password) {
      setError('Enter your admin username and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await adminSdk.login(username.trim(), password);
      if (res.requires2fa || res.tempToken) {
        setTempToken(res.tempToken);
        setStep('totp');
        return;
      }
      const token = res.token || res.accessToken || res.access;
      if (token) {
        await adminTokenStorage.setTokens(token, res.refreshToken);
        const meRes = await adminSdk.me();
        setAdmin(meRes?.admin || res.admin || { id: 1, name: username, username, email: '', role: 'ADMIN' });
        router.replace('/(tabs)');
      } else {
        setError('Unexpected response from server.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async () => {
    setError('');
    if (otp.trim().length < 6) {
      setError('Enter the 6-digit authenticator code.');
      return;
    }
    setLoading(true);
    try {
      const res = await adminSdk.login2fa(tempToken, otp.trim());
      const token = res.token || res.accessToken || res.access;
      if (!token) throw new Error('2FA verification failed');
      await adminTokenStorage.setTokens(token, res.refreshToken);
      const meRes = await adminSdk.me();
      setAdmin(meRes?.admin || res.admin || { id: 1, name: username, username, email: '', role: 'ADMIN' });
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Invalid 2FA code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ImageBackground source={LOGIN_BG} style={styles.root} resizeMode="cover">
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.heroBanner}>
            <BadgePill label="PRIVATE STAFF ACCESS ONLY" tone="gold" />
            <View style={styles.logoPill}>
              <Image source={BRAND_LOGO} style={styles.logo} resizeMode="contain" />
            </View>
            <Text style={styles.brandSub}>ADMIN CRM · COMMAND CENTER</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              {step === 'credentials' ? (
                <Lock size={22} color="#4B004B" />
              ) : (
                <ShieldCheck size={22} color="#4B004B" />
              )}
              <Text style={styles.cardTitle}>
                {step === 'credentials' ? 'Staff Sign In' : 'Two-Factor Verification'}
              </Text>
            </View>

            <Text style={styles.cardDesc}>
              {step === 'credentials'
                ? 'Authorized Blooming Buy administrators only. Public customer accounts cannot access this application.'
                : 'Enter the 6-digit TOTP code from your authenticator app to unlock Admin CRM.'}
            </Text>

            {error ? (
              <View style={styles.errorBox}>
                <ShieldAlert size={16} color="#B42318" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {step === 'credentials' ? (
              <>
                <Text style={styles.label}>Username or Email</Text>
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="admin"
                  placeholderTextColor="#9A8DA0"
                  style={styles.input}
                />

                <Text style={styles.label}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="••••••••••••"
                  placeholderTextColor="#9A8DA0"
                  style={styles.input}
                />

                <LuxuryButton
                  label="Continue Securely"
                  onPress={handleLogin}
                  loading={loading}
                  style={{ marginTop: 10 }}
                />
              </>
            ) : (
              <>
                <Text style={styles.label}>6-Digit Authenticator Code</Text>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="000000"
                  placeholderTextColor="#9A8DA0"
                  style={[styles.input, styles.otpInput]}
                />
                <LuxuryButton
                  label="Verify & Unlock CRM"
                  onPress={handleVerify2fa}
                  loading={loading}
                  style={{ marginTop: 10 }}
                />
                <LuxuryButton
                  label="Back to Credentials"
                  variant="outline"
                  onPress={() => {
                    setStep('credentials');
                    setOtp('');
                    setError('');
                  }}
                />
              </>
            )}
          </View>

          <Text style={styles.footerNote}>
            Protected by TOTP 2FA · Strict RBAC Permissions · Brevo Audit Alerts
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#240826' },
  overlay: { flex: 1, backgroundColor: 'rgba(22, 6, 26, 0.38)' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 20 },
  heroBanner: { alignItems: 'center', gap: 10 },
  logoPill: {
    backgroundColor: 'rgba(250, 248, 244, 0.96)',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: '#C9A86A',
  },
  logo: { width: 175, height: 52 },
  brandSub: { fontSize: 12, color: '#F2E4C6', fontWeight: '800', letterSpacing: 1.8 },
  card: {
    backgroundColor: '#FAF8F4',
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: '#C9A86A',
    padding: 22,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 20, fontWeight: '800', color: '#4B004B' },
  cardDesc: { fontSize: 13, color: '#524457', lineHeight: 19, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: '#4B004B', marginTop: 4 },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#D6C6DC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#1F1621',
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 8,
    fontWeight: '800',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE4E2',
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  errorText: { color: '#B42318', fontSize: 12, fontWeight: '600', flex: 1 },
  footerNote: { textAlign: 'center', color: '#F2E4C6', fontSize: 11, fontWeight: '600' },
});
