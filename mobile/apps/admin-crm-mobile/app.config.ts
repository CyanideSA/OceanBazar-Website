import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Blooming Buy Admin',
  slug: 'blooming-buy-admin-crm',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'bloomingbuy-admin',
  userInterfaceStyle: 'automatic', // Admin CRM supports both Light & Dark themes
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
    url: 'https://api.bloomingbuy.shop/api/mobile/updates/manifest?app=admin',
  },
  android: {
    package: 'com.bloomingbuy.admin',
    versionCode: 1,
    googleServicesFile: './google-services.json',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#4B004B',
    },
    permissions: ['CAMERA', 'USE_BIOMETRIC', 'USE_FINGERPRINT'],
  },
  ios: {
    bundleIdentifier: 'com.bloomingbuy.admin',
    buildNumber: '1',
    supportsTablet: true,
    infoPlist: {
      NSCameraUsageDescription: 'Scan product barcodes and capture product photos for Blooming Buy Admin CRM.',
      NSPhotoLibraryUsageDescription: 'Upload product photos directly to Blooming Buy Cloudinary media library.',
      NSFaceIDUsageDescription: 'Protect Blooming Buy Admin CRM with Face ID / Touch ID.',
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    'expo-notifications',
    'expo-local-authentication',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 240,
        resizeMode: 'contain',
        backgroundColor: '#FAF8F4',
      },
    ],
    ['expo-camera', { cameraPermission: 'Allow Blooming Buy Admin to scan SKU barcodes and take product photos.' }],
    ['expo-image-picker', { photosPermission: 'Allow Blooming Buy Admin to select product images.' }],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://api.bloomingbuy.shop/api',
    adminWebUrl: 'https://admin.bloomingbuy.shop',
    storefrontUrl: 'https://bloomingbuy.shop',
    distribution: 'private-invite-only',
  },
};

export default config;
