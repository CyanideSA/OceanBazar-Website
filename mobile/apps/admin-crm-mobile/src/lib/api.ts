import Constants from 'expo-constants';
import { createAdminSdk, createMobileApiClient, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminTokenStorage } from './storage';

const API_BASE =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) || 'https://api.bloomingbuy.shop/api';

let onUnauthorizedCallback: (() => void) | null = null;
export function setAdminUnauthorizedHandler(fn: () => void) {
  onUnauthorizedCallback = fn;
}

export const adminHttp = createMobileApiClient({
  baseURL: API_BASE,
  app: 'admin',
  storage: adminTokenStorage,
  onUnauthorized: () => {
    onUnauthorizedCallback?.();
  },
});

export const adminSdk = createAdminSdk(adminHttp);

/**
 * Upload ANY media file (image, video, banner, blog cover, inline description media)
 * via the real Blooming Buy Cloudinary endpoint `/api/admin/products/upload` (dmtafp1fi).
 */
export async function uploadAdminMediaFile(
  uri: string,
  options?: { folder?: string; mimeType?: string; isVideo?: boolean },
): Promise<{ url: string; resourceType: 'image' | 'video' }> {
  const form = new FormData();
  const rawName = uri.split('/').pop()?.split('?')[0] || `media_${Date.now()}.${options?.isVideo ? 'mp4' : 'jpg'}`;
  const ext = rawName.split('.').pop()?.toLowerCase() || '';
  const isVideo = Boolean(options?.isVideo || ['mp4', 'mov', 'webm', 'm4v', 'avi'].includes(ext));
  const mime =
    options?.mimeType ||
    (isVideo
      ? ext === 'mov'
        ? 'video/quicktime'
        : ext === 'webm'
          ? 'video/webm'
          : 'video/mp4'
      : ext === 'gif'
        ? 'image/gif'
        : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg');

  form.append('file', { uri, name: rawName, type: mime } as unknown as Blob);
  if (options?.folder) form.append('folder', options.folder);

  const res = await adminHttp.post('/admin/products/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  const rawUrl = String(res.data?.secureUrl || res.data?.url || res.data?.secure_url || res.data?.data?.url || '');
  return {
    url: normalizeMediaUrl(rawUrl),
    resourceType: isVideo ? 'video' : 'image',
  };
}

/** Backwards-compatible wrapper returning the normalized HTTPS Cloudinary URL. */
export async function uploadAdminMediaPhoto(uri: string, folder = 'bloomingbuy/products'): Promise<string> {
  const { url } = await uploadAdminMediaFile(uri, { folder });
  return url;
}

/** Upload / change Admin CRM profile avatar via POST /api/admin/governance/profile-image */
export async function uploadAdminProfilePhoto(uri: string): Promise<string | null> {
  const form = new FormData();
  const rawName = uri.split('/').pop()?.split('?')[0] || `avatar_${Date.now()}.jpg`;
  const ext = rawName.split('.').pop()?.toLowerCase() || 'jpg';
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  form.append('file', { uri, name: rawName, type: mime } as unknown as Blob);
  const res = await adminHttp.post('/admin/governance/profile-image', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  });
  const raw = res.data?.profileImage ?? null;
  return raw ? normalizeMediaUrl(String(raw)) : null;
}

export const ADMIN_API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');
