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

function inferMediaMeta(uri: string, mimeType?: string, isVideoFlag?: boolean) {
  const cleanPath = uri.split('?')[0];
  const rawName = cleanPath.split('/').pop() || '';
  const extFromName = rawName.includes('.') ? rawName.split('.').pop()?.toLowerCase() || '' : '';
  const mimeLower = (mimeType || '').toLowerCase();

  const isVideo = Boolean(
    isVideoFlag ||
      mimeLower.startsWith('video/') ||
      ['mp4', 'mov', 'webm', 'm4v', 'avi', '3gp'].includes(extFromName),
  );

  let ext = extFromName;
  if (!ext) {
    if (mimeLower.includes('gif')) ext = 'gif';
    else if (mimeLower.includes('png')) ext = 'png';
    else if (mimeLower.includes('webp')) ext = 'webp';
    else if (mimeLower.includes('quicktime')) ext = 'mov';
    else if (mimeLower.includes('webm')) ext = 'webm';
    else if (isVideo) ext = 'mp4';
    else ext = 'jpg';
  }

  const mime =
    mimeType && mimeType.includes('/')
      ? mimeType
      : isVideo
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
              : 'image/jpeg';

  const safeName = rawName && rawName.includes('.') ? rawName : `media_${Date.now()}.${ext}`;
  return { name: safeName, mime, isVideo };
}

/**
 * Native React Native `fetch` multipart uploader — avoids Axios 1.x FormData boundary corruption
 * on Android/iOS so photos, animated GIFs, banners, videos, and blog media upload reliably to Cloudinary.
 */
async function postMultipartToAdmin(
  endpointPath: string,
  form: FormData,
): Promise<Record<string, any>> {
  const token = await adminTokenStorage.getAccessToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Client-Platform': 'mobile',
    'X-Client-App': 'admin',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpointPath}`, {
    method: 'POST',
    headers,
    body: form,
  });

  const text = await res.text();
  let json: Record<string, any> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text.slice(0, 200) };
  }

  if (res.status === 401) {
    onUnauthorizedCallback?.();
    throw new Error('Admin session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(String(json?.error || json?.message || `Upload failed (HTTP ${res.status})`));
  }
  return json;
}

/**
 * Upload ANY media file (image, animated GIF, video, banner, blog cover, inline description media)
 * via `/api/admin/upload` (supports custom folder + auto image/GIF/video detection on Cloudinary).
 */
export async function uploadAdminMediaFile(
  uri: string,
  options?: { folder?: string; mimeType?: string; isVideo?: boolean; fileName?: string },
): Promise<{ url: string; publicId?: string; resourceType: 'image' | 'video' }> {
  const { name, mime, isVideo } = inferMediaMeta(uri, options?.mimeType, options?.isVideo);
  const form = new FormData();
  form.append('file', {
    uri,
    name: options?.fileName || name,
    type: mime,
  } as unknown as Blob);
  if (options?.folder) {
    form.append('folder', options.folder);
  }

  const data = await postMultipartToAdmin('/admin/upload', form);
  const rawUrl = String(data?.secureUrl || data?.url || data?.secure_url || data?.data?.url || '').trim();
  if (!rawUrl) {
    throw new Error('Upload succeeded but server did not return a media URL.');
  }
  return {
    url: normalizeMediaUrl(rawUrl),
    publicId: data?.publicId || data?.public_id || undefined,
    resourceType: data?.resourceType === 'video' || isVideo ? 'video' : 'image',
  };
}

/** Backwards-compatible wrapper returning the normalized HTTPS Cloudinary URL. */
export async function uploadAdminMediaPhoto(uri: string, folder = 'bloomingbuy/products'): Promise<string> {
  const { url } = await uploadAdminMediaFile(uri, { folder });
  return url;
}

/** Upload / change Admin CRM profile avatar via POST /api/admin/governance/profile-image */
export async function uploadAdminProfilePhoto(uri: string): Promise<string | null> {
  const { name, mime } = inferMediaMeta(uri);
  const form = new FormData();
  form.append('file', { uri, name, type: mime } as unknown as Blob);
  const data = await postMultipartToAdmin('/admin/governance/profile-image', form);
  const raw = data?.profileImage ?? null;
  return raw ? normalizeMediaUrl(String(raw)) : null;
}

export const ADMIN_API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');
