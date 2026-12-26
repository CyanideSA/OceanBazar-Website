import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Blooming Buy',
  slug: 'blooming-buy-store',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'bloomingbuy',
  userInterfaceStyle: 'light', // Storefront is Warm Ivory LIGHT THEME ONLY
  backgroundColor: '#FAF8F4',
  icon: './assets/icon.png',
  splash: {
    image: './assets/splash-icon.png',
    backgroundColor: '#FAF8F4',
    resizeMode: 'contain',
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: {
    enabled: true,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
    url: 'https://api.bloomingbuy.shop/api/mobile/updates/manifest?app=store',
  },
  android: {
    package: 'com.bloomingbuy.store',
    versionCode: 1,
    googleServicesFile: './google-services.json',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#FAF8F4',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          { scheme: 'https', host: 'bloomingbuy.shop', pathPrefix: '/en' },
          { scheme: 'https', host: 'bloomingbuy.shop', pathPrefix: '/bn' },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  ios: {
    bundleIdentifier: 'com.bloomingbuy.store',
    buildNumber: '1',
    supportsTablet: false,
    usesAppleSignIn: true,
    associatedDomains: ['applinks:bloomingbuy.shop'],
    infoPlist: {
      UIUserInterfaceStyle: 'Light',
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    'expo-video',
    'expo-notifications',
    'expo-web-browser',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#FAF8F4',
      },
    ],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://api.bloomingbuy.shop/api',
    webUrl: 'https://bloomingbuy.shop',
    firebaseProjectId: 'bloomingbuybd',
    ga4MeasurementId: 'G-K5R5FBQYKP',
  },
};

export default config;
