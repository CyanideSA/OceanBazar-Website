'use client';

import { useQuery } from '@tanstack/react-query';
import { storefrontApi } from '@/lib/api';
import type { StorefrontPublicSettings } from '@/lib/fetchStorefrontCatalog';
import { settingsHaveContent } from '@/lib/fetchStorefrontCatalog';
import {
  STOREFRONT_SETTINGS_QUERY_KEY,
  coalesceStorefrontSettings,
} from '@/lib/storefrontSettings';

/**
 * Shared settings hook. Uses placeholderData (not initialData) so empty SSR
 * seeds never mark the query fresh and block client refetch.
 */
export function useStorefrontSettings(initial?: StorefrontPublicSettings | null) {
  const seed: StorefrontPublicSettings | undefined =
    initial && settingsHaveContent(initial) ? initial : undefined;
  const { data, isLoading, isFetching, error, refetch } = useQuery<StorefrontPublicSettings>({
    queryKey: STOREFRONT_SETTINGS_QUERY_KEY,
    queryFn: async () => {
      const res = await storefrontApi.settings();
      return (res?.data || {}) as StorefrontPublicSettings;
    },
    staleTime: 30_000,
    placeholderData: seed,
    refetchOnMount: (query) => {
      const cached = query.state.data as StorefrontPublicSettings | undefined;
      return !settingsHaveContent(cached);
    },
  });

  const settings = coalesceStorefrontSettings(data, seed);

  return { settings, isLoading, isFetching, error, refetch };
}
