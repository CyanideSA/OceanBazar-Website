'use client';

import axios from 'axios';
import { authApi, resolvePublicApiBase } from '@/lib/api';
import { getAccessToken, isAccessTokenValid, setAccessToken } from '@/lib/auth';
import { useAuthStore } from '@/stores/authStore';
import type { User } from '@/types';

function mapMeUser(raw: Record<string, unknown>): User {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ''),
    email: raw.email != null ? String(raw.email) : null,
    phone: raw.phone != null ? String(raw.phone) : null,
    userType: raw.userType === 'wholesale' ? 'wholesale' : 'retail',
    accountStatus: (raw.accountStatus as User['accountStatus']) ?? 'active',
    preferredLang: raw.preferredLang === 'bn' ? 'bn' : 'en',
    emailVerified: Boolean(raw.emailVerified),
    profileImage: raw.profileImage != null ? String(raw.profileImage) : null,
    lifetimeSpend: Number(raw.lifetimeSpend ?? 0),
  };
}

/** Restore live UI from shared HttpOnly refresh cookie (set by lite or live login). */
export async function restoreSharedSession(force = false): Promise<boolean> {
  const token = getAccessToken();
  if (!force && isAccessTokenValid(token)) return true;

  try {
    const { data } = await axios.post(
      `${resolvePublicApiBase()}/api/auth/refresh`,
      {},
      { withCredentials: true },
    );
    if (!data?.access) return false;
    setAccessToken(data.access);
    const me = await authApi.me();
    const raw = (me.data as { user?: Record<string, unknown> }).user;
    if (!raw) return false;
    useAuthStore.getState().setUser(mapMeUser(raw), data.access);
    return true;
  } catch {
    return false;
  }
}

/** Clears shared cookies server-side + live client state (keeps lite in sync). */
export async function performSharedLogout(): Promise<void> {
  try {
    const { firebaseSignOut } = await import('@/lib/firebase');
    await firebaseSignOut().catch(() => {});
  } catch {
    /* firebase optional */
  }
  await authApi.logout().catch(() => {});
  useAuthStore.getState().logout();
}

/** When another tab logs in/out (lite ↔ live), reconcile on focus. */
export async function reconcileSharedSession(): Promise<void> {
  const { isAuthenticated } = useAuthStore.getState();
  if (isAuthenticated) {
    try {
      await authApi.me();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401) await performSharedLogout();
    }
    return;
  }
  await restoreSharedSession(true);
}
