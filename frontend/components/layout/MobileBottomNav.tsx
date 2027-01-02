'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Home, MessageCircle, User, LayoutGrid } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { cn } from '@/lib/utils';
import LiveChatLink from '@/components/chat/LiveChatLink';
import UserAvatar from '@/components/shared/UserAvatar';
import { LIVE_CHAT_ENABLED } from '@/lib/features';

/**
 * Premium Mobile Bottom Navigation Bar:
 * - Warm Ivory (#FAF8F4) storefront-matched surface + Champagne Gold top border
 * - Vibrant jewel-toned colorful icons with soft tinted halos & active pill glow
 * - Fixed height (~64px + safe-area) respected by Footer, PDP sticky bar, and Live Chat shell
 */
export default function MobileBottomNav() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('nav');
  const { isAuthenticated, user } = useAuthStore();
  const chatHref = `/${locale}/chat`;
  const chatActive = Boolean(pathname?.includes('/chat'));

  const tabs = [
    {
      id: 'home',
      href: `/${locale}`,
      label: t('home'),
      icon: Home,
      iconColor: 'text-[#830283]',
      haloBg: 'bg-gradient-to-br from-[#F7E8FF] to-[#FDE8F3]',
      activeHalo: 'bg-gradient-to-br from-[#4B004B] via-[#830283] to-[#D9266E] text-white shadow-[0_6px_16px_-4px_rgba(131,2,131,0.55)]',
      activeText: 'text-[#4B004B]',
    },
    {
      id: 'products',
      href: `/${locale}/products`,
      label: t('products'),
      icon: LayoutGrid,
      iconColor: 'text-[#D9266E]',
      haloBg: 'bg-gradient-to-br from-[#FFE4F0] to-[#FFF0E5]',
      activeHalo: 'bg-gradient-to-br from-[#D9266E] to-[#F97316] text-white shadow-[0_6px_16px_-4px_rgba(217,38,110,0.55)]',
      activeText: 'text-[#C2185B]',
    },
    {
      id: 'chat',
      href: '__live_chat__',
      label: t('chat'),
      icon: MessageCircle,
      iconColor: 'text-emerald-600',
      haloBg: 'bg-gradient-to-br from-[#DCFCE7] to-[#D1FAE5]',
      activeHalo: 'bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-[0_6px_16px_-4px_rgba(5,150,105,0.55)]',
      activeText: 'text-emerald-700',
    },
    {
      id: 'account',
      href: isAuthenticated ? `/${locale}/account` : `/${locale}/auth/login`,
      label: t('account'),
      icon: User,
      iconColor: 'text-amber-600',
      haloBg: 'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A]/60',
      activeHalo: 'bg-gradient-to-br from-[#9A742A] via-[#D97706] to-[#F59E0B] text-white shadow-[0_6px_16px_-4px_rgba(217,119,6,0.50)]',
      activeText: 'text-[#82601C]',
    },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[55] border-t border-[#E8D8BC] bg-white shadow-[0_-8px_28px_-8px_rgba(75,0,75,0.16)] transform-gpu md:hidden print:hidden"
      style={{
        backgroundColor: '#FFFFFF',
        paddingTop: '6px',
        paddingBottom: 'max(6px, env(safe-area-inset-bottom, 0px))',
        WebkitTransform: 'translate3d(0, 0, 0)',
      }}
      data-ob-mobile-bottom-nav="1"
    >
      <div className="flex min-h-[54px] items-center justify-around px-2">
        {tabs.map((tab) => {
          const isLiveChat = tab.href === '__live_chat__';
          const isActive = isLiveChat
            ? chatActive
            : tab.id === 'home'
              ? pathname === `/${locale}` || pathname === `/${locale}/`
              : Boolean(pathname?.startsWith(tab.href));

          const inner = (
            <>
              <span
                className={cn(
                  'flex h-9 w-11 items-center justify-center rounded-2xl transition-all duration-200',
                  isActive ? tab.activeHalo : `${tab.haloBg} ${tab.iconColor}`,
                )}
              >
                {tab.id === 'account' && isAuthenticated ? (
                  <UserAvatar
                    src={user?.profileImage}
                    className={cn('h-6 w-6 ring-2', isActive ? 'ring-[#FDE047]' : 'ring-[#C9A86A]')}
                    iconClassName="h-5 w-5"
                  />
                ) : (
                  <tab.icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 2.1} />
                )}
              </span>
              <span
                className={cn(
                  'mt-0.5 text-[10px] leading-none tracking-tight transition-colors',
                  isActive ? `font-extrabold ${tab.activeText}` : 'font-semibold text-[#5E4863]',
                )}
              >
                {tab.label}
              </span>
            </>
          );

          if (isLiveChat) {
            return (
              <LiveChatLink
                key="live-chat"
                href={chatHref}
                className={cn(
                  'relative flex flex-1 flex-col items-center justify-center py-1 transition-transform active:scale-95',
                  !LIVE_CHAT_ENABLED && 'pointer-events-none opacity-50',
                )}
                onOpen={() => {}}
              >
                {inner}
              </LiveChatLink>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="relative flex flex-1 flex-col items-center justify-center py-1 transition-transform active:scale-95"
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
