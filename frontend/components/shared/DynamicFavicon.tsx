'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

/**
 * Dynamically switches the favicon based on the current theme.
 * Light theme → ivory butterfly mark.
 * Dark theme  → the same crop on a plum tile.
 */
export default function DynamicFavicon() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;

    const href = resolvedTheme === 'dark' ? '/brand/favicon-dark.png' : '/brand/favicon.png';
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');

    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }

    link.type = 'image/png';
    link.href = href;
  }, [resolvedTheme, mounted]);

  return null;
}
