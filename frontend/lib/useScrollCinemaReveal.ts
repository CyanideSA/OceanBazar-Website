'use client';

import { useEffect, useRef, useState } from 'react';
import { isLegacyStorefrontDevice } from '@/lib/legacyDevice';
import { hasSessionRevealPlayed, markSessionRevealPlayed } from '@/lib/sessionReveal';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Progressive scroll reveal (cinema) for trust / testimonials / similar blocks.
 * SSR / no-JS: content stays fully visible (never opacity:0 gated).
 * Once per storefront session via sessionStorage (any page).
 */
export function useScrollCinemaReveal(opts?: {
  enabled?: boolean;
  /** sessionStorage key — when already played this session, skip animation */
  sessionKey?: string;
  rootMargin?: string;
  threshold?: number;
  once?: boolean;
}) {
  const {
    enabled = true,
    sessionKey,
    rootMargin = '0px 0px -12% 0px',
    threshold = 0.18,
    once = true,
  } = opts || {};

  const ref = useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [prepared, setPrepared] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const el = ref.current;
    if (!el) return;

    const reduced = window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches === true;
    const legacy = isLegacyStorefrontDevice();
    const alreadyPlayed = sessionKey ? hasSessionRevealPlayed(sessionKey) : false;

    if (reduced || legacy || alreadyPlayed) {
      setRevealed(true);
      setPrepared(true);
      return;
    }

    let finished = false;
    const finishReveal = () => {
      if (finished) return;
      finished = true;
      setRevealed(true);
      if (sessionKey) markSessionRevealPlayed(sessionKey);
    };

    const rect = el.getBoundingClientRect();
    // Only skip cinema when already well inside the upper viewport.
    const alreadyInView = rect.top < window.innerHeight * 0.45 && rect.bottom > 80;
    if (alreadyInView) {
      setPrepared(true);
      finishReveal();
      return;
    }

    setPrepared(true);

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            finishReveal();
            if (once) io.disconnect();
          }
        }
      },
      { root: null, rootMargin, threshold }
    );

    io.observe(el);
    // Long failsafe only — short timeout was revealing before scroll (H-cinema).
    const failsafe = window.setTimeout(() => {
      finishReveal();
      io.disconnect();
    }, 45000);

    return () => {
      window.clearTimeout(failsafe);
      io.disconnect();
    };
  }, [enabled, sessionKey, rootMargin, threshold, once]);

  return { ref, revealed, prepared };
}
