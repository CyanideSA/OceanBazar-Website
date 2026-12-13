'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { BRAND_NAME } from '@/lib/brand';
import { cn } from '@/lib/utils';

/** Bump when replacing public brand files so browsers skip a stale logo. */
export const LOGO_ASSET_VERSION = 'bb3';

function useDarkHeader() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}
/** Intrinsic size of the trimmed official PNG (alpha bounding box). */
export const LOGO_INTRINSIC = { width: 8126, height: 2510 };
export const LOGO_RATIO = LOGO_INTRINSIC.width / LOGO_INTRINSIC.height;
export const LOGO_SRC_BRAND = `/brand/blooming-buy-logo-960.png?v=${LOGO_ASSET_VERSION}`;
export const LOGO_SRC_DARK = `/brand/blooming-buy-logo-dark-960.png?v=${LOGO_ASSET_VERSION}`;
export const LOGO_SRC_TRANSPARENT = LOGO_SRC_BRAND;
/** @deprecated Official mark is the trimmed PNG. Kept so older imports still resolve. */
export const LOGO_SRC_MASTER_JPG = LOGO_SRC_BRAND;

export type LogoInteraction = 'brand' | 'footer' | 'none';

interface LogoProps {
  className?: string;
  imageClassName?: string;
  width?: number;
  height?: number;
  src?: string;
  /** Kept for backward compatibility — the official PNG is used in both themes. */
  variant?: 'light' | 'dark';
  interaction?: LogoInteraction;
  priority?: boolean;
  /** The official file already includes the tagline. Prop retained for existing call sites. */
  showTagline?: boolean;
}

const WEBP_SRCSET = [
  `/brand/blooming-buy-logo-480.webp?v=${LOGO_ASSET_VERSION} 480w`,
  `/brand/blooming-buy-logo-960.webp?v=${LOGO_ASSET_VERSION} 960w`,
  `/brand/blooming-buy-logo-1600.webp?v=${LOGO_ASSET_VERSION} 1600w`,
].join(', ');

const PNG_SRCSET = [
  `/brand/blooming-buy-logo-480.png?v=${LOGO_ASSET_VERSION} 480w`,
  `/brand/blooming-buy-logo-960.png?v=${LOGO_ASSET_VERSION} 960w`,
  `/brand/blooming-buy-logo-1600.png?v=${LOGO_ASSET_VERSION} 1600w`,
].join(', ');

const DARK_WEBP_SRCSET = [
  `/brand/blooming-buy-logo-dark-480.webp?v=${LOGO_ASSET_VERSION} 480w`,
  `/brand/blooming-buy-logo-dark-960.webp?v=${LOGO_ASSET_VERSION} 960w`,
  `/brand/blooming-buy-logo-dark-1600.webp?v=${LOGO_ASSET_VERSION} 1600w`,
].join(', ');

const DARK_PNG_SRCSET = [
  `/brand/blooming-buy-logo-dark-480.png?v=${LOGO_ASSET_VERSION} 480w`,
  `/brand/blooming-buy-logo-dark-960.png?v=${LOGO_ASSET_VERSION} 960w`,
  `/brand/blooming-buy-logo-dark-1600.png?v=${LOGO_ASSET_VERSION} 1600w`,
].join(', ');

export default function Logo({
  className,
  imageClassName,
  width = 240,
  height,
  src,
  variant: _variant,
  interaction = 'brand',
  priority = false,
  showTagline: _showTagline,
}: LogoProps) {
  void _variant;
  void _showTagline;
  const darkTheme = useDarkHeader();
  const fluid = interaction === 'footer';
  const custom = Boolean(src && !src.includes('blooming-buy') && !src.includes('ob-brand') && !src.includes('ob-footer'));
  const boxW = width;
  const boxH = custom
    ? (height && height > 0 ? height : Math.max(1, Math.round(boxW / LOGO_RATIO)))
    : Math.max(1, Math.round(boxW / LOGO_RATIO));
  const sizes = fluid ? '(min-width: 1024px) 18rem, 70vw' : `${boxW}px`;

  return (
    <span
      data-logo-interaction={interaction}
      className={cn(
        // Ivory plate: the left of the wordmark is black and disappears on a dark bar.
        'ob-logo inline-flex items-center rounded-2xl px-2 py-1',
        darkTheme ? 'bg-transparent' : 'bg-[#fbf7fb]',
        fluid ? 'h-auto w-full max-w-full shrink' : 'shrink-0',
        className,
      )}
      style={
        fluid
          ? { width: '100%', maxWidth: '100%', aspectRatio: `${LOGO_INTRINSIC.width} / ${LOGO_INTRINSIC.height}` }
          : { width: boxW, height: boxH }
      }
    >
      {custom && src ? (
        <Image
          src={src}
          alt={BRAND_NAME}
          width={boxW}
          height={boxH}
          priority={priority}
          unoptimized
          className={cn('ob-logo__img h-full w-full object-contain', imageClassName)}
          style={{ background: 'transparent' }}
        />
      ) : (
        <picture className="block h-full w-full">
          <source type="image/webp" srcSet={darkTheme ? DARK_WEBP_SRCSET : WEBP_SRCSET} sizes={sizes} />
          <img
            src={darkTheme ? LOGO_SRC_DARK : LOGO_SRC_BRAND}
            srcSet={darkTheme ? DARK_PNG_SRCSET : PNG_SRCSET}
            sizes={sizes}
            alt={BRAND_NAME}
            width={LOGO_INTRINSIC.width}
            height={LOGO_INTRINSIC.height}
            decoding="async"
            fetchPriority={priority ? 'high' : 'auto'}
            loading={priority ? 'eager' : 'lazy'}
            className={cn('ob-logo__img h-full w-full object-contain', imageClassName)}
          />
        </picture>
      )}
    </span>
  );
}
