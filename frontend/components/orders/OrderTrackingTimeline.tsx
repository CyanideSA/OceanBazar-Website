'use client';

import { useId, useMemo, useState } from 'react';
import { useLocale } from 'next-intl';
import {
  Waves,
  Package,
  Ship,
  Truck,
  CheckCircle2,
  Anchor,
  ChevronDown,
  ChevronUp,
  Clock,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const TRACKING_STEP_LABELS = [
  'Order Placed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

export const TRACKING_STEP_LABELS_BN = [
  'অর্ডার গৃহীত',
  'প্রস্তুত হচ্ছে',
  'শিপড হয়েছে',
  'ডেলিভারির পথে',
  'ডেলিভারি সম্পন্ন',
] as const;

export function getFulfillmentTimelineIndex(status: string | undefined | null): number {
  const s = String(status ?? '').toLowerCase();
  if (s === 'cancelled' || s === 'refunded' || s === 'returned') return -1;
  if (s === 'delivered') return 4;
  if (s === 'out_for_delivery' || s === 'in_transit') return 3;
  if (s === 'shipped') return 2;
  if (s === 'processing' || s === 'confirmed') return 1;
  return 0;
}

function formatStepTime(value: string | number | null | undefined, locale: string): string | null {
  if (value == null) return null;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const WAVE_TRACK_D = 'M0,58 C125,30 250,82 375,56 C500,30 625,82 750,56 C875,34 940,68 1000,56';
const STEP_ICONS = [Waves, Package, Ship, Truck, CheckCircle2] as const;

export type TrackingStep = {
  key?: string;
  label?: string;
  completed?: boolean;
  current?: boolean;
  occurredAt?: string | number | null;
  detail?: string | null;
};

export type TrackingEvent = {
  at?: string | number | null;
  type?: string;
  message?: string;
  status?: string;
};

export type TrackingData = {
  cancelled?: boolean;
  currentStepIndex?: number;
  steps?: TrackingStep[];
  events?: TrackingEvent[];
  estimatedDelivery?: string | null;
};

type Props = {
  status?: string | null;
  className?: string;
  tracking?: TrackingData | null;
  estimatedDelivery?: string | null;
};

/** 3D Perspective Luxury Delivery Boat SVG with shaded hull, glowing cabin, gold sail & water reflection */
function Boat3DGraphic({ uid, cancelled }: { uid: string; cancelled: boolean }) {
  return (
    <svg
      viewBox="0 0 96 76"
      className="h-14 w-[4.4rem] sm:h-[4.6rem] sm:w-[5.8rem] drop-shadow-[0_10px_14px_rgba(75,0,75,0.42)]"
      aria-hidden
    >
      <defs>
        <linearGradient id={`hullTop-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={cancelled ? '#9CA3AF' : '#A81C8C'} />
          <stop offset="55%" stopColor={cancelled ? '#6B7280' : '#4B004B'} />
          <stop offset="100%" stopColor={cancelled ? '#4B5563' : '#2C002E'} />
        </linearGradient>
        <linearGradient id={`hullSide-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={cancelled ? '#D1D5DB' : '#F6D68A'} />
          <stop offset="50%" stopColor={cancelled ? '#9CA3AF' : '#D4AF37'} />
          <stop offset="100%" stopColor={cancelled ? '#6B7280' : '#9A742A'} />
        </linearGradient>
        <linearGradient id={`sailMain-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="52%" stopColor="#FBE6F1" />
          <stop offset="100%" stopColor="#E9B8D8" />
        </linearGradient>
        <linearGradient id={`sailAccent-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF5B9E" />
          <stop offset="60%" stopColor="#D9266E" />
          <stop offset="100%" stopColor="#830283" />
        </linearGradient>
        <linearGradient id={`cabin-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F3E7FA" />
        </linearGradient>
        <radialGradient id={`waterGlow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F6D68A" stopOpacity="0.65" />
          <stop offset="60%" stopColor="#D9266E" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#4B004B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Water shimmer & 3D reflection beneath hull */}
      <ellipse cx="48" cy="65" rx="34" ry="6.5" fill={`url(#waterGlow-${uid})`} />
      <path
        d="M15 62 Q32 67 48 63 Q65 67 82 61"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Mast */}
      <rect x="44.5" y="7" width="3" height="36" rx="1.5" fill="#7D5A18" />
      <rect x="45.2" y="7" width="1.1" height="36" rx="0.5" fill="#F8E2A0" opacity="0.85" />

      {/* Top gold pennant flag */}
      <path d="M47 8 L63 12.5 L47 17 Z" fill="#F5C451" />
      <path d="M47 8 L58 11.5 L47 13 Z" fill="#FFF3C4" opacity="0.8" />

      {/* Rear magenta 3D curved sail */}
      <path
        d="M44 13 C28 19 22 30 20 40 L44 39 Z"
        fill={`url(#sailAccent-${uid})`}
        stroke="#4B004B"
        strokeWidth="0.75"
        strokeOpacity="0.35"
      />
      {/* Front cream/rose billowing sail */}
      <path
        d="M47.5 14 C64 20 71 30 73 40 L47.5 39.5 Z"
        fill={`url(#sailMain-${uid})`}
        stroke="#C9A86A"
        strokeWidth="0.9"
      />
      {/* Sail 3D crease highlight */}
      <path d="M51 17 C60 23 65 30 66 38" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />

      {/* 3D Cabin & Parcel Cargo Box */}
      <rect x="29" y="37" width="32" height="10" rx="3" fill={`url(#cabin-${uid})`} stroke="#C9A86A" strokeWidth="0.9" />
      {/* Glowing cabin porthole windows */}
      <circle cx="37" cy="42" r="2.2" fill="#FBBF24" />
      <circle cx="45" cy="42" r="2.2" fill="#FBBF24" />
      <circle cx="53" cy="42" r="2.2" fill="#FBBF24" />
      {/* Mini Blooming Buy parcel box on stern */}
      <rect x="21" y="39" width="9" height="8" rx="1.5" fill="#D97706" stroke="#78350F" strokeWidth="0.7" />
      <path d="M25.5 39 V47 M21 43 H30" stroke="#FDE68A" strokeWidth="1" />

      {/* 3D Boat Hull — upper deck trim (champagne gold) */}
      <path
        d="M11 45 L84 44 C82 48 79 51 75 51 L19 51 C14 51 12 48 11 45 Z"
        fill={`url(#hullSide-${uid})`}
      />
      {/* 3D Boat Hull — deep plum sculpted body */}
      <path
        d="M14 48 L81 47 C77 56 71 61 62 62 L28 62 C19 61 15 55 14 48 Z"
        fill={`url(#hullTop-${uid})`}
      />
      {/* Specular 3D rim light on hull bow */}
      <path
        d="M20 51.5 L75 50.8"
        fill="none"
        stroke="#FCE8B2"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.8"
      />
      {/* Waterline foam spray at bow */}
      <circle cx="81" cy="57" r="2.2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="85" cy="59.5" r="1.4" fill="#FFFFFF" opacity="0.7" />
      <circle cx="15" cy="59" r="1.5" fill="#FFFFFF" opacity="0.65" />
    </svg>
  );
}

export function OrderTrackingTimeline({ status, className, tracking, estimatedDelivery }: Props) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const uid = useId().replace(/:/g, '');
  const gradSky = `bbSky-${uid}`;
  const gradWaveBack = `bbWaveBack-${uid}`;
  const gradWaveMid = `bbWaveMid-${uid}`;
  const gradWaveFront = `bbWaveFront-${uid}`;
  const gradWake = `bbWake-${uid}`;

  const fromApi =
    tracking?.steps != null &&
    Array.isArray(tracking.steps) &&
    tracking.steps.length === TRACKING_STEP_LABELS.length;

  const stageIndex = useMemo(() => {
    if (tracking && typeof tracking.currentStepIndex === 'number') return tracking.currentStepIndex;
    return getFulfillmentTimelineIndex(status);
  }, [tracking, status]);

  const cancelled = useMemo(() => {
    if (tracking && typeof tracking.cancelled === 'boolean') return tracking.cancelled;
    return stageIndex === -1;
  }, [tracking, stageIndex]);

  const effective = cancelled ? 0 : Math.max(0, Math.min(4, stageIndex));
  const progressPct = cancelled ? 0 : (effective / (TRACKING_STEP_LABELS.length - 1)) * 100;
  const dashOffset = 100 - progressPct;
  const boatLeftPct = 9 + (effective / (TRACKING_STEP_LABELS.length - 1)) * 82;

  const defaultLabels = isBn ? TRACKING_STEP_LABELS_BN : TRACKING_STEP_LABELS;
  const labels = useMemo<readonly string[]>(() => {
    if (!fromApi || !tracking?.steps) return defaultLabels;
    return tracking.steps.map((s, i) => (isBn ? TRACKING_STEP_LABELS_BN[i] : s?.label ?? TRACKING_STEP_LABELS[i]));
  }, [fromApi, tracking, defaultLabels, isBn]);

  const [logOpen, setLogOpen] = useState(false);
  const events: TrackingEvent[] =
    tracking?.events && Array.isArray(tracking.events) ? tracking.events : [];

  const estDelivery = tracking?.estimatedDelivery ?? estimatedDelivery ?? null;
  let estDisplay: string | null = null;
  if (estDelivery) {
    const d = new Date(estDelivery);
    if (!Number.isNaN(d.getTime())) {
      estDisplay = d.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    }
  }

  return (
    <div
      className={cn(
        'rounded-[24px] border border-[#E6D3B3] bg-white overflow-hidden shadow-[0_18px_45px_-24px_rgba(75,0,75,0.28)]',
        className
      )}
      aria-label="Order shipment tracking"
    >
      <style>{`
        @keyframes bbBoatFloat3D {
          0%, 100% {
            transform: translate(-50%, -52%) rotate(-2.5deg) scale(1);
          }
          50% {
            transform: translate(-50%, calc(-52% - 6px)) rotate(2.8deg) scale(1.03);
          }
        }
        @keyframes bbWaveDriftSlow {
          0% { transform: translateX(0); }
          50% { transform: translateX(-22px); }
          100% { transform: translateX(0); }
        }
        @keyframes bbWaveDriftFast {
          0% { transform: translateX(0); }
          50% { transform: translateX(26px); }
          100% { transform: translateX(0); }
        }
        .bb-boat-3d {
          animation: bbBoatFloat3D 3.1s ease-in-out infinite;
        }
        .bb-wave-slow {
          animation: bbWaveDriftSlow 7s ease-in-out infinite;
        }
        .bb-wave-fast {
          animation: bbWaveDriftFast 4.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .bb-boat-3d, .bb-wave-slow, .bb-wave-fast {
            animation: none;
          }
        }
      `}</style>

      {/* Top Header Strip */}
      <div className="flex flex-col gap-2.5 border-b border-[#F2E6D0] bg-gradient-to-r from-[#FAF8F4] via-[#FFF8FB] to-[#FAF3E8] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#4B004B]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#830283]">
            <Sparkles className="h-3 w-3 text-[#C9A86A]" />
            {isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Live Shipment Journey'}
          </div>
          <p className="mt-1 text-sm font-bold text-[#2E0030] sm:text-base">
            {cancelled
              ? isBn
                ? 'এই অর্ডারটি বাতিল বা রিটার্ন হয়েছে'
                : 'This order was cancelled or returned'
              : `${isBn ? 'বর্তমান ধাপ:' : 'Current stage:'} ${labels[effective]}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {estDisplay && !cancelled && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D3B3] bg-white px-3 py-1 text-xs font-bold text-[#4B004B] shadow-xs">
              <Clock className="h-3.5 w-3.5 text-[#9A742A]" />
              {isBn ? `সম্ভাব্য ডেলিভারি: ${estDisplay}` : `Est. ${estDisplay}`}
            </span>
          )}
          {cancelled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
              <Anchor className="h-3.5 w-3.5" />
              {isBn ? 'বাতিল' : 'Cancelled'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-3 py-1 text-xs font-bold text-white shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F6D68A] opacity-80" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F6D68A]" />
              </span>
              {isBn ? 'লাইভ আপডেট' : 'Live Updates'}
            </span>
          )}
        </div>
      </div>

      {/* 3D Layered Ocean Wave & Floating Delivery Boat Stage — Visible on BOTH Mobile & Desktop */}
      <div className="relative overflow-hidden bg-gradient-to-b from-[#FDF5FB] via-[#EBF5FF] to-[#D9ECFF] px-2 pt-7 pb-3 sm:px-6 sm:pt-9 sm:pb-4">
        {/* Soft Sun / Gold Halo */}
        <div
          className="pointer-events-none absolute right-8 top-3 h-16 w-16 rounded-full opacity-70 blur-xl sm:right-14 sm:h-20 sm:w-20"
          style={{ background: 'radial-gradient(circle, #FDE68A 0%, #F9A8D4 55%, transparent 100%)' }}
        />

        <div className="relative mx-auto w-full max-w-4xl">
          <svg
            viewBox="0 0 1000 108"
            className="block h-[5.5rem] w-full sm:h-[7.2rem] select-none"
            preserveAspectRatio="none"
            role="presentation"
            aria-hidden
          >
            <defs>
              <linearGradient id={gradSky} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FDF2F8" stopOpacity="0" />
                <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient id={gradWaveBack} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.18" />
              </linearGradient>
              <linearGradient id={gradWaveMid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.22" />
              </linearGradient>
              <linearGradient id={gradWaveFront} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#4B004B" stopOpacity="0.22" />
                <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#830283" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id={gradWake} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#4B004B" />
                <stop offset="55%" stopColor="#D9266E" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>

            {/* Distant 3D ocean swell */}
            <g className="bb-wave-slow">
              <path
                d="M-60,108 V62 C80,38 220,76 360,54 C500,32 640,76 780,54 C900,36 980,68 1060,54 V108 Z"
                fill={`url(#${gradWaveBack})`}
              />
            </g>

            {/* Mid 3D water swell */}
            <g className="bb-wave-fast">
              <path
                d="M-60,108 V72 C90,52 210,88 360,68 C510,48 640,86 790,68 C910,52 990,78 1060,68 V108 Z"
                fill={`url(#${gradWaveMid})`}
              />
            </g>

            {/* Base wave guide path */}
            <path
              d={WAVE_TRACK_D}
              pathLength="100"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.7"
              strokeWidth="4.5"
              strokeLinecap="round"
            />

            {/* Animated sparkling current dashes */}
            <path
              d={WAVE_TRACK_D}
              pathLength="100"
              fill="none"
              stroke="#830283"
              strokeOpacity="0.26"
              className="motion-safe:animate-tracking-wave-flow motion-reduce:animate-none"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="4 10"
            />

            {/* Glowing Progress Wake from Order Placed to Current Boat Position */}
            <path
              d={WAVE_TRACK_D}
              pathLength="100"
              fill="none"
              stroke={`url(#${gradWake})`}
              strokeWidth="5.2"
              strokeLinecap="round"
              strokeDasharray="100"
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.95s cubic-bezier(0.33, 1, 0.68, 1)' }}
            />

            {/* Foreground glossy water lip */}
            <path
              d="M0,108 V88 C180,74 340,98 520,86 C700,74 860,96 1000,84 V108 Z"
              fill={`url(#${gradWaveFront})`}
            />
          </svg>

          {/* 3D Floating Luxury Delivery Boat travelling along the ocean wave */}
          <div
            className={cn(
              'pointer-events-none absolute inset-x-0 top-[44%] h-16 sm:top-[42%] sm:h-20',
              cancelled && 'opacity-50 grayscale'
            )}
          >
            <div
              className="bb-boat-3d absolute top-1/2 transition-[left] duration-1000 ease-out"
              style={{ left: `${boatLeftPct}%` }}
            >
              <Boat3DGraphic uid={uid} cancelled={cancelled} />
            </div>
          </div>
        </div>
      </div>

      {/* 5-Stage Progress Milestones */}
      <div className="p-4 sm:p-6">
        {/* Desktop 5-column horizontal milestones */}
        <div className="hidden sm:grid sm:grid-cols-5 sm:gap-2">
          {TRACKING_STEP_LABELS.map((defaultLabel, i) => {
            const Icon = STEP_ICONS[i];
            const apiStep = fromApi && tracking?.steps ? tracking.steps[i] : null;
            const label = labels[i] ?? defaultLabel;
            const active = fromApi ? Boolean(apiStep?.completed) : !cancelled && i <= effective;
            const current = fromApi ? Boolean(apiStep?.current) : !cancelled && i === effective;
            const timeStr = formatStepTime(apiStep?.occurredAt, locale);

            return (
              <div
                key={defaultLabel}
                className={cn(
                  'flex flex-col items-center text-center transition-all duration-500',
                  active && !cancelled ? 'opacity-100' : 'opacity-45'
                )}
              >
                <div
                  className={cn(
                    'relative mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-all duration-500',
                    current && !cancelled
                      ? 'border-[#F2C96B] bg-gradient-to-br from-[#4B004B] via-[#830283] to-[#D9266E] text-white shadow-[0_10px_22px_-8px_rgba(131,2,131,0.65)] scale-110'
                      : active && !cancelled
                        ? 'border-[#C9A86A] bg-[#FAF5FF] text-[#4B004B] shadow-xs'
                        : 'border-[#E7DDD0] bg-[#FAF8F4] text-[#9A8B9A]'
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                  {current && !cancelled && (
                    <span className="absolute -inset-1 rounded-2xl ring-2 ring-[#D9266E]/30 animate-pulse" />
                  )}
                </div>
                <span
                  className={cn(
                    'text-xs font-extrabold leading-tight',
                    current && !cancelled
                      ? 'text-[#830283]'
                      : active && !cancelled
                        ? 'text-[#2E0030]'
                        : 'text-[#8A7A8A]'
                  )}
                >
                  {label}
                </span>
                {timeStr ? (
                  <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#7A667A] tabular-nums">
                    <Clock className="h-2.5 w-2.5 text-[#C9A86A]" />
                    {timeStr}
                  </span>
                ) : (
                  <span className="mt-1 text-[10px] text-[#B4A6B4]">
                    {active && !cancelled ? '✓' : '—'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Mobile compact 5-step milestone rail */}
        <div className="space-y-3 sm:hidden">
          {TRACKING_STEP_LABELS.map((defaultLabel, i) => {
            const Icon = STEP_ICONS[i];
            const apiStep = fromApi && tracking?.steps ? tracking.steps[i] : null;
            const label = labels[i] ?? defaultLabel;
            const active = fromApi ? Boolean(apiStep?.completed) : !cancelled && i <= effective;
            const current = fromApi ? Boolean(apiStep?.current) : !cancelled && i === effective;
            const timeStr = formatStepTime(apiStep?.occurredAt, locale);
            const isLast = i === TRACKING_STEP_LABELS.length - 1;

            return (
              <div key={defaultLabel} className="relative flex items-start gap-3">
                {!isLast && (
                  <div
                    className={cn(
                      'absolute left-[19px] top-10 bottom-[-14px] w-0.5',
                      active && !cancelled
                        ? 'bg-gradient-to-b from-[#830283] to-[#D9266E]'
                        : 'bg-[#E9DFCE]'
                    )}
                  />
                )}
                <div
                  className={cn(
                    'relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2',
                    current && !cancelled
                      ? 'border-[#F2C96B] bg-gradient-to-br from-[#4B004B] via-[#830283] to-[#D9266E] text-white shadow-md'
                      : active && !cancelled
                        ? 'border-[#C9A86A] bg-[#FAF5FF] text-[#4B004B]'
                        : 'border-[#E7DDD0] bg-[#FAF8F4] text-[#9A8B9A]'
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={2.2} />
                </div>
                <div className="flex-1 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={cn(
                        'text-sm font-bold',
                        current && !cancelled
                          ? 'text-[#830283]'
                          : active && !cancelled
                            ? 'text-[#2E0030]'
                            : 'text-[#8A7A8A]'
                      )}
                    >
                      {label}
                    </p>
                    {current && !cancelled && (
                      <span className="rounded-full bg-[#830283]/10 px-2 py-0.5 text-[10px] font-extrabold text-[#830283]">
                        {isBn ? 'চলমান' : 'Active'}
                      </span>
                    )}
                  </div>
                  {timeStr && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#7A667A]">
                      <Clock className="h-3 w-3 text-[#C9A86A]" /> {timeStr}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Shipment Activity Event Log */}
        {events.length > 0 && (
          <div className="mt-5 border-t border-[#F0E3CC] pt-4">
            <button
              type="button"
              onClick={() => setLogOpen((o) => !o)}
              className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#FAF8F4] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F5EEF8]"
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#4B004B] sm:text-sm sm:normal-case sm:tracking-normal">
                {isBn ? `শিপমেন্ট কার্যকলাপ (${events.length})` : `Shipment activity (${events.length})`}
              </span>
              {logOpen ? (
                <ChevronUp className="h-4 w-4 text-[#830283]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#830283]" />
              )}
            </button>
            {logOpen && (
              <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1 text-sm">
                {[...events].reverse().map((ev, idx) => (
                  <li
                    key={`${ev.at}-${idx}`}
                    className="flex flex-col gap-1 rounded-xl border border-[#EFE2CE] bg-[#FAF8F4]/70 px-3.5 py-2.5 sm:flex-row sm:items-start sm:gap-3"
                  >
                    <span className="shrink-0 text-[11px] font-bold text-[#830283] tabular-nums sm:w-36">
                      {formatStepTime(ev.at, locale) ?? '—'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#2E0030] sm:text-sm">
                        {ev.message ?? ev.type ?? 'Order update'}
                      </p>
                      {ev.status && (
                        <p className="mt-0.5 text-[11px] font-medium capitalize text-[#7A667A]">
                          {ev.status.replace(/_/g, ' ')}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default OrderTrackingTimeline;
