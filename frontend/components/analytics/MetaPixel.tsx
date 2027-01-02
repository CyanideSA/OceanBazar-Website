'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    fbq?: {
      (...args: unknown[]): void;
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[][];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: Window['fbq'];
    __bbMetaPixelIds?: Record<string, boolean>;
  }
}

function bootstrapMetaPixel(id: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const cleanId = id.trim();
  if (!/^\d{5,25}$/.test(cleanId)) return false;

  if (!window.fbq) {
    const n: NonNullable<Window['fbq']> = function (...args: unknown[]) {
      if (n.callMethod) {
        n.callMethod.apply(n, args);
      } else {
        (n.queue = n.queue || []).push(args);
      }
    };
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    window.fbq = n;
  }

  if (!document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]')) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(s, firstScript);
    } else {
      document.head.appendChild(s);
    }
  }

  window.__bbMetaPixelIds = window.__bbMetaPixelIds || {};
  if (!window.__bbMetaPixelIds[cleanId]) {
    window.__bbMetaPixelIds[cleanId] = true;
    window.fbq('init', cleanId);
    window.fbq('track', 'PageView');
    return true;
  }
  return false;
}

export default function MetaPixel() {
  const envPixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();
  const [pixelId, setPixelId] = useState<string>(envPixelId);
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(pathname);

  useEffect(() => {
    if (envPixelId) {
      bootstrapMetaPixel(envPixelId);
    }
  }, [envPixelId]);

  useEffect(() => {
    let active = true;
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
    const url = apiBase ? `${apiBase}/api/pixels/public` : '/api/pixels/public';
    fetch(url, { credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const dynamicId = String(data?.metaPixelId || '').trim();
        if (dynamicId && /^\d{5,25}$/.test(dynamicId)) {
          bootstrapMetaPixel(dynamicId);
          setPixelId((prev) => (prev === dynamicId ? prev : dynamicId));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!pixelId || !window.fbq) return;
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;
    window.fbq('track', 'PageView');
  }, [pathname, pixelId]);

  if (!pixelId) return null;

  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt=""
        height="1"
        width="1"
        style={{ display: 'none' }}
        src={`https://www.facebook.com/tr?id=${encodeURIComponent(pixelId)}&ev=PageView&noscript=1`}
      />
    </noscript>
  );
}
