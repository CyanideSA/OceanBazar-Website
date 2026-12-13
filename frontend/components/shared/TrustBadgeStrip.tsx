'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Truck, Shield, RotateCcw, BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AB_TESTS, useAbVariant } from '@/lib/abTest';

const BADGES = [
  { key: 'genuine',   Icon: BadgeCheck, gradient: 'from-violet-500/15 to-fuchsia-500/5', iconColor: 'text-violet-700 dark:text-violet-300' },
  { key: 'securePay', Icon: Shield,     gradient: 'from-indigo-500/15 to-violet-500/5',  iconColor: 'text-indigo-700 dark:text-indigo-300' },
  { key: 'easyReturn',Icon: RotateCcw,  gradient: 'from-fuchsia-500/15 to-rose-500/5',   iconColor: 'text-fuchsia-700 dark:text-fuchsia-300' },
  { key: 'delivery',  Icon: Truck,      gradient: 'from-purple-500/15 to-violet-500/5',  iconColor: 'text-purple-700 dark:text-purple-300' },
] as const;

type CmsBadge = {
  label?: string;
  labelEn?: string;
  labelBn?: string;
  icon?: string;
  href?: string;
  productId?: string;
  productSlug?: string;
};

export default function TrustBadgeStrip({ badges }: { badges?: unknown }) {
  const t = useTranslations('home.trustBadges');
  const locale = useLocale();
  const shippingVariant = useAbVariant(AB_TESTS.SHIPPING_BADGE);
  const cms = Array.isArray(badges) ? (badges as CmsBadge[]) : [];

  const items = cms.length
    ? cms.map((badge, i) => {
        const label = locale === 'bn'
          ? (badge.labelBn || badge.label || badge.labelEn || '')
          : (badge.labelEn || badge.label || badge.labelBn || '');
        const href = badge.href
          || (badge.productId ? `/${locale}/product/${badge.productId}` : '')
          || (badge.productSlug ? `/${locale}/product/${badge.productSlug}` : '');
        return { key: `${label}-${i}`, label, href, Icon: BADGES[i % BADGES.length].Icon, gradient: BADGES[i % BADGES.length].gradient, iconColor: BADGES[i % BADGES.length].iconColor };
      }).filter((item) => item.label)
    : BADGES.map(({ key, Icon, gradient, iconColor }) => ({
        key,
        label: key === 'delivery' && shippingVariant === 'B' ? 'Fast delivery across Dhaka' : t(key),
        href: '',
        Icon,
        gradient,
        iconColor,
      }));

  return (
    <div className="border-y border-border/40 bg-card/50">
      <div className="container-tight py-4 sm:py-6">
        <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
          {items.map(({ key, Icon, gradient, iconColor, label, href }) => {
            const inner = (
              <>
                <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-soft sm:h-10 sm:w-10', gradient)}>
                  <Icon className={cn('h-4 w-4 sm:h-5 sm:w-5', iconColor)} />
                </div>
                <span className="text-xs font-medium leading-tight text-foreground sm:text-sm">{label}</span>
              </>
            );
            return href ? (
              <Link key={key} href={href} className="flex items-center gap-2.5 rounded-xl transition hover:bg-primary/5">
                {inner}
              </Link>
            ) : (
              <div key={key} className="flex items-center gap-2.5">{inner}</div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
