import Constants from 'expo-constants';
import { createMobileApiClient, createStorefrontSdk, DEFAULT_API_BASE, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { storeTokenStorage } from './storage';

const apiUrl =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
  process.env.EXPO_PUBLIC_API_URL ||
  DEFAULT_API_BASE;

let unauthorizedHandler: (() => void) | null = null;
export function registerStoreUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export const storeHttpClient = createMobileApiClient({
  baseURL: apiUrl,
  app: 'store',
  storage: storeTokenStorage,
  onUnauthorized: () => unauthorizedHandler?.(),
});

export const storefrontApi = createStorefrontSdk(storeHttpClient);

/** Upload customer profile photo to Cloudinary via POST /api/upload/profile-photo */
export async function uploadCustomerProfilePhoto(uri: string): Promise<string> {
  const form = new FormData();
  const filename = uri.split('/').pop()?.split('?')[0] || `avatar_${Date.now()}.jpg`;
  const ext = filename.split('.').pop()?.toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  form.append('photo', { uri, name: filename, type: mime } as unknown as Blob);
  const res = await storeHttpClient.post('/upload/profile-photo', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  });
  return normalizeMediaUrl(String(res.data?.url || res.data?.secureUrl || ''));
}

/** Remove customer profile photo cleanly */
export async function removeCustomerProfilePhoto(): Promise<void> {
  await storeHttpClient.put('/profile', { profileImage: null });
}
