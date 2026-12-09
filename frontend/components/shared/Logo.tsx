'use client';

import Image from 'next/image';
import BrandLockup from '@/components/shared/BrandLockup';
import { BRAND_NAME } from '@/lib/brand';
import { cn } from '@/lib/utils';

/** Bump when replacing public brand files so browsers skip a stale logo. */
export const LOGO_ASSET_VERSION = 'bb1';
export const LOGO_SRC_MASTER_JPG = '/brand/blooming-buy-logo.svg';
export const LOGO_SRC_BRAND = `/brand/blooming-buy-logo.svg?v=${LOGO_ASSET_VERSION}`;
export const LOGO_SRC_TRANSPARENT = LOGO_SRC_BRAND;

export type LogoInteraction = 'brand' | 'footer' | 'none';

interface LogoProps {
  className?: string;
  imageClassName?: string;
  width?: number;
  height?: number;
  src?: string;
  /** Kept for backward compatibility — the lockup is drawn for both themes. */
  variant?: 'light' | 'dark';
  interaction?: LogoInteraction;
  priority?: boolean;
  showTagline?: boolean;
}

export default function Logo({
  className,
  imageClassName,
  width = 200,
  height = 72,
  src,
  variant: _variant,
  interaction = 'brand',
  priority = false,
  showTagline,
}: LogoProps) {
  void _variant;
  void priority;
  const fluid = interaction === 'footer';
  const tagline = showTagline ?? interaction !== 'brand';
  const custom = src && !src.includes('blooming-buy') && !src.includes('ob-brand') && !src.includes('ob-footer');

  return (
    <span
      data-logo-interaction={interaction}
      className={cn(
        'ob-logo inline-flex items-center rounded-2xl bg-[#fbf7fb] px-1.5 py-0.5',
        fluid ? 'h-auto w-full max-w-full shrink' : 'shrink-0',
        className,
      )}
      style={
        fluid
          ? { width: '100%', maxWidth: '100%', aspectRatio: `${width} / ${height}` }
          : { width, height }
      }
    >
      {custom ? (
        <Image
          src={src}
          alt={BRAND_NAME}
          width={width}
          height={height}
          priority={priority}
          unoptimized
          className={cn('ob-logo__img h-full w-full object-contain', imageClassName)}
          style={{ background: 'transparent' }}
        />
      ) : (
        <BrandLockup showTagline={tagline} className={imageClassName} />
      )}
    </span>
  );
}
