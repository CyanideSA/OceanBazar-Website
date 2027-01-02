'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Truck, Shield, RotateCcw, BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AB_TESTS, useAbVariant } from '@/lib/abTest';

const BADGES = [
  { key: 'genuine',   Icon: BadgeCheck, bg: 'bg-[#FAF5FF]', iconColor: 'text-[#4B004B]' },
  { key: 'securePay', Icon: Shield,     bg: 'bg-[#FAF8F4]', iconColor: 'text-[#9A742A]' },
  { key: 'easyReturn',Icon: RotateCcw,  bg: 'bg-[#FAF5FF]', iconColor: 'text-[#830283]' },
  { key: 'delivery',  Icon: Truck,      bg: 'bg-[#FAF8F4]', iconColor: 'text-[#4B004B]' },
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
        return { key: `${label}-${i}`, label, href, Icon: BADGES[i % BADGES.length].Icon, bg: BADGES[i % BADGES.length].bg, iconColor: BADGES[i % BADGES.length].iconColor };
      }).filter((item) => item.label)
    : BADGES.map(({ key, Icon, bg, iconColor }) => ({
        key,
        label: key === 'delivery' && shippingVariant === 'B' ? 'Fast delivery across Dhaka' : t(key),
        href: '',
        Icon,
        bg,
        iconColor,
      }));

  return (
    <div className="border-y border-border/40 bg-card/50">
      <div className="container-tight py-4 sm:py-6">
        <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
          {items.map(({ key, Icon, bg, iconColor, label, href }) => {
            const inner = (
              <>
                <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#EADBC0] sm:h-10 sm:w-10', bg)}>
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
