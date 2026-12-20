import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import type { TokenStorageAdapter } from '@bloomingbuy/shared-core';
import type { OtaDriver } from '@bloomingbuy/design-system';

const KEYS = {
  access: 'bb_admin_access_token',
  refresh: 'bb_admin_refresh_token',
  deviceId: 'bb_admin_device_id',
  theme: 'bb_admin_theme',
  biometric: 'bb_admin_biometric_lock',
};

export const adminTokenStorage: TokenStorageAdapter = {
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
    const generated = `bb_adm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    await SecureStore.setItemAsync(KEYS.deviceId, generated).catch(() => {});
    return generated;
  },
};

export async function readAdminPrefs(): Promise<{ theme: 'light' | 'dark'; biometricEnabled: boolean }> {
  const [themeRaw, bioRaw] = await Promise.all([
    SecureStore.getItemAsync(KEYS.theme).catch(() => null),
    SecureStore.getItemAsync(KEYS.biometric).catch(() => null),
  ]);
  return {
    theme: themeRaw === 'dark' ? 'dark' : 'light',
    biometricEnabled: bioRaw === '1',
  };
}

export async function saveAdminTheme(theme: 'light' | 'dark'): Promise<void> {
  await SecureStore.setItemAsync(KEYS.theme, theme).catch(() => {});
}

export async function saveBiometricPref(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(KEYS.biometric, enabled ? '1' : '0').catch(() => {});
}

export const adminOtaDriver: OtaDriver = {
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
