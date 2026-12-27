'use client';

import { useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import SearchAutocomplete from '@/components/search/SearchAutocomplete';
import { cn } from '@/lib/utils';

/**
 * Round 3D floating Search button positioned at the bottom-left right above
 * the mobile bottom menu bar. Tapping expands it into a full-width search bar
 * with identical SearchAutocomplete functionality (Banglish/typo search,
 * recent, trending, instant product cards).
 */
export default function FloatingSearchButton() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);

  // Collapse automatically after route changes
  useEffect(() => {
    setExpanded(false);
  }, [pathname]);

  // Escape collapses on keyboard / Android back
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  return (
    <>
      {/* Soft dismiss backdrop when expanded on mobile */}
      {expanded && (
        <div
          className="fixed inset-0 z-[57] bg-[#1D0B24]/35 backdrop-blur-[2px] transition-opacity md:hidden"
          aria-hidden="true"
          onClick={() => setExpanded(false)}
        />
      )}

      {/* Bottom-left container right above MobileBottomNav */}
      <div
        className={cn(
          'fixed left-3 z-[58] transition-all duration-300 ease-out md:hidden',
          expanded ? 'right-3' : 'w-14',
        )}
        style={{
          bottom: 'calc(64px + env(safe-area-inset-bottom, 0px) + 10px)',
        }}
        data-ob-floating-search={expanded ? 'expanded' : 'collapsed'}
      >
        {expanded ? (
          <div className="w-full rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] p-[2px] shadow-[0_16px_40px_-8px_rgba(75,0,75,0.55)]">
            <SearchAutocomplete
              autoFocus
              dropdownPosition="top"
              onClose={() => setExpanded(false)}
              onSelectDone={() => setExpanded(false)}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
            title={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
            className="group relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#F2E4C6] text-white transition-transform duration-200 hover:scale-105 active:translate-y-0.5 active:scale-95"
            style={{
              background: 'linear-gradient(145deg, #E11D74 0%, #830283 48%, #4B004B 100%)',
              boxShadow:
                '0 12px 26px -4px rgba(75, 0, 75, 0.58), 0 4px 12px rgba(217, 38, 110, 0.40), inset 0 2px 5px rgba(255, 255, 255, 0.50), inset 0 -5px 10px rgba(32, 0, 32, 0.55)',
            }}
          >
            {/* 3D glossy top specular orb highlight */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-1.5 h-4 w-7 rounded-full bg-gradient-to-b from-white/55 to-transparent blur-[1px]"
            />
            <Search className="relative z-10 h-6 w-6 drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-110" strokeWidth={2.5} />
          </button>
        )}
      </div>
    </>
  );
}
