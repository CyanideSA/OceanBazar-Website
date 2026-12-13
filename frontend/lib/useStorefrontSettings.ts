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
  const seed = settingsHaveContent(initial) ? initial : undefined;
  const { data, isLoading, isFetching, error, refetch, isFetchedAfterMount } = useQuery({
    queryKey: STOREFRONT_SETTINGS_QUERY_KEY,
    queryFn: async () => {
      const res = await storefrontApi.settings();
      const payload = (res?.data || {}) as StorefrontPublicSettings;
      // #region agent log
      fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'client-settings',hypothesisId:'H2',location:'useStorefrontSettings.ts:queryFn',message:'Client settings fetch',data:{heroSlides:Array.isArray(payload.heroSlides)?payload.heroSlides.length:0,testimonials:Array.isArray(payload.testimonials)?payload.testimonials.length:0,hasSocial:Boolean(payload.facebookUrl||payload.instagramUrl),seeded:Boolean(seed)},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return payload;
    },
    staleTime: 30_000,
    placeholderData: seed,
    refetchOnMount: (query) => {
      const cached = query.state.data as StorefrontPublicSettings | undefined;
      const blank = !settingsHaveContent(cached);
      // #region agent log
      fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'client-settings',hypothesisId:'H2',location:'useStorefrontSettings.ts:refetchOnMount',message:'refetchOnMount decision',data:{blank,cachedHero:Array.isArray(cached?.heroSlides)?cached.heroSlides.length:0,hasSeed:Boolean(seed)},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return blank;
    },
  });

  const settings = coalesceStorefrontSettings(data, seed);

  // #region agent log
  if (typeof window !== 'undefined') {
    fetch('http://127.0.0.1:7571/ingest/657c47ec-d5cb-4ecf-8919-1d19ec61b573',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'ba147f'},body:JSON.stringify({sessionId:'ba147f',runId:'client-settings',hypothesisId:'H2',location:'useStorefrontSettings.ts:result',message:'coalesced settings',data:{heroSlides:Array.isArray(settings.heroSlides)?settings.heroSlides.length:0,testimonials:Array.isArray(settings.testimonials)?settings.testimonials.length:0,isLoading,isFetching,isFetchedAfterMount},timestamp:Date.now()})}).catch(()=>{});
  }
  // #endregion

  return { settings, isLoading, isFetching, error, refetch };
}
