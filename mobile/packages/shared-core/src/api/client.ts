import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

export interface TokenStorageAdapter {
  getAccessToken: () => Promise<string | null>;
  getRefreshToken?: () => Promise<string | null>;
  setTokens: (access: string, refresh?: string | null) => Promise<void>;
  clearTokens: () => Promise<void>;
  getDeviceId: () => Promise<string>;
}

export interface MobileClientOptions {
  baseURL?: string;
  app: 'store' | 'admin';
  storage: TokenStorageAdapter;
  onUnauthorized?: () => void;
}

export const DEFAULT_API_BASE = 'https://api.bloomingbuy.shop/api';

export function createIdempotencyKey(prefix = 'bb'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Resilient Axios client for Blooming Buy native mobile apps.
 * Sends X-Client-Platform: mobile + X-Device-Id, performs single-flight refresh token rotation for Storefront.
 */
export function createMobileApiClient(opts: MobileClientOptions): AxiosInstance {
  const client = axios.create({
    baseURL: (opts.baseURL || DEFAULT_API_BASE).replace(/\/$/, ''),
    timeout: 25_000,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Platform': 'mobile',
      'X-BloomingBuy-App': opts.app,
    },
  });

  client.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    const [token, deviceId] = await Promise.all([
      opts.storage.getAccessToken(),
      opts.storage.getDeviceId(),
    ]);
    config.headers = config.headers || {};
    config.headers['X-Client-Platform'] = 'mobile';
    config.headers['X-BloomingBuy-App'] = opts.app;
    if (deviceId) config.headers['X-Device-Id'] = deviceId;
    if (token) config.headers['Authorization'] = `Bearer ${token}`;
    return config;
  });

  let refreshPromise: Promise<string | null> | null = null;

  client.interceptors.response.use(
    (res) => res,
    async (err) => {
      const original = err?.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
      const status = err?.response?.status;

      if (status === 401 && original && !original._retry && opts.app === 'store' && opts.storage.getRefreshToken) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = (async () => {
              const refreshToken = await opts.storage.getRefreshToken?.();
              if (!refreshToken) return null;
              const resp = await axios.post(
                `${(opts.baseURL || DEFAULT_API_BASE).replace(/\/$/, '')}/auth/refresh`,
                { refreshToken, clientPlatform: 'mobile' },
                { headers: { 'X-Client-Platform': 'mobile' }, timeout: 15_000 }
              );
              const nextAccess = resp.data?.access;
              const nextRefresh = resp.data?.refreshToken || resp.data?.refresh || refreshToken;
              if (nextAccess) {
                await opts.storage.setTokens(nextAccess, nextRefresh);
                return nextAccess as string;
              }
              return null;
            })().finally(() => {
              refreshPromise = null;
            });
          }
          const newAccess = await refreshPromise;
          if (newAccess) {
            original.headers = original.headers || {};
            original.headers['Authorization'] = `Bearer ${newAccess}`;
            return client(original);
          }
        } catch {
          await opts.storage.clearTokens();
          opts.onUnauthorized?.();
        }
      }

      if (status === 401 && opts.app === 'admin') {
        await opts.storage.clearTokens();
        opts.onUnauthorized?.();
      }

      return Promise.reject(err);
    }
  );

  return client;
}
