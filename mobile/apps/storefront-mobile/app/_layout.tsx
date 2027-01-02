import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Poppins_400Regular, Poppins_600SemiBold } from '@expo-google-fonts/poppins';
import { HindSiliguri_400Regular, HindSiliguri_700Bold } from '@expo-google-fonts/hind-siliguri';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { MandatoryUpdateGate, STOREFRONT_COLORS } from '@bloomingbuy/design-system';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
import { registerStoreUnauthorizedHandler, storefrontApi } from '../src/lib/api';
import { readSavedLocale, storeOtaDriver, storeTokenStorage } from '../src/lib/storage';
import { useStoreApp } from '../src/stores/useStoreApp';
import { LanguageWelcomeModal } from '../src/components/LanguageWelcomeModal';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 45_000, retry: 1 },
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_700Bold,
    Poppins_400Regular,
    Poppins_600SemiBold,
    HindSiliguri_400Regular,
    HindSiliguri_700Bold,
  });
  const fontsReady = fontsLoaded || Boolean(fontError);

  const { locale, setLocale, setBootstrap, setSession, clearSession, hydrateLocalPrefs } = useStoreApp();

  useEffect(() => {
    registerStoreUnauthorizedHandler(() => {
      void clearSession();
    });

    (async () => {
      await hydrateLocalPrefs();
      const savedLang = await readSavedLocale();
      if (savedLang) setLocale(savedLang, true);

      try {
        const boot = await storefrontApi.bootstrap();
        setBootstrap(boot);
      } catch { /* non-fatal offline fallback */ }

      const token = await storeTokenStorage.getAccessToken();
      if (token) {
        try {
          const meRes = await storefrontApi.me();
          if (meRes?.user) {
            const refresh = await storeTokenStorage.getRefreshToken?.();
            await setSession(meRes.user, token, refresh);
            // Register device push token silently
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
                  await storefrontApi.registerPushToken({
                    fcmToken,
                    platform: Platform.OS === 'ios' ? 'ios' : 'android',
                    locale: savedLang || 'en',
                    appVersion: Constants.expoConfig?.version || '1.0.0',
                  }).catch(() => {});
                }
              }
            } catch { /* non-fatal on emulator without Play Services */ }
          }
        } catch {
          await clearSession();
        }
      }
    })();
  }, [clearSession, hydrateLocalPrefs, setBootstrap, setLocale, setSession]);

  useEffect(() => {
    if (fontsReady) {
      void SplashScreen.hideAsync();
    }
  }, [fontsReady]);

  if (!fontsReady) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" backgroundColor={STOREFRONT_COLORS.canvas} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: STOREFRONT_COLORS.canvas },
            headerTintColor: STOREFRONT_COLORS.plum,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: STOREFRONT_COLORS.canvas },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="product/[id]" options={{ title: '' }} />
          <Stack.Screen name="blog/[slug]" options={{ title: 'Blooming Blog' }} />
          <Stack.Screen name="checkout" options={{ title: 'Checkout' }} />
          <Stack.Screen name="auth" options={{ title: 'Sign In', presentation: 'modal' }} />
          <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="orders" options={{ title: 'Orders & Tracking' }} />
          <Stack.Screen name="track" options={{ title: 'Track Order' }} />
          <Stack.Screen name="returns" options={{ title: 'Returns & Refunds' }} />
          <Stack.Screen name="rewards" options={{ title: 'Bloom Points & Referral' }} />
          <Stack.Screen name="addresses" options={{ title: 'Saved Addresses' }} />
          <Stack.Screen name="wholesale-apply" options={{ title: 'Wholesale Hub' }} />
          <Stack.Screen name="chat" options={{ title: 'Live Support Chat' }} />
          <Stack.Screen name="compare" options={{ title: 'Compare Products' }} />
          <Stack.Screen name="support" options={{ title: 'Support Center' }} />
          <Stack.Screen name="tickets" options={{ title: 'Support Tickets' }} />
          <Stack.Screen name="why-blooming-buy" options={{ title: 'Why Blooming Buy' }} />
          <Stack.Screen name="contact" options={{ title: 'Contact Us' }} />
          <Stack.Screen name="business-inquiries" options={{ title: 'Business Inquiries' }} />
          <Stack.Screen name="policies" options={{ title: 'Policies & Terms' }} />
          <Stack.Screen name="lp/[slug]" options={{ headerShown: false }} />
          <Stack.Screen name="ads/[slug]" options={{ headerShown: false }} />
        </Stack>
        <LanguageWelcomeModal />
        <MandatoryUpdateGate
          appName="Blooming Buy"
          currentVersion={Constants.expoConfig?.version || '1.0.0'}
          locale={locale}
          otaDriver={storeOtaDriver}
          fetchRelease={async () => {
            const b = await storefrontApi.bootstrap();
            return b?.store || b?.releases?.store || null;
          }}
        />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
