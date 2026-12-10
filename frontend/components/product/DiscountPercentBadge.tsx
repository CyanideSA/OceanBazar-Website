'use client';

import { useEffect } from 'react';
import { cn } from '@/lib/utils';

/**
 * Single discount price-tag: number + % live inside one sale-colored tag.
 */
export default function DiscountPercentBadge({
  percent,
  className,
  size = 'md',
}: {
  percent: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const valid = Number.isFinite(percent) && percent > 0;

  useEffect(() => {
    if (!valid) return;
  }, [valid, percent, size]);

  if (!valid) return null;

  const shell =
    size === 'sm'
      ? 'h-6 min-w-[2.6rem] pl-1.5 pr-2 text-[11px]'
      : size === 'lg'
        ? 'h-8 min-w-[3.4rem] pl-2.5 pr-3 text-sm sm:h-9 sm:text-base'
        : 'h-7 min-w-[2.9rem] pl-2 pr-2.5 text-xs sm:h-7 sm:text-[13px]';

  return (
    <span
      className={cn(
        'discount-tag inline-flex items-center justify-center rounded-full bg-primary font-extrabold tabular-nums tracking-tight text-primary-foreground shadow-sm',
        shell,
        className,
      )}
      aria-label={`${percent}% off`}
      data-ob-discount-badge={String(percent)}
      data-ob-discount-style="tag"
    >
      <span className="leading-none">{percent}%</span>
    </span>
  );
}
