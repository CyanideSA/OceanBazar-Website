import Constants from 'expo-constants';
import { createMobileApiClient, createStorefrontSdk, DEFAULT_API_BASE } from '@bloomingbuy/shared-core';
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
