import React, { useEffect } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Fingerprint, ShieldCheck } from 'lucide-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MandatoryUpdateGate } from '@bloomingbuy/design-system';
import { useAdminApp } from '../src/stores/useAdminApp';
import { adminSdk, setAdminUnauthorizedHandler } from '../src/lib/api';
import { adminOtaDriver } from '../src/lib/storage';
import { useAdminPalette } from '../src/lib/theme';

const BRAND_LOGO = require('../assets/bloomingbuy-logo.png');

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: 1 },
  },
});

function AdminGate() {
  const segments = useSegments();
  const hydrated = useAdminApp((s) => s.hydrated);
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const biometricEnabled = useAdminApp((s) => s.biometricEnabled);
  const biometricUnlocked = useAdminApp((s) => s.biometricUnlocked);
  const setBiometricUnlocked = useAdminApp((s) => s.setBiometricUnlocked);
  const hydrate = useAdminApp((s) => s.hydrate);
  const logout = useAdminApp((s) => s.logout);
  const palette = useAdminPalette(theme);

  useEffect(() => {
    setAdminUnauthorizedHandler(() => {
      void logout();
    });
    void hydrate();
  }, [hydrate, logout]);

  const promptBiometric = async () => {
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) {
        setBiometricUnlocked(true);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Blooming Buy Admin CRM',
        fallbackLabel: 'Use Passcode',
      });
      if (res.success) setBiometricUnlocked(true);
    } catch {
      setBiometricUnlocked(true);
    }
  };

  useEffect(() => {
    if (hydrated && admin && biometricEnabled && !biometricUnlocked) {
      void promptBiometric();
    }
  }, [hydrated, admin, biometricEnabled, biometricUnlocked]);

  useEffect(() => {
    if (!hydrated || !admin) return;
    (async () => {
      try {
        const perm = await Notifications.getPermissionsAsync();
        let status = perm.status;
        if (status !== 'granted') {
          const req = await Notifications.requestPermissionsAsync();
          status = req.status;
        }
        if (status === 'granted') {
          const dev = await Notifications.getDevicePushTokenAsync().catch(() => null);
          const fcmToken = typeof dev?.data === 'string' ? dev.data : '';
          if (fcmToken) {
            await adminSdk.registerPushToken({
              fcmToken,
              platform: Platform.OS === 'ios' ? 'ios' : 'android',
              appVersion: Constants.expoConfig?.version || '1.0.0',
            }).catch(() => {});
          }
        }
      } catch { /* non-fatal on emulator without Play Services */ }
    })();
  }, [hydrated, admin]);

  if (!hydrated) {
    return (
      <View style={[styles.center, { backgroundColor: '#FAF8F4' }]}>
        <Image source={BRAND_LOGO} style={{ width: 190, height: 56, marginBottom: 16 }} resizeMode="contain" />
        <ActivityIndicator size="large" color="#4B004B" />
        <Text style={[styles.loadingText, { color: '#4B004B', fontWeight: '700' }]}>
          Securing Admin CRM Session…
        </Text>
      </View>
    );
  }

  const onLoginScreen = segments[0] === 'login';
  if (!admin && !onLoginScreen) {
    return <Redirect href="/login" />;
  }
  if (admin && onLoginScreen) {
    return <Redirect href="/(tabs)" />;
  }

  if (admin && biometricEnabled && !biometricUnlocked) {
    return (
      <View style={[styles.center, { backgroundColor: palette.canvas, padding: 28 }]}>
        <ShieldCheck size={48} color={palette.plum} />
        <Text style={[styles.lockTitle, { color: palette.textPrimary }]}>Admin CRM Locked</Text>
        <Text style={[styles.lockSub, { color: palette.textSecondary }]}>
          Authenticate with Face ID or Fingerprint to access {admin.username}.
        </Text>
        <Pressable
          onPress={promptBiometric}
          style={[styles.unlockBtn, { backgroundColor: palette.plumButton }]}
        >
          <Fingerprint size={20} color="#FFFFFF" />
          <Text style={styles.unlockBtnText}>Unlock Now</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="product-editor" options={{ presentation: 'card' }} />
        <Stack.Screen name="module/[key]" options={{ presentation: 'card' }} />
      </Stack>
      <MandatoryUpdateGate
        appName="Blooming Buy Admin CRM"
        currentVersion={Constants.expoConfig?.version || '1.0.0'}
        otaDriver={adminOtaDriver}
        fetchRelease={async () => {
          const b = await adminSdk.bootstrap();
          return b?.admin || b?.releases?.admin || null;
        }}
      />
    </>
  );
}

export default function AdminRootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AdminGate />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 13, fontWeight: '600' },
  lockTitle: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  lockSub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 10,
  },
  unlockBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
