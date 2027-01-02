import { create } from 'zustand';
import { setCustomAdminRolePermissions, type AdminUserProfile, type MobileBootstrapConfig } from '@bloomingbuy/shared-core';
import { adminTokenStorage, readAdminPrefs, saveAdminTheme, saveBiometricPref } from '../lib/storage';
import { adminSdk } from '../lib/api';

interface AdminAppState {
  hydrated: boolean;
  admin: AdminUserProfile | null;
  bootstrap: MobileBootstrapConfig | null;
  theme: 'light' | 'dark';
  biometricEnabled: boolean;
  biometricUnlocked: boolean;

  hydrate: () => Promise<void>;
  setAdmin: (admin: AdminUserProfile | null) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setBiometricEnabled: (enabled: boolean) => void;
  setBiometricUnlocked: (unlocked: boolean) => void;
  logout: () => Promise<void>;
}

export const useAdminApp = create<AdminAppState>((set) => ({
  hydrated: false,
  admin: null,
  bootstrap: null,
  theme: 'light',
  biometricEnabled: false,
  biometricUnlocked: true,

  hydrate: async () => {
    const prefs = await readAdminPrefs();
    let admin: AdminUserProfile | null = null;
    let bootstrap: MobileBootstrapConfig | null = null;

    const token = await adminTokenStorage.getAccessToken();
    try {
      bootstrap = await adminSdk.bootstrap();
    } catch {
      // Offline / unreachable
    }
    if (token) {
      try {
        const res = await adminSdk.me();
        admin = res?.admin || null;
        if (admin) {
          const perms = await adminSdk.allRolePermissions().catch(() => null);
          if (perms) setCustomAdminRolePermissions(perms);
        }
      } catch {
        await adminTokenStorage.clearTokens();
      }
    }

    set({
      hydrated: true,
      admin,
      bootstrap,
      theme: prefs.theme,
      biometricEnabled: prefs.biometricEnabled,
      biometricUnlocked: !prefs.biometricEnabled || !admin,
    });
  },

  setAdmin: (admin) => set({ admin, biometricUnlocked: true }),
  setTheme: (theme) => {
    set({ theme });
    void saveAdminTheme(theme);
  },
  setBiometricEnabled: (enabled) => {
    set({ biometricEnabled: enabled });
    void saveBiometricPref(enabled);
  },
  setBiometricUnlocked: (unlocked) => set({ biometricUnlocked: unlocked }),
  logout: async () => {
    await adminTokenStorage.clearTokens();
    set({ admin: null, biometricUnlocked: true });
  },
}));
