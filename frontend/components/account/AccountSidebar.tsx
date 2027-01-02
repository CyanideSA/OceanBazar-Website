'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Gift,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Settings,
  Star,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { performSharedLogout } from '@/lib/sharedSession';
import { useShopRouter } from '@/lib/shopNavigation';

type NavKey =
  | 'dashboard'
  | 'wishlist'
  | 'orders'
  | 'notifications'
  | 'addresses'
  | 'reviews'
  | 'referral'
  | 'settings';

type NavItem = {
  href: string;
  key: NavKey;
  Icon: LucideIcon;
  exact?: boolean;
};

// Payment Methods intentionally removed while store runs Cash on Delivery
const items: NavItem[] = [
  { href: '', key: 'dashboard', Icon: LayoutDashboard, exact: true },
  { href: '/wishlist', key: 'wishlist', Icon: Bookmark },
  { href: '/orders', key: 'orders', Icon: Package },
  { href: '/notifications', key: 'notifications', Icon: Bell },
  { href: '/addresses', key: 'addresses', Icon: MapPin },
  { href: '/reviews', key: 'reviews', Icon: Star },
  { href: '/referral', key: 'referral', Icon: Gift },
  { href: '/settings', key: 'settings', Icon: Settings },
];

export default function AccountSidebar() {
  const t = useTranslations('account');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const pathname = usePathname();
  const router = useShopRouter();
  const unreadCount = useNotificationsStore((s) => s.items.filter((n) => !n.read).length);
  const base = `/${locale}/account`;

  const navRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateScrollHints = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateScrollHints();
    const el = navRef.current;
    if (!el) return;
    // Scroll active pill into view smoothly on mobile/tablet
    const activeEl = el.querySelector('[data-active="true"]') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    const onResize = () => updateScrollHints();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [pathname, updateScrollHints]);

  const scrollByAmount = (dir: -1 | 1) => {
    const el = navRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 210, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await performSharedLogout();
    router.push(`/${locale}`);
  };

  return (
    <aside className="w-full shrink-0 lg:w-64">
      {/* ── Mobile / Tablet: Horizontal scrollable pill strip with clear sliding cues ── */}
      <div className="lg:hidden">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#830283]">
            {isBn ? 'অ্যাকাউন্ট মেনু' : 'Account Menu'}
          </span>
          {(canScrollLeft || canScrollRight) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E6D3B3] bg-[#FFF8EC] px-2.5 py-0.5 text-[10px] font-bold text-[#78530E]">
              <ChevronLeft className="h-3 w-3 animate-pulse" />
              {isBn ? 'ডানে-বামে স্লাইড করুন' : 'Slide left / right'}
              <ChevronRight className="h-3 w-3 animate-pulse" />
            </span>
          )}
        </div>

        <div className="relative -mx-1">
          {/* Left edge fade + button */}
          {canScrollLeft && (
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r from-[#FAF8F4] via-[#FAF8F4]/90 to-transparent pr-4 pl-0.5">
              <button
                type="button"
                aria-label="Scroll menu left"
                onClick={() => scrollByAmount(-1)}
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-[#E6D3B3] bg-white text-[#4B004B] shadow-md active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Scrollable pills */}
          <div
            ref={navRef}
            onScroll={updateScrollHints}
            className="scrollbar-hide flex flex-row items-center gap-2 overflow-x-auto px-2 py-1.5 pr-12"
          >
            {items.map(({ href, key, Icon, exact }) => {
              const path = `${base}${href}`;
              const active = exact
                ? pathname === path || pathname === `${path}/`
                : pathname === path || pathname.startsWith(`${path}/`);

              return (
                <Link
                  key={key}
                  href={path}
                  data-active={active ? 'true' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-extrabold transition-all sm:text-sm',
                    active
                      ? 'border-transparent text-white shadow-[0_8px_20px_-8px_rgba(131,2,131,0.7)]'
                      : 'border-[#E6D3B3] bg-white text-[#4B004B] hover:border-[#830283] hover:bg-[#FAF5FF]'
                  )}
                  style={
                    active
                      ? { background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }
                      : undefined
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{t(key)}</span>
                  {key === 'notifications' && unreadCount > 0 && (
                    <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[#F43F5E] px-1 text-[10px] font-black text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right edge fade + button */}
          {canScrollRight && (
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l from-[#FAF8F4] via-[#FAF8F4]/90 to-transparent pl-5 pr-0.5">
              <button
                type="button"
                aria-label="Scroll menu right"
                onClick={() => scrollByAmount(1)}
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-[#D9266E]/40 bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white shadow-md active:scale-95"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Desktop: Luxury Vertical Blooming Buy Account Sidebar ── */}
      <nav className="hidden lg:flex lg:flex-col lg:gap-1.5 lg:rounded-[24px] lg:border lg:border-[#E6D3B3] lg:bg-white lg:p-3 lg:shadow-[0_14px_34px_-22px_rgba(75,0,75,0.28)]">
        <p className="px-3 pb-1.5 pt-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#9A742A]">
          {isBn ? 'আমার অ্যাকাউন্ট' : 'My Account'}
        </p>
        {items.map(({ href, key, Icon, exact }) => {
          const path = `${base}${href}`;
          const active = exact
            ? pathname === path || pathname === `${path}/`
            : pathname === path || pathname.startsWith(`${path}/`);

          return (
            <Link
              key={key}
              href={path}
              className={cn(
                'flex min-h-[44px] items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-all',
                active
                  ? 'text-white shadow-md'
                  : 'text-[#4B004B] hover:bg-[#FAF5FF] hover:text-[#830283]'
              )}
              style={
                active
                  ? { background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }
                  : undefined
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{t(key)}</span>
              {key === 'notifications' && unreadCount > 0 && (
                <span
                  className={cn(
                    'flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[10px] font-black',
                    active ? 'bg-[#FDE047] text-[#4B004B]' : 'bg-[#F43F5E] text-white'
                  )}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
          );
        })}

        <div className="my-1.5 border-t border-[#F0E3CC]" />
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-sm font-extrabold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t('logout')}</span>
        </button>
      </nav>
    </aside>
  );
}
