'use client';

import { useEffect, useState } from 'react';

export type AccentRgb = { r: number; g: number; b: number };

/** Fallback = brand primary blue */
export const DEFAULT_ACCENT: AccentRgb = { r: 37, g: 99, b: 235 };

/**
 * Sample a product image for a saturated accent (for glass UI tints).
 * CORS failures keep the default — never blocks render.
 */
export function useImageAccentColor(src?: string | null): AccentRgb {
  const [accent, setAccent] = useState<AccentRgb>(DEFAULT_ACCENT);

  useEffect(() => {
    if (!src || typeof window === 'undefined') {
      setAccent(DEFAULT_ACCENT);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 140) continue;
          const rr = data[i];
          const gg = data[i + 1];
          const bb = data[i + 2];
          const max = Math.max(rr, gg, bb);
          const min = Math.min(rr, gg, bb);
          if (max < 45 || min > 235) continue;
          if (max - min < 20) continue;
          r += rr;
          g += gg;
          b += bb;
          n += 1;
        }
        if (!cancelled && n > 0) {
          setAccent({
            r: Math.round(r / n),
            g: Math.round(g / n),
            b: Math.round(b / n),
          });
        }
      } catch {
        /* keep default */
      }
    };
    img.onerror = () => {
      if (!cancelled) setAccent(DEFAULT_ACCENT);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return accent;
}
