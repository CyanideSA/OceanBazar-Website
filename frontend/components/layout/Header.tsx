'use client';

import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import {
  Bell,
  Menu,
  X,
  User,
  ChevronRight,
  Package,
  Star,
  Ticket,
  LogOut,
  ShoppingBag,
  Search,
  Home,
  Flame,
  Sparkles,
  MessageCircle,
  Truck,
  BookOpen,
  Headphones,
  Globe,
  Gift,
  LogIn,
  Heart,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { useUIStore } from '@/stores/uiStore';
import LanguageSelect from '@/components/shared/LanguageSelect';
import SearchAutocomplete from '@/components/search/SearchAutocomplete';
import CategoryMegaMenu from '@/components/layout/CategoryMegaMenu';
import Logo from '@/components/shared/Logo';
import UserAvatar from '@/components/shared/UserAvatar';
import { performSharedLogout } from '@/lib/sharedSession';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useShopRouter } from '@/lib/shopNavigation';
import { cn } from '@/lib/utils';
import FlashSaleBanner from '@/components/flash-sale/FlashSaleBanner';
import LiveChatLink from '@/components/chat/LiveChatLink';
import type { FlashSaleMeta } from '@/lib/flashDeals';

export default function Header({ initialFlashSale }: { initialFlashSale?: FlashSaleMeta | null }) {
  const t = useTranslations('nav');
  const tp = useTranslations('product');
  const ta = useTranslations('account');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthStore();
  const unreadCount = useNotificationsStore((s) => s.items.filter((n) => !n.read).length);
  const { mobileMenuOpen, setMobileMenuOpen, setLoginDialogOpen } = useUIStore();
  const router = useShopRouter();

  const [megaOpen, setMegaOpen] = useState(false);
  const [megaMobile, setMegaMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [guestNotifOpen, setGuestNotifOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState<number>(0);

  const headerWrapRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const guestNotifRef = useRef<HTMLDivElement>(null);

  // Dynamically measure fixed header height so content never overlaps underneath
  useEffect(() => {
    const el = headerWrapRef.current;
    if (!el) return;
    const update = () => setHeaderHeight(el.getBoundingClientRect().height);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  // Close transient popovers on navigation
  useEffect(() => {
    setDesktopSearchOpen(false);
    setMobileSearchOpen(false);
    setGuestNotifOpen(false);
  }, [pathname]);

  // Click outside / Escape closes expanded search bars & guest notification popover
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (desktopSearchOpen && desktopSearchRef.current && !desktopSearchRef.current.contains(target)) {
        setDesktopSearchOpen(false);
      }
      if (mobileSearchOpen && mobileSearchRef.current && !mobileSearchRef.current.contains(target)) {
        setMobileSearchOpen(false);
      }
      if (guestNotifOpen && guestNotifRef.current && !guestNotifRef.current.contains(target)) {
        setGuestNotifOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDesktopSearchOpen(false);
        setMobileSearchOpen(false);
        setGuestNotifOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopSearchOpen, mobileSearchOpen, guestNotifOpen, setMobileMenuOpen]);

  function closeAll() {
    setMobileMenuOpen(false);
    setMegaMobile(false);
  }

  function handleToggleLanguage() {
    const nextLocale = locale === 'en' ? 'bn' : 'en';
    const currentPath = pathname || `/${locale}`;
    const segments = currentPath.split('/');
    segments[1] = nextLocale;
    const qs = typeof window !== 'undefined' ? window.location.search : '';
    const nextUrl = `${segments.join('/')}${qs}`;
    try {
      localStorage.setItem('ob_locale', nextLocale);
      document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      /* ignore */
    }
    router.push(nextUrl);
  }

  const subNavLinks = [
    { href: `/${locale}`, label: t('home'), Icon: Home, accent: 'text-[#830283]' },
    { href: `/${locale}/products`, label: t('products'), Icon: ShoppingBag, accent: 'text-[#C2185B]' },
    { href: `/${locale}/products/best-rated`, label: tp('bestRated'), Icon: Star, accent: 'text-[#D97706]' },
    { href: `/${locale}/products/top-trending`, label: tp('topTrending'), Icon: Flame, accent: 'text-[#E11D48]' },
    ...(isAuthenticated
      ? [{ href: `/${locale}/account/orders`, label: t('orders'), Icon: Package, accent: 'text-[#4B004B]' }]
      : []),
  ];

  const signInLabel = isBn ? 'সাইন ইন' : 'Sign In';

  return (
    <>
      {/* Fixed Header Wrapper — guaranteed fixed on both Mobile & Desktop */}
      <div ref={headerWrapRef} className="fixed inset-x-0 top-0 z-50 w-full">
        <FlashSaleBanner initialSale={initialFlashSale} />

        {/* Colorful Blooming Buy Luxury Top Hairline */}
        <div
          className="h-[2.5px] w-full"
          style={{
            background: 'linear-gradient(90deg, #4B004B 0%, #D9266E 34%, #F59E0B 66%, #830283 100%)',
          }}
        />

        <header
          className={cn(
            'w-full border-b border-[#E5D3B3] bg-[#FAF8F4]/95 backdrop-blur-md transition-shadow duration-300',
            scrolled
              ? 'shadow-[0_10px_30px_-10px_rgba(75,0,75,0.22)]'
              : 'shadow-[0_4px_18px_-10px_rgba(75,0,75,0.12)]',
          )}
          data-ob-header="fixed"
        >
          {/* ════════════════════════════════════════════════════════════════
              MOBILE HEADER (md:hidden)
              Row 1 Left: Menu button -> Enlarged Logo (no Categories on phone)
              Row 1 Right: Bangla/English toggle -> [Notification if auth] -> Colorful Icon Sign-In / Account
              Row 2: Round 3D Search Pop fixed directly beneath Menu button (left-aligned),
                     expands full-width across header with full SearchAutocomplete
              ════════════════════════════════════════════════════════════════ */}
          <div className="md:hidden">
            {/* Row 1 */}
            <div className="flex min-w-0 items-center gap-1.5 px-2 pt-2 pb-1 min-[390px]:gap-2 min-[390px]:px-2.5">
              {/* Left cluster: Menu -> Enlarged Logo */}
              <div className="flex min-w-0 items-center gap-1.5 min-[390px]:gap-2">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFC79E] bg-gradient-to-b from-white to-[#FAF2E6] text-[#4B004B] shadow-sm transition active:scale-95"
                  aria-label={isBn ? 'মেনু খুলুন' : 'Open menu'}
                  aria-expanded={mobileMenuOpen}
                  data-ob-menu-trigger="mobile"
                >
                  <Menu className="h-5 w-5" strokeWidth={2.3} />
                </button>

                <Link
                  href={`/${locale}`}
                  className={cn(
                    'header-logo-link block shrink-0 overflow-visible',
                    isAuthenticated
                      ? 'w-[134px] min-[390px]:w-[162px] min-[430px]:w-[186px]'
                      : 'w-[156px] min-[390px]:w-[176px] min-[430px]:w-[196px]',
                  )}
                  aria-label="Blooming Buy Home"
                >
                  <Logo responsive priority interaction="brand" className="rounded-xl px-1.5 py-0.5" />
                </Link>
              </div>

              <div className="min-w-[2px] flex-1" />

              {/* Right cluster: Bangla/English -> [Notification if logged in] -> Colorful Icon Sign In / Account */}
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleLanguage}
                  className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#DFC79E] bg-gradient-to-r from-[#FFF7ED] via-white to-[#FDF2F8] px-2 text-[11px] font-extrabold leading-none text-[#4B004B] shadow-sm transition hover:border-[#830283] active:scale-95 min-[390px]:px-2.5"
                  aria-label={isBn ? 'Switch to English' : 'বাংলায় দেখুন'}
                  title={isBn ? 'Switch to English' : 'বাংলায় দেখুন'}
                  data-ob-lang-toggle="mobile"
                >
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#D9266E]" />
                  <span>{isBn ? 'English' : 'বাংলা'}</span>
                </button>

                {isAuthenticated && (
                  <Link
                    href={`/${locale}/account/notifications`}
                    className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFC79E] bg-gradient-to-b from-white to-[#FFF7ED] text-[#4B004B] shadow-sm transition active:scale-95 min-[390px]:h-10 min-[390px]:w-10"
                    aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
                    data-ob-notif-btn="mobile"
                  >
                    <Bell className="h-[18px] w-[18px] text-[#830283]" strokeWidth={2.2} />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gradient-to-r from-[#E11D48] to-[#D9266E] px-1 text-[10px] font-extrabold text-white shadow ring-2 ring-[#FAF8F4]">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Link>
                )}

                {isAuthenticated ? (
                  <Link
                    href={`/${locale}/account`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#C9A86A] bg-white p-0.5 shadow-sm transition active:scale-95 min-[390px]:h-10 min-[390px]:w-10"
                    aria-label={t('account')}
                    data-ob-account-btn="mobile"
                  >
                    <UserAvatar src={user?.profileImage} className="h-full w-full" iconClassName="h-4 w-4 text-[#4B004B]" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLoginDialogOpen(true)}
                    className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F2E4C6] text-white shadow-[0_8px_18px_-5px_rgba(217,38,110,0.58)] transition hover:brightness-110 active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, #4B004B 0%, #830283 45%, #E11D74 100%)',
                    }}
                    aria-label={signInLabel}
                    title={signInLabel}
                    data-ob-signin-btn="mobile"
                  >
                    <User className="h-5 w-5 text-[#FDE047] drop-shadow-sm" strokeWidth={2.4} />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Round 3D Search Pop fixed right beneath Menu button (aligned with left edge & w-10) */}
            <div
              ref={mobileSearchRef}
              className="flex items-center px-2 pt-0.5 pb-2 min-[390px]:px-2.5"
              data-ob-mobile-search={mobileSearchOpen ? 'expanded' : 'collapsed'}
            >
              {mobileSearchOpen ? (
                <div className="w-full rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] p-[1.5px] shadow-[0_10px_24px_-8px_rgba(131,2,131,0.40)]">
                  <SearchAutocomplete
                    autoFocus
                    dropdownPosition="bottom"
                    onClose={() => setMobileSearchOpen(false)}
                    onSelectDone={() => setMobileSearchOpen(false)}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(true)}
                  aria-label={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
                  title={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
                  className="group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#F2E4C6] text-white transition-transform duration-200 hover:scale-105 active:translate-y-0.5 active:scale-95"
                  style={{
                    background: 'linear-gradient(145deg, #E11D74 0%, #830283 48%, #4B004B 100%)',
                    boxShadow:
                      '0 8px 18px -4px rgba(75, 0, 75, 0.58), 0 3px 8px rgba(217, 38, 110, 0.36), inset 0 2px 4px rgba(255, 255, 255, 0.50), inset 0 -4px 8px rgba(32, 0, 32, 0.52)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1.5 top-1 h-2.5 w-4 rounded-full bg-gradient-to-b from-white/55 to-transparent blur-[0.8px]"
                  />
                  <Search
                    className="relative z-10 h-[18px] w-[18px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={2.5}
                  />
                </button>
              )}
            </div>
          </div>

          {/* ════════════════════════════════════════════════════════════════
              DESKTOP HEADER (hidden md:block)
              Row 1 Left: Menu -> Enlarged Logo -> Categories (desktop only) -> Round 3D Expandable Search
              Row 1 Right: Bangla/English Toggle -> Notification (Logged-in OR Guest Popover) -> Sign In / Account
              Row 2 Center: Home | Products | Best Rated | Top Trending | (Orders) | Live Chat
              ════════════════════════════════════════════════════════════════ */}
          <div className="hidden w-full px-4 sm:px-6 lg:px-[0.5in] md:block">
            <div className="flex w-full items-center gap-3 py-2.5">
              {/* Left side: Menu -> Enlarged Logo -> Categories -> 3D Expandable Search */}
              <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DFC79E] bg-gradient-to-b from-white to-[#FAF2E6] text-[#4B004B] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF0FF] hover:shadow-md active:scale-95"
                  aria-label={isBn ? 'মেনু খুলুন' : 'Open menu'}
                  aria-expanded={mobileMenuOpen}
                  title={isBn ? 'মেনু' : 'Menu'}
                  data-ob-menu-trigger="desktop"
                >
                  <Menu className="h-5 w-5" strokeWidth={2.3} />
                </button>

                <Link
                  href={`/${locale}`}
                  className="header-logo-link flex shrink-0 items-center overflow-visible"
                >
                  <Logo width={248} priority interaction="brand" />
                </Link>

                <div className="shrink-0">
                  <CategoryMegaMenu
                    desktopOpen={megaOpen}
                    onDesktopOpenChange={setMegaOpen}
                    mobileOpen={megaMobile}
                    onMobileOpenChange={setMegaMobile}
                  />
                </div>

                {/* Round 3D Search button that expands inline into full SearchAutocomplete */}
                <div
                  ref={desktopSearchRef}
                  className={cn(
                    'relative transition-all duration-300 ease-out',
                    desktopSearchOpen ? 'min-w-[260px] flex-1 max-w-xl' : 'w-11 shrink-0',
                  )}
                  data-ob-desktop-search={desktopSearchOpen ? 'expanded' : 'collapsed'}
                >
                  {desktopSearchOpen ? (
                    <div className="w-full rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] p-[1.5px] shadow-[0_10px_28px_-8px_rgba(131,2,131,0.38)]">
                      <SearchAutocomplete
                        autoFocus
                        dropdownPosition="bottom"
                        onClose={() => setDesktopSearchOpen(false)}
                        onSelectDone={() => setDesktopSearchOpen(false)}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDesktopSearchOpen(true)}
                      aria-label={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
                      title={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
                      className="group relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#F2E4C6] text-white transition-all duration-200 hover:-translate-y-0.5 hover:scale-105 active:translate-y-0 active:scale-95"
                      style={{
                        background: 'linear-gradient(145deg, #E11D74 0%, #830283 48%, #4B004B 100%)',
                        boxShadow:
                          '0 10px 22px -5px rgba(75, 0, 75, 0.55), 0 4px 10px rgba(217, 38, 110, 0.35), inset 0 2px 4px rgba(255, 255, 255, 0.48), inset 0 -4px 8px rgba(32, 0, 32, 0.50)',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1.5 top-1 h-3 w-5 rounded-full bg-gradient-to-b from-white/55 to-transparent blur-[0.8px]"
                      />
                      <Search
                        className="relative z-10 h-5 w-5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-110"
                        strokeWidth={2.5}
                      />
                    </button>
                  )}
                </div>
              </div>

              {/* Right side: Bangla/English Toggle -> Notification -> Sign In / Account */}
              <div className="flex shrink-0 items-center gap-2 lg:gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleLanguage}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DFC79E] bg-gradient-to-r from-[#FFF7ED] via-white to-[#FDF2F8] px-3.5 text-xs font-extrabold text-[#4B004B] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#830283] hover:shadow-md active:scale-95"
                  aria-label={isBn ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
                  title={isBn ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
                  data-ob-lang-toggle="desktop"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white">
                    <Globe className="h-3 w-3" />
                  </span>
                  <span>{isBn ? 'English' : 'বাংলা'}</span>
                </button>

                {isAuthenticated ? (
                  <Link
                    href={`/${locale}/account/notifications`}
                    className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#DFC79E] bg-gradient-to-b from-white to-[#FFF7ED] text-[#4B004B] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF0FF] hover:shadow-md"
                    aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
                    title={isBn ? 'নোটিফিকেশন' : 'Notifications'}
                    data-ob-notif-btn="desktop-auth"
                  >
                    <Bell className="h-[18px] w-[18px] text-[#830283]" strokeWidth={2.2} />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-gradient-to-r from-[#E11D48] to-[#D9266E] px-1 text-[10px] font-extrabold text-white shadow ring-2 ring-[#FAF8F4]">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Link>
                ) : (
                  <div ref={guestNotifRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setGuestNotifOpen((v) => !v)}
                      className={cn(
                        'relative flex h-10 w-10 items-center justify-center rounded-full border shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
                        guestNotifOpen
                          ? 'border-[#830283] bg-[#4B004B] text-[#FDE047]'
                          : 'border-[#DFC79E] bg-gradient-to-b from-white to-[#FFF7ED] text-[#830283] hover:border-[#830283]',
                      )}
                      aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
                      aria-expanded={guestNotifOpen}
                      aria-haspopup="dialog"
                      data-ob-notif-btn="desktop-guest"
                    >
                      <Bell className="h-[18px] w-[18px]" strokeWidth={2.2} />
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#E11D48] ring-2 ring-white"
                      />
                    </button>

                    {guestNotifOpen && (
                      <div
                        role="dialog"
                        aria-label={isBn ? 'সাইন ইন করুন' : 'Sign in for notifications'}
                        className="absolute right-0 top-full z-[70] mt-2.5 w-80 overflow-hidden rounded-2xl border border-[#DFC79E] bg-white shadow-[0_22px_50px_-12px_rgba(75,0,75,0.34)] animate-scale-in"
                        data-ob-guest-notif-popover="1"
                      >
                        <div
                          className="flex items-center justify-between px-4 py-3 text-white"
                          style={{
                            background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[#FDE047]">
                              <Bell className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-xs font-extrabold tracking-wide">
                                {isBn ? 'নোটিফিকেশন ও অফার অ্যালার্ট' : 'Notifications & Offer Alerts'}
                              </p>
                              <p className="text-[10px] text-[#F2E4C6]">
                                {isBn ? 'Blooming Buy সদস্য সুবিধা' : 'Blooming Buy Member Perks'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setGuestNotifOpen(false)}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="p-4">
                          <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-[#F2E4C6] bg-[#FAF8F4] p-3">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#D9266E]" />
                            <p className="text-xs leading-relaxed text-[#3d2a48]">
                              {isBn
                                ? 'লাইভ অর্ডার ট্র্যাকিং আপডেট, এক্সক্লুসিভ ফ্ল্যাশ ডিল, মেম্বার কুপন ও ব্লুম পয়েন্ট অ্যালার্ট পেতে সাইন ইন করুন।'
                                : 'Sign in to get live order tracking updates, exclusive flash deals, member-only coupons, and Bloom Points alerts.'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setGuestNotifOpen(false);
                              setLoginDialogOpen(true);
                            }}
                            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#F2E4C6]/60 px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_10px_22px_-8px_rgba(131,2,131,0.55)] transition hover:brightness-110 active:scale-[0.98]"
                            style={{
                              background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
                            }}
                          >
                            <LogIn className="h-4 w-4 text-[#FDE047]" />
                            <span>{isBn ? 'সাইন ইন করুন' : 'Sign In Now'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isAuthenticated ? (
                  <Link
                    href={`/${locale}/account`}
                    className="flex h-10 items-center gap-2 rounded-full border border-[#DFC79E] bg-white pl-1.5 pr-3.5 text-[#201428] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF5FF] hover:shadow-md"
                    data-ob-account-btn="desktop"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full ring-2 ring-[#C9A86A]">
                      <UserAvatar src={user?.profileImage} className="h-7 w-7" iconClassName="h-4 w-4 text-[#4B004B]" />
                    </div>
                    <span className="hidden max-w-[9rem] truncate text-xs font-bold text-[#4B004B] lg:inline">
                      {user?.name || t('account')}
                    </span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLoginDialogOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#F2E4C6]/70 px-4 text-xs font-extrabold text-white shadow-[0_8px_20px_-6px_rgba(131,2,131,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] lg:px-5"
                    style={{
                      background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
                    }}
                    data-ob-signin-btn="desktop"
                  >
                    <User className="h-3.5 w-3.5 text-[#FDE047]" />
                    <span>{signInLabel}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Centered Sub-Navigation Bar — Home | Products | Best Rated | Top Trending | (Orders) | Live Chat */}
            <nav
              aria-label="Primary sections"
              className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[#EFE1C6]/75 py-1.5"
              data-ob-subnav="1"
            >
              {subNavLinks.map((link) => {
                const isActive =
                  link.href === `/${locale}`
                    ? pathname === `/${locale}` || pathname === `/${locale}/`
                    : pathname === link.href || pathname?.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200',
                      isActive
                        ? 'bg-gradient-to-r from-[#4B004B] to-[#830283] text-white shadow-[0_6px_14px_-6px_rgba(75,0,75,0.55)]'
                        : 'text-[#3d2a48] hover:bg-[#F5EBF8] hover:text-[#4B004B]',
                    )}
                  >
                    <link.Icon className={cn('h-3.5 w-3.5', isActive ? 'text-[#FDE047]' : link.accent)} />
                    <span>{link.label}</span>
                  </Link>
                );
              })}

              <LiveChatLink
                href={`/${locale}/chat`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#F0B9D6] bg-gradient-to-r from-[#FDF2F8] via-[#FAF5FF] to-[#FFF7ED] px-3.5 py-1.5 text-xs font-extrabold text-[#830283] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D9266E] hover:bg-[#830283] hover:text-white"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{t('chat')}</span>
              </LiveChatLink>
            </nav>
          </div>
        </header>
      </div>

      {/* Exact spacer matching fixed header height so content never hides underneath */}
      <div
        aria-hidden="true"
        className={headerHeight > 0 ? undefined : 'h-[106px] md:h-[124px]'}
        style={headerHeight > 0 ? { height: headerHeight } : undefined}
      />

      {/* ════════════════════════════════════════════════════════════════
          SLIDE-OUT MENU DRAWER (Left side — works on BOTH Mobile & Desktop)
          Clean light header (no logo, no gradient), no Categories inside menu,
          streamlined Explore Store, Wishlist added for logged-in users
          ════════════════════════════════════════════════════════════════ */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[60] backdrop-blur-[2px] transition-opacity"
          style={{ backgroundColor: 'rgba(29, 11, 36, 0.48)' }}
          aria-hidden="true"
          onClick={closeAll}
        />
      )}

      <div
        className={cn(
          'fixed inset-y-0 left-0 z-[65] flex w-[min(85vw,340px)] flex-col border-r border-[#E5D3B3] bg-[#FAF8F4] shadow-[16px_0_48px_-12px_rgba(75,0,75,0.34)]',
          'transition-transform duration-300 ease-in-out',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Site navigation menu"
        role="dialog"
        aria-modal="true"
        data-ob-menu-drawer="1"
      >
        {/* Clean Light Drawer Header — NO Logo, NO Gradient */}
        <div className="flex items-center justify-between border-b border-[#E5D3B3] bg-white px-4 py-3.5">
          <span className="text-base font-extrabold tracking-tight text-[#4B004B]">
            {isBn ? 'মেনু' : 'Menu'}
          </span>
          <button
            type="button"
            onClick={closeAll}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EFE1C6] bg-[#FAF8F4] text-[#4B004B] transition hover:border-[#830283] hover:bg-[#FAF0FF] active:scale-95"
            aria-label={isBn ? 'মেনু বন্ধ করুন' : 'Close menu'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto">
          {/* Explore Store Links — clean & focused */}
          <div className="p-3">
            <p className="mb-2 px-2 text-[11px] font-extrabold uppercase tracking-wider text-[#830283]">
              {isBn ? 'এক্সপ্লোর করুন' : 'Explore Store'}
            </p>
            <nav className="space-y-1">
              {[
                { href: `/${locale}`, label: t('home'), Icon: Home, badgeBg: 'bg-[#F3E8FF] text-[#6B21A8]' },
                { href: `/${locale}/products`, label: tp('pageTitle'), Icon: Package, badgeBg: 'bg-[#EDE9FE] text-[#4B004B]' },
                { href: `/${locale}/flash-deals`, label: isBn ? 'ফ্ল্যাশ ডিল' : 'Flash Deals', Icon: Sparkles, badgeBg: 'bg-[#FFEDD5] text-[#EA580C]' },
                { href: `/${locale}/blog`, label: isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog', Icon: BookOpen, badgeBg: 'bg-[#FCE7F3] text-[#BE185D]' },
                { href: `/${locale}/order-tracking`, label: isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order', Icon: Truck, badgeBg: 'bg-[#DCFCE7] text-[#15803D]' },
                { href: `/${locale}/support`, label: isBn ? 'সাপোর্ট সেন্টার' : 'Support Center', Icon: Headphones, badgeBg: 'bg-[#E0F2FE] text-[#0369A1]' },
              ].map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closeAll}
                    className={cn(
                      'flex min-h-[46px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-all active:scale-[0.98]',
                      isActive
                        ? 'bg-[#4B004B] text-white shadow-sm'
                        : 'text-[#201428] hover:bg-white hover:shadow-sm',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        isActive ? 'bg-white/20 text-[#FDE047]' : link.badgeBg,
                      )}
                    >
                      <link.Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{link.label}</span>
                    <ChevronRight className={cn('h-4 w-4 shrink-0', isActive ? 'text-[#F2E4C6]' : 'text-[#9b84a8]')} />
                  </Link>
                );
              })}

              <LiveChatLink
                href={`/${locale}/chat`}
                onOpen={closeAll}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-[#F0B9D6] bg-white px-3 py-2 text-left text-sm font-bold text-[#830283] transition hover:border-[#D9266E] hover:bg-[#FDF2F8]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FCE7F3] text-[#D9266E]">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <span className="flex-1">{t('chat')}</span>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
              </LiveChatLink>
            </nav>
          </div>

          {/* Account Section — includes Wishlist for logged-in customers only */}
          <div className="border-t border-[#EFE1C6] p-3">
            <p className="mb-2 px-2 text-[11px] font-extrabold uppercase tracking-wider text-[#830283]">
              {t('account')}
            </p>
            {isAuthenticated ? (
              <div className="space-y-1">
                <Link
                  href={`/${locale}/account`}
                  onClick={closeAll}
                  className="flex min-h-[46px] items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-bold text-[#201428] shadow-sm transition hover:bg-[#FAF0FF]"
                >
                  <UserAvatar src={user?.profileImage} className="h-8 w-8 ring-2 ring-[#C9A86A]" iconClassName="h-4 w-4 text-[#4B004B]" />
                  <span className="flex-1 truncate">{user?.name || t('account')}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9b84a8]" />
                </Link>
                <Link
                  href={`/${locale}/account/orders`}
                  onClick={closeAll}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#201428] transition hover:bg-white"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#4B004B]">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{t('orders')}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9b84a8]" />
                </Link>
                <Link
                  href={`/${locale}/account/wishlist`}
                  onClick={closeAll}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#201428] transition hover:bg-white"
                  data-ob-menu-wishlist="1"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFE4E6] text-[#E11D48]">
                    <Heart className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{ta('wishlist')}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9b84a8]" />
                </Link>
                <Link
                  href={`/${locale}/account/points`}
                  onClick={closeAll}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#201428] transition hover:bg-white"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#D97706]">
                    <Gift className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{t('obPoints')}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9b84a8]" />
                </Link>
                <Link
                  href={`/${locale}/tickets`}
                  onClick={closeAll}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#201428] transition hover:bg-white"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FCE7F3] text-[#BE185D]">
                    <Ticket className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{t('tickets')}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9b84a8]" />
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await performSharedLogout();
                    closeAll();
                    router.push(`/${locale}`);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#DC2626] transition hover:bg-red-50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-100 text-[#DC2626]">
                    <LogOut className="h-4 w-4" />
                  </span>
                  <span className="flex-1 text-left">{t('logout')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeAll();
                  setLoginDialogOpen(true);
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 px-4 py-3 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(131,2,131,0.55)] transition hover:brightness-110 active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(100deg, #4B004B 0%, #830283 52%, #D9266E 100%)',
                }}
              >
                <User className="h-4 w-4 text-[#FDE047]" />
                <span>
                  {signInLabel} / {t('register')}
                </span>
              </button>
            )}
          </div>

          {/* Language Switcher */}
          <div className="border-t border-[#EFE1C6] p-3">
            <LanguageSelect className="w-full justify-between" />
          </div>
        </div>
      </div>

      {/* Category Full-Screen Mobile Sheet (if invoked programmatically) */}
      {megaMobile && (
        <div className="fixed inset-0 z-[70] md:hidden">
          <CategoryMegaMenu
            desktopOpen={false}
            onDesktopOpenChange={() => {}}
            mobileOpen={megaMobile}
            onMobileOpenChange={(v) => {
              setMegaMobile(v);
            }}
          />
        </div>
      )}
    </>
  );
}
