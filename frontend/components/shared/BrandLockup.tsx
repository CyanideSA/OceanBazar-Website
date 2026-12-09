'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  /** Header mark omits the tagline so it fits a short bar. */
  showTagline?: boolean;
  title?: string;
};

/**
 * Vector reconstruction of the Blooming Buy lockup: script wordmark,
 * butterfly perched on a heart flourish, serif tagline.
 * The supplied PNG masters were not on disk in this workspace, so the
 * mark is drawn here and also saved under public/brand/.
 */
export default function BrandLockup({ className, showTagline = true, title = 'Blooming Buy' }: Props) {
  const uid = useId().replace(/:/g, '');
  const script = `bb-script-${uid}`;
  const flourish = `bb-flourish-${uid}`;
  const wing = `bb-wing-${uid}`;
  const wingDeep = `bb-wing-deep-${uid}`;

  return (
    <svg
      viewBox={showTagline ? '0 0 880 300' : '0 0 880 230'}
      role="img"
      aria-label={title}
      className={cn('h-full w-full overflow-visible', className)}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={script} x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0%" stopColor="#140910" />
          <stop offset="38%" stopColor="#6b215f" />
          <stop offset="68%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#312e81" />
        </linearGradient>
        <linearGradient id={flourish} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1c1024" />
          <stop offset="48%" stopColor="#7e22ce" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient id={wing} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e9d5ff" />
          <stop offset="40%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={wingDeep} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#581c87" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
      </defs>

      <path
        d="M28 132 C 150 36, 280 168, 392 118 C 430 100, 454 78, 470 96 C 530 28, 700 8, 846 108 C 900 150, 760 36, 668 78"
        fill="none"
        stroke={`url(#${flourish})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />

      <g transform="translate(430 78)">
        <path
          d="M16 18 C16 8 28 6 28 16 C28 6 40 8 40 18 C40 30 28 40 28 40 C28 40 16 30 16 18 Z"
          fill="#a21caf"
        />
        <path
          d="M0 8 C-6 -16 -36 -28 -46 -8 C-54 10 -28 18 -6 6 Z"
          fill={`url(#${wing})`}
        />
        <path
          d="M4 8 C10 -16 40 -28 50 -8 C58 10 32 18 10 6 Z"
          fill={`url(#${wing})`}
        />
        <path d="M-2 10 C-18 14 -30 32 -20 40 C-8 48 -2 26 0 16 Z" fill={`url(#${wingDeep})`} />
        <path d="M6 10 C22 14 34 32 24 40 C12 48 6 26 4 16 Z" fill={`url(#${wingDeep})`} />
        <path d="M-16 -2 C-28 -6 -34 2 -28 8" fill="none" stroke="#f5e9ff" strokeWidth="0.7" opacity="0.7" />
        <path d="M20 -2 C32 -6 38 2 32 8" fill="none" stroke="#f5e9ff" strokeWidth="0.7" opacity="0.7" />
        <ellipse cx="2" cy="14" rx="2.1" ry="14" fill="#3b0764" />
        <path d="M0 2 C-8 -14 -6 -24 -1 -18" fill="none" stroke="#3b0764" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M4 2 C12 -14 10 -24 5 -18" fill="none" stroke="#3b0764" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="-1.2" cy="-18.5" r="1.35" fill="#3b0764" />
        <circle cx="5.2" cy="-18.5" r="1.35" fill="#3b0764" />
      </g>

      <text
        x="440"
        y="196"
        textAnchor="middle"
        fill={`url(#${script})`}
        style={{
          fontFamily: 'var(--font-script), "Great Vibes", "Segoe Script", cursive',
          fontSize: '118px',
        }}
      >
        Blooming Buy
      </text>

      {showTagline ? (
        <text
          x="440"
          y="252"
          textAnchor="middle"
          fill="#3b3144"
          style={{
            fontFamily: 'var(--font-display), "Playfair Display", Georgia, serif',
            fontSize: '22px',
            letterSpacing: '0.42em',
          }}
        >
          QUALITY &amp; INTEGRITY
        </text>
      ) : null}
    </svg>
  );
}
