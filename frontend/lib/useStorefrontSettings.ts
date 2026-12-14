'use client';

import { useMemo } from 'react';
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
 * Memoizes the coalesced settings object so consumers depending on `settings`
 * never trigger infinite re-render loops that starve Next.js navigation transitions.
 */
export function useStorefrontSettings(initial?: StorefrontPublicSettings | null) {
  const seed = useMemo<StorefrontPublicSettings | undefined>(
    () => (initial && settingsHaveContent(initial) ? initial : undefined),
    [initial],
  );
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

  const settings = useMemo(
    () => coalesceStorefrontSettings(data, seed),
    [data, seed],
  );

  return { settings, isLoading, isFetching, error, refetch };
}
