'use client';

import { useTranslations } from 'next-intl';
import { Truck, Shield, RotateCcw, BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AB_TESTS, useAbVariant } from '@/lib/abTest';

const BADGES = [
  { key: 'genuine',   Icon: BadgeCheck, gradient: 'from-violet-500/15 to-fuchsia-500/5', iconColor: 'text-violet-700 dark:text-violet-300' },
  { key: 'securePay', Icon: Shield,     gradient: 'from-indigo-500/15 to-violet-500/5',  iconColor: 'text-indigo-700 dark:text-indigo-300' },
  { key: 'easyReturn',Icon: RotateCcw,  gradient: 'from-fuchsia-500/15 to-rose-500/5',   iconColor: 'text-fuchsia-700 dark:text-fuchsia-300' },
  { key: 'delivery',  Icon: Truck,      gradient: 'from-purple-500/15 to-violet-500/5',  iconColor: 'text-purple-700 dark:text-purple-300' },
] as const;

export default function TrustBadgeStrip() {
  const t = useTranslations('home.trustBadges');
  const shippingVariant = useAbVariant(AB_TESTS.SHIPPING_BADGE);

  return (
    <div className="border-y border-border/40 bg-card/50">
      <div className="container-tight py-4 sm:py-6">
        <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
          {BADGES.map(({ key, Icon, gradient, iconColor }) => (
            <div key={key} className="flex items-center gap-2.5">
              <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-soft sm:h-10 sm:w-10', gradient)}>
                <Icon className={cn('h-4 w-4 sm:h-5 sm:w-5', iconColor)} />
              </div>
              <span className="text-xs font-medium leading-tight text-foreground sm:text-sm">
                {key === 'delivery' && shippingVariant === 'B' ? 'Fast delivery across Dhaka' : t(key)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
