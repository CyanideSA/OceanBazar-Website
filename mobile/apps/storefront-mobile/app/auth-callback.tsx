import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { storeTokenStorage } from '../src/lib/storage';
import { useStoreApp } from '../src/stores/useStoreApp';

const BRAND_LOGO = require('../assets/bloomingbuy-logo.png');

/**
 * Handles Android / iOS deep-link return from Firebase Google Sign-In Handoff:
 *   bloomingbuy://auth-callback?access=...&refresh=...
 * Prevents Expo Router "Unmatched Route / incorrect path" after Google sign-in.
 */
export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ access?: string; refresh?: string; error?: string }>();
  const { setSession, locale } = useStoreApp();
  const isBn = locale === 'bn';
  const [status, setStatus] = useState(isBn ? 'সাইন ইন সম্পন্ন হচ্ছে…' : 'Completing Google Sign-In…');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const access = typeof params.access === 'string' ? params.access.trim() : '';
      const refresh = typeof params.refresh === 'string' ? params.refresh.trim() : '';
      const err = typeof params.error === 'string' ? params.error.trim() : '';

      if (err || !access) {
        if (!cancelled) {
          setStatus(isBn ? 'লগইন বাতিল হয়েছে, ফিরে যাচ্ছি…' : 'Sign-in cancelled, returning…');
          setTimeout(() => router.replace('/auth'), 600);
        }
        return;
      }

      try {
        await storeTokenStorage.setTokens(access, refresh || undefined);
        const meRes = await storefrontApi.me();
        if (!cancelled && meRes?.user) {
          await setSession(meRes.user, access, refresh || undefined);
          router.replace('/(tabs)/account');
          return;
        }
      } catch {
        // Fallback if token was already consumed by AuthScreen WebBrowser handler
        const existingToken = await storeTokenStorage.getAccessToken();
        if (!cancelled && existingToken) {
          router.replace('/(tabs)/account');
          return;
        }
      }

      if (!cancelled) {
        router.replace('/auth');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isBn, params.access, params.error, params.refresh, setSession]);

  return (
    <View style={styles.root}>
      <Image source={BRAND_LOGO} style={{ width: 180, height: 50 }} resizeMode="contain" />
      <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} style={{ marginTop: 18 }} />
      <Text style={styles.text}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: STOREFRONT_COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  text: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
    color: STOREFRONT_COLORS.plum,
  },
});
