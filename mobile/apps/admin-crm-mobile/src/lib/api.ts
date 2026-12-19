import Constants from 'expo-constants';
import { createAdminSdk, createBloomingApiClient } from '@bloomingbuy/shared-core';
import { adminTokenStorage } from './storage';

const API_BASE =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) || 'https://api.bloomingbuy.shop/api';

let onUnauthorizedCallback: (() => void) | null = null;
export function setAdminUnauthorizedHandler(fn: () => void) {
  onUnauthorizedCallback = fn;
}

export const adminHttp = createBloomingApiClient({
  baseURL: API_BASE,
  storage: adminTokenStorage,
  appVersion: Constants.expoConfig?.version || '1.0.0',
  onUnauthorized: () => {
    onUnauthorizedCallback?.();
  },
});

export const adminSdk = createAdminSdk(adminHttp);

/** Upload a captured photo directly to existing Blooming Buy Cloudinary endpoint (dmtafp1fi). */
export async function uploadAdminMediaPhoto(uri: string, folder = 'bloomingbuy/products'): Promise<string> {
  const form = new FormData();
  const filename = uri.split('/').pop() || `photo_${Date.now()}.jpg`;
  const ext = filename.split('.').pop()?.toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  form.append('file', { uri, name: filename, type: mime } as unknown as Blob);
  form.append('folder', folder);

  const res = await adminHttp.post('/admin/media/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return String(res.data?.url || res.data?.secure_url || res.data?.data?.url || '');
}
