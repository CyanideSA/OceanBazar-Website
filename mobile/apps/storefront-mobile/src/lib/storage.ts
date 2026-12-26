import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import type { TokenStorageAdapter } from '@bloomingbuy/shared-core';
import type { OtaDriver } from '@bloomingbuy/design-system';

const KEYS = {
  access: 'bb_store_access_token',
  refresh: 'bb_store_refresh_token',
  deviceId: 'bb_store_device_id',
  locale: 'bb_store_locale',
  cart: 'bb_store_cart_v1',
  compare: 'bb_store_compare_v1',
  recentlyViewed: 'bb_store_recent_viewed_v1',
  recentSearches: 'bb_store_recent_searches_v1',
  pushEnabled: 'bb_store_push_enabled_v1',
};

export const storeTokenStorage: TokenStorageAdapter = {
  getAccessToken: () => SecureStore.getItemAsync(KEYS.access).catch(() => null),
  getRefreshToken: () => SecureStore.getItemAsync(KEYS.refresh).catch(() => null),
  setTokens: async (access, refresh) => {
    await SecureStore.setItemAsync(KEYS.access, access);
    if (refresh) await SecureStore.setItemAsync(KEYS.refresh, refresh);
  },
  clearTokens: async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(KEYS.access).catch(() => {}),
      SecureStore.deleteItemAsync(KEYS.refresh).catch(() => {}),
    ]);
  },
  getDeviceId: async () => {
    const existing = await SecureStore.getItemAsync(KEYS.deviceId).catch(() => null);
    if (existing) return existing;
    const generated = `bb_and_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    await SecureStore.setItemAsync(KEYS.deviceId, generated).catch(() => {});
    return generated;
  },
};

export async function readSavedLocale(): Promise<'en' | 'bn' | null> {
  const val = await SecureStore.getItemAsync(KEYS.locale).catch(() => null);
  return val === 'bn' || val === 'en' ? val : null;
}

export async function persistLocale(locale: 'en' | 'bn'): Promise<void> {
  await SecureStore.setItemAsync(KEYS.locale, locale).catch(() => {});
}

export async function readJsonKey<T>(key: keyof typeof KEYS, fallback: T): Promise<T> {
  try {
    const raw = await SecureStore.getItemAsync(KEYS[key]);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonKey(key: keyof typeof KEYS, value: unknown): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length < 1900) {
      await SecureStore.setItemAsync(KEYS[key], serialized);
    }
  } catch {
    /* non-fatal */
  }
}

export const storeOtaDriver: OtaDriver = {
  checkForUpdate: async () => {
    if (__DEV__) return { isAvailable: false };
    const res = await Updates.checkForUpdateAsync();
    return { isAvailable: Boolean(res.isAvailable) };
  },
  fetchUpdate: async () => {
    await Updates.fetchUpdateAsync();
  },
  reloadApp: async () => {
    await Updates.reloadAsync();
  },
  getCurrentOtaVersion: () => {
    const manifest = Updates.manifest as Record<string, any> | null | undefined;
    return manifest?.metadata?.otaVersion || manifest?.extra?.otaVersion || null;
  },
};
