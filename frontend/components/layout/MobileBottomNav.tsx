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

export default function MobileBottomNav() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('nav');
  const { isAuthenticated, user } = useAuthStore();
  const chatHref = `/${locale}/chat`;
  const chatActive = Boolean(pathname?.includes('/chat'));

  const tabs = [
    { id: 'home', href: `/${locale}`, label: t('home'), icon: Home },
    { id: 'products', href: `/${locale}/products`, label: t('products'), icon: LayoutGrid },
    { id: 'chat', href: '__live_chat__', label: t('chat'), icon: MessageCircle },
    { id: 'account', href: isAuthenticated ? `/${locale}/account` : `/${locale}/auth/login`, label: t('account'), icon: User },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[55] border-t border-[#E5D3B3] bg-[#FAF8F4]/98 shadow-[0_-8px_26px_-10px_rgba(75,0,75,0.18)] backdrop-blur-md md:hidden"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div className="flex items-stretch">
        {tabs.map((tab) => {
          const isLiveChat = tab.href === '__live_chat__';
          const isActive = isLiveChat ? chatActive : pathname === tab.href;

          if (isLiveChat) {
            return (
              <LiveChatLink
                key="live-chat"
                href={chatHref}
                className={cn(
                  'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 transition-colors active:text-[#830283]',
                  !LIVE_CHAT_ENABLED && 'pointer-events-none',
                  isActive ? 'text-[#830283]' : 'text-[#5b4768]',
                )}
                onOpen={() => {
                }}
              >
                <tab.icon className="h-5 w-5" />
                <span className={cn('text-[10px] font-semibold', isActive && 'font-extrabold text-[#4B004B]')}>{tab.label}</span>
                {isActive && <span className="absolute top-0 h-[3px] w-10 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E]" />}
              </LiveChatLink>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 transition-colors active:text-[#830283]',
                isActive ? 'text-[#830283]' : 'text-[#5b4768]',
              )}
            >
              {tab.id === 'account' && isAuthenticated ? (
                <UserAvatar src={user?.profileImage} className="h-5 w-5 ring-1 ring-[#C9A86A]" iconClassName="h-5 w-5" />
              ) : (
                <tab.icon className="h-5 w-5" />
              )}
              <span className={cn('text-[10px] font-semibold', isActive && 'font-extrabold text-[#4B004B]')}>{tab.label}</span>
              {isActive && <span className="absolute top-0 h-[3px] w-10 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E]" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
