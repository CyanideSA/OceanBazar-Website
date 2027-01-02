'use client';

import { api } from '@/lib/api';
import { trackPwaEvent } from '@/lib/pwaAnalytics';

/**
 * Blooming Buy Web Push Notifications
 * Dynamically fetches the live VAPID public key from GET /api/push/vapid-key,
 * registers /sw.js, requests browser Notification permission, subscribes via PushManager,
 * and persists the subscription using the authenticated storefront API client.
 */

export type PushInitResult = {
  ok: boolean;
  reason?: 'unsupported' | 'denied' | 'not_configured' | 'sw_failed' | 'subscribe_failed' | 'api_failed';
  message?: string;
  subscription?: PushSubscription;
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const bytes = urlBase64ToUint8Array(base64String);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const { data } = await api.get<{ publicKey?: string | null; configured?: boolean }>('/push/vapid-key');
    if (data?.configured && data?.publicKey) return data.publicKey.trim();
  } catch {
    /* fallback to env */
  }
  const envKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
  return envKey || null;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.warn('[SW] Registration failed:', err);
    return null;
  }
}

export async function requestPushPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPush(
  registration: ServiceWorkerRegistration,
  vapidPublicKey: string,
): Promise<PushSubscription | null> {
  try {
    const existing = await registration.pushManager.getSubscription();
    if (existing) return existing;
    return await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToArrayBuffer(vapidPublicKey),
    });
  } catch (err) {
    console.warn('[Push] Subscribe failed:', err);
    return null;
  }
}

/** Persist subscription using authenticated storefront axios client (handles JWT + refresh + cookies). */
export async function saveSubscriptionToBackend(sub: PushSubscription): Promise<boolean> {
  const raw = sub.toJSON();
  if (!raw.endpoint || !raw.keys?.p256dh || !raw.keys?.auth) return false;
  try {
    await api.post('/push/subscribe', {
      endpoint: raw.endpoint,
      keys: { p256dh: raw.keys.p256dh, auth: raw.keys.auth },
    });
    return true;
  } catch (err) {
    console.warn('[Push] Failed to save subscription to backend:', err);
    return false;
  }
}

export async function unsubscribePushNotifications(): Promise<boolean> {
  try {
    const sub = await getCurrentPushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await api.delete('/push/subscribe', { data: { endpoint } }).catch(() => {});
      await sub.unsubscribe();
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestPushNotification(): Promise<{ ok: boolean; error?: string }> {
  try {
    await api.post('/push/test');
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.response?.data?.error || 'Could not send test notification' };
  }
}

export async function initPushNotifications(
  onSubscription?: (sub: PushSubscription) => void,
): Promise<PushInitResult> {
  if (!isPushSupported()) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Your browser does not support Web Push notifications. Try Chrome, Edge, or Safari (Add to Home Screen).',
    };
  }

  const permission = await requestPushPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'denied',
      message: 'Notifications are blocked in your browser settings. Allow notifications for bloomingbuy.shop and try again.',
    };
  }

  const vapidKey = await fetchVapidPublicKey();
  if (!vapidKey) {
    return {
      ok: false,
      reason: 'not_configured',
      message: 'Push server key is not ready yet. Please try again in a moment.',
    };
  }

  const reg = await registerServiceWorker();
  if (!reg) {
    return {
      ok: false,
      reason: 'sw_failed',
      message: 'Could not register the notification service worker in this browser.',
    };
  }

  const sub = await subscribeToPush(reg, vapidKey);
  if (!sub) {
    return {
      ok: false,
      reason: 'subscribe_failed',
      message: 'Could not subscribe this browser to push alerts. Try refreshing and enabling again.',
    };
  }

  const saved = await saveSubscriptionToBackend(sub);
  if (!saved) {
    return {
      ok: false,
      reason: 'api_failed',
      message: 'Browser granted permission, but saving your subscription failed. Please try again.',
    };
  }

  trackPwaEvent('pwa_push_subscribed', {
    endpointHost: (() => {
      try {
        return new URL(sub.endpoint).host;
      } catch {
        return 'unknown';
      }
    })(),
  });
  if (onSubscription) onSubscription(sub);
  return { ok: true, subscription: sub };
}
