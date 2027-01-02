'use client';

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type CSSProperties,
} from 'react';
import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import { ShoppingBag, Package, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Logo from '@/components/shared/Logo';
import LiveChatLink from '@/components/chat/LiveChatLink';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { AB_TESTS, useAbVariant, trackAbEvent } from '@/lib/abTest';
import { computePhotoshopEffectCss, type PhotoshopBannerEffect } from '@/lib/photoshopEffect';
import { cloudinaryUrl } from '@/lib/mediaUrl';

interface HeroOverlayBox {
  text?: string;
  textEn?: string;
  textBn?: string;
  linkUrl?: string;
  style?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  color?: string;
  bgColor?: string;
  borderRadius?: number | string;
  x?: number;
  y?: number;
  anchor?: string;
  align?: string;
  maxWidthPct?: number | string;
}

interface HeroOverlay extends HeroOverlayBox {
  id?: string;
  type: 'text' | 'button';
  mobile?: HeroOverlayBox;
}

interface HeroSlide {
  imageUrl?: string;
  videoUrl?: string;
  mobileImageUrl?: string;
  mobileVideoUrl?: string;
  mediaType?: 'image' | 'video' | string;
  title?: string;
  subtitle?: string;
  ctaText?: string;
  ctaLink?: string;
  linkUrl?: string;
  overlays?: HeroOverlay[];
  aspectRatio?: string;
  mobileAspectRatio?: string;
  focalX?: number;
  focalY?: number;
  fit?: 'cover' | 'contain' | string;
  bgColor?: string;
  transition?: 'slide' | 'fade' | 'zoom' | 'flip' | 'coverflow' | string;
  slot?: 'main' | 'mid1' | 'mid2' | 'mid3' | 'all' | string;
  effect?: PhotoshopBannerEffect | null;
  enabled?: boolean;
  sortOrder?: number;
}

type HeroInitial = {
  heroSlides?: HeroSlide[];
  defaultBannerRotationMs?: number;
};

/** Default slide frame = 1920×720 (8:3). Per-slide aspectRatio overrides. */
const DEFAULT_ASPECT = '8/3';
const DEFAULT_MOBILE_ASPECT = '4/5';

function parseAspectRatio(raw: string | undefined, fallback: string): { w: number; h: number; paddingPct: number } {
  const src = String(raw || fallback).trim();
  const m = src.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
  const w = m ? Number(m[1]) : 8;
  const h = m ? Number(m[2]) : 3;
  const safeW = w > 0 ? w : 8;
  const safeH = h > 0 ? h : 3;
  return { w: safeW, h: safeH, paddingPct: (safeH / safeW) * 100 };
}

function ensureGoogleFonts(families: string[]) {
  if (typeof document === 'undefined') return;
  const needed = [...new Set(families.filter(Boolean))];
  if (!needed.length) return;
  const id = 'ob-storefront-hero-fonts';
  let link = document.getElementById(id) as HTMLLinkElement | null;
  const familyQuery = needed
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700;800`)
    .join('&');
  const href = `https://fonts.googleapis.com/css2?${familyQuery}&display=swap`;
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}

function legacyOverlays(slide: HeroSlide): HeroOverlay[] {
  if (Array.isArray(slide.overlays)) return slide.overlays;
  const out: HeroOverlay[] = [];
  if (slide.title) {
    out.push({
      type: 'text',
      text: slide.title,
      fontFamily: 'Inter',
      fontSize: 48,
      fontWeight: 800,
      color: '#ffffff',
      x: 8,
      y: 28,
    });
  }
  if (slide.subtitle) {
    out.push({
      type: 'text',
      text: slide.subtitle,
      fontFamily: 'Inter',
      fontSize: 18,
      fontWeight: 500,
      color: '#ffffff',
      x: 8,
      y: 42,
    });
  }
  if (slide.ctaText || slide.ctaLink) {
    out.push({
      type: 'button',
      text: slide.ctaText || 'Shop Now',
      linkUrl: slide.ctaLink || slide.linkUrl || undefined,
      fontFamily: 'Inter',
      fontSize: 16,
      fontWeight: 700,
      color: '#0a5d61',
      bgColor: '#ffffff',
      x: 8,
      y: 58,
    });
  }
  return out;
}

/**
 * Scale overlay type to the live frame vs a ~desktop admin canvas (~900px wide).
 * Avoid clamp() for Safari 12; keep buttons readable on iPhone 7 (~375px).
 */
function overlayScale(frameWidth: number): number {
  const w = frameWidth || 375;
  return Math.min(1, Math.max(0.72, w / 900));
}

function anchorTransform(anchor?: string): string | undefined {
  const key = String(anchor || 'top-left').toLowerCase().replace(/[\s_]+/g, '-');
  const map: Record<string, string> = {
    'top-left': '',
    tl: '',
    'top-center': 'translate(-50%, 0)',
    tc: 'translate(-50%, 0)',
    'top-right': 'translate(-100%, 0)',
    tr: 'translate(-100%, 0)',
    'center-left': 'translate(0, -50%)',
    'middle-left': 'translate(0, -50%)',
    cl: 'translate(0, -50%)',
    center: 'translate(-50%, -50%)',
    middle: 'translate(-50%, -50%)',
    cc: 'translate(-50%, -50%)',
    'center-right': 'translate(-100%, -50%)',
    'middle-right': 'translate(-100%, -50%)',
    cr: 'translate(-100%, -50%)',
    'bottom-left': 'translate(0, -100%)',
    bl: 'translate(0, -100%)',
    'bottom-center': 'translate(-50%, -100%)',
    bc: 'translate(-50%, -100%)',
    'bottom-right': 'translate(-100%, -100%)',
    br: 'translate(-100%, -100%)',
  };
  return map[key] || undefined;
}

function overlayCopy(ov: HeroOverlay, locale: string): string {
  const isBn = locale === 'bn' || locale.startsWith('bn-');
  if (isBn) {
    const bn = ov.textBn?.trim();
    if (bn) return ov.textBn || bn;
    return ov.text || ov.textEn || '';
  }
  const en = ov.textEn?.trim();
  if (en) return ov.textEn || en;
  return ov.text || '';
}

function resolveOverlay(ov: HeroOverlay, isMobile: boolean): HeroOverlay {
  if (!isMobile || !ov.mobile || typeof ov.mobile !== 'object') return ov;
  return {
    ...ov,
    ...ov.mobile,
    id: ov.id,
    type: ov.type,
    mobile: undefined,
  };
}

function maxWidthOf(ov: HeroOverlay): string | undefined {
  if (ov.maxWidthPct == null || ov.maxWidthPct === '') {
    return ov.type === 'button' ? undefined : '90%';
  }
  const width = Number(ov.maxWidthPct);
  if (!Number.isFinite(width)) return ov.type === 'button' ? undefined : '90%';
  return `${Math.min(100, Math.max(8, width))}%`;
}

function lightInk(color?: string): boolean {
  const raw = (color || '#ffffff').trim();
  const match = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return true;
  let hex = match[1];
  if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

function textAlignOf(align: string | undefined, type: HeroOverlay['type']): CSSProperties['textAlign'] {
  if (align === 'left' || align === 'center' || align === 'right' || align === 'start' || align === 'end') return align;
  return type === 'button' ? 'center' : 'left';
}

function buttonChrome(ov: HeroOverlay, padY: number, padX: number): CSSProperties {
  const styleName = String(ov.style || 'solid').toLowerCase();
  const color = ov.color || '#4B004B';
  const bg = ov.bgColor || '#ffffff';
  const explicit = ov.borderRadius != null && ov.borderRadius !== '';
  const radius = explicit ? Number(ov.borderRadius) : styleName === 'pill' ? 999 : 12;
  const borderRadius = Number.isFinite(radius) ? radius : 12;
  const base: CSSProperties = {
    display: 'inline-block',
    borderRadius,
    padding: `${padY}px ${padX}px`,
    textDecoration: 'none',
    textAlign: textAlignOf(ov.align, 'button'),
    zIndex: 11,
  };
  if (styleName === 'outline') {
    return { ...base, background: 'transparent', color, border: `2px solid ${color}`, boxShadow: 'none' };
  }
  if (styleName === 'ghost') {
    return { ...base, background: 'transparent', color, border: 'none', boxShadow: 'none' };
  }
  return {
    ...base,
    background: bg,
    color,
    border: 'none',
    borderRadius: styleName === 'pill' && !explicit ? 999 : borderRadius,
    boxShadow: '0 4px 14px rgba(75, 0, 75, 0.18)',
  };
}

function SlideOverlays({
  slide,
  locale,
  frameWidth,
}: {
  slide: HeroSlide;
  locale: string;
  frameWidth: number;
}) {
  const overlays = legacyOverlays(slide);
  const scale = overlayScale(frameWidth);
  const isMobile = frameWidth < 640;

  return (
    <div
      className="ob-hero-overlays"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10 }}
    >
      {overlays.map((raw, i) => {
        const ov = resolveOverlay(raw, isMobile);
        const label = overlayCopy(ov, locale);
        const fontPx = Math.max(11, Math.round((Number(ov.fontSize) || 16) * scale));
        const padY = Math.max(6, Math.round(10 * scale));
        const padX = Math.max(12, Math.round(20 * scale));
        const style: CSSProperties = {
          position: 'absolute',
          left: `${Number(ov.x) || 0}%`,
          top: `${Number(ov.y) || 0}%`,
          transform: anchorTransform(ov.anchor),
          fontFamily: `"${ov.fontFamily || 'Inter'}", system-ui, -apple-system, sans-serif`,
          fontSize: `${fontPx}px`,
          fontWeight: Number(ov.fontWeight) || 600,
          color: ov.color || '#fff',
          maxWidth: maxWidthOf(ov),
          lineHeight: 1.25,
          textAlign: textAlignOf(ov.align, ov.type),
          textShadow: ov.type === 'text' && lightInk(ov.color) ? '0 1px 3px rgba(0,0,0,0.45)' : undefined,
        };
        if (ov.type === 'button') {
          const href = ov.linkUrl || `/${locale}/products`;
          return (
            <a
              key={ov.id || `btn-${i}`}
              href={href}
              className="ob-hero-overlay-btn"
              style={{ ...style, ...buttonChrome(ov, padY, padX) }}
            >
              {label || 'Shop Now'}
            </a>
          );
        }
        return (
          <div
            key={ov.id || `txt-${i}`}
            className="ob-hero-overlay-text"
            style={{ ...style, zIndex: 11, whiteSpace: 'pre-wrap' }}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
}

export default function HeroSection({
  initial,
  slot = 'main',
  initialSlideOffset = 0,
}: {
  initial?: HeroInitial;
  slot?: 'main' | 'mid1' | 'mid2' | 'mid3';
  initialSlideOffset?: number;
}) {
  const t = useTranslations('home.hero');
  const locale = useLocale();
  const heroVariant = useAbVariant(AB_TESTS.HERO_BANNER);
  const [current, setCurrent] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [frameWidth, setFrameWidth] = useState(375);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const autoplayLock = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { settings } = useStorefrontSettings(
    initial?.heroSlides?.length
      ? { heroSlides: initial.heroSlides, defaultBannerRotationMs: initial.defaultBannerRotationMs }
      : undefined,
  );

  const slides: HeroSlide[] = useMemo(() => {
    const slotKey =
      slot === 'mid1'
        ? 'heroSlidesMid1'
        : slot === 'mid2'
          ? 'heroSlidesMid2'
          : slot === 'mid3'
            ? 'heroSlidesMid3'
            : 'heroSlides';

    const remoteSlot = (settings as Record<string, unknown> | undefined)?.[slotKey];
    const raw = (Array.isArray(remoteSlot) && remoteSlot.length > 0
      ? remoteSlot
      : Array.isArray(initial?.heroSlides) && initial.heroSlides.length > 0
        ? initial.heroSlides
        : []) as HeroSlide[];

    const enabled = [...raw]
      .filter((s) => s && s.enabled !== false && (s.imageUrl || s.videoUrl || s.mobileImageUrl || s.mobileVideoUrl))
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));

    if (enabled.length === 0) return [];
    if (initialSlideOffset > 0 && enabled.length > 1) {
      const shift = initialSlideOffset % enabled.length;
      return [...enabled.slice(shift), ...enabled.slice(0, shift)];
    }
    return enabled;
  }, [settings, initial?.heroSlides, slot, initialSlideOffset]);
  const rotationMs = settings?.defaultBannerRotationMs || initial?.defaultBannerRotationMs || 6000;
  const hasSlides = slides.length > 0;
  const transitionRaw = String(slides[current]?.transition || slides[0]?.transition || 'slide').toLowerCase();
  const activeTransition: 'slide' | 'fade' | 'zoom' | 'flip' | 'coverflow' =
    transitionRaw === 'fade' ||
    transitionRaw === 'zoom' ||
    transitionRaw === 'flip' ||
    transitionRaw === 'coverflow'
      ? transitionRaw
      : 'slide';
  // Same consistent transition on BOTH desktop and phone view
  const useStackedDesktopTransition = mounted && activeTransition !== 'slide';

  const fontFamilies = useMemo(() => {
    const fams: string[] = [];
    for (const s of slides) {
      for (const o of legacyOverlays(s)) {
        if (o.fontFamily) fams.push(o.fontFamily);
        if (o.mobile?.fontFamily) fams.push(o.mobile.fontFamily);
      }
    }
    return fams;
  }, [slides]);

  useEffect(() => {
    ensureGoogleFonts(fontFamilies);
  }, [fontFamilies]);

  const measureFrame = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const w = el.clientWidth || window.innerWidth || 375;
    setFrameWidth(w);
  }, []);

  useEffect(() => {
    measureFrame();
    window.addEventListener('resize', measureFrame);
    return () => window.removeEventListener('resize', measureFrame);
  }, [measureFrame, hasSlides]);

  const scrollToIndex = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      if (slides.length === 0) return;
      const i = ((index % slides.length) + slides.length) % slides.length;
      setCurrent(i);
      const el = trackRef.current;
      if (el && !useStackedDesktopTransition) {
        const width = el.clientWidth || 1;
        el.scrollTo({ left: width * i, behavior });
      }
    },
    [slides.length, useStackedDesktopTransition],
  );

  const next = useCallback(() => {
    scrollToIndex(current + 1);
    void trackAbEvent(AB_TESTS.HERO_BANNER, 'hero_next', { metadata: { variant: heroVariant } });
  }, [current, scrollToIndex, heroVariant]);

  const prev = useCallback(() => {
    scrollToIndex(current - 1);
    void trackAbEvent(AB_TESTS.HERO_BANNER, 'hero_prev', { metadata: { variant: heroVariant } });
  }, [current, scrollToIndex, heroVariant]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
  }, [mounted]);

  // Keep `current` in sync when the user swipes (works even if autoplay JS is slow).
  useEffect(() => {
    const el = trackRef.current;
    if (!el || slides.length < 2) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const width = el.clientWidth || 1;
        const idx = Math.round(el.scrollLeft / width);
        if (idx !== current && idx >= 0 && idx < slides.length) setCurrent(idx);
        autoplayLock.current = true;
        window.setTimeout(() => {
          autoplayLock.current = false;
        }, 400);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [slides.length, current]);

  // Autoplay for every visitor with 2+ slides (works for both slide & custom transitions).
  useEffect(() => {
    if (!mounted || slides.length <= 1 || prefersReducedMotion) return;
    const id = window.setInterval(() => {
      if (autoplayLock.current) return;
      if (useStackedDesktopTransition) {
        setCurrent((prevIdx) => (prevIdx + 1) % slides.length);
        return;
      }
      const el = trackRef.current;
      if (!el) return;
      const width = el.clientWidth || 1;
      const idx = Math.round(el.scrollLeft / width);
      const nextIdx = (idx + 1) % slides.length;
      el.scrollTo({ left: width * nextIdx, behavior: 'smooth' });
      setCurrent(nextIdx);
    }, rotationMs);
    return () => window.clearInterval(id);
  }, [mounted, slides.length, rotationMs, prefersReducedMotion, useStackedDesktopTransition]);


  /* ─── Carousel Hero (admin-configured slides — identical look & frame on Desktop & Phone) ─── */
  if (hasSlides) {
    const activeDesktopSlide = slides[current] || slides[0];
    const desktopStageAspect = parseAspectRatio(activeDesktopSlide?.aspectRatio || DEFAULT_ASPECT, DEFAULT_ASPECT);

    return (
      <section
        className="ob-hero-section relative w-full overflow-visible px-3 pt-3 pb-7 md:px-[1in] md:pt-5 md:pb-12"
        data-ob-hero-slot={slot}
        data-ob-hero-slides={String(slides.length)}
        data-ob-hero-ssr={String(Boolean(initial?.heroSlides?.length))}
        data-ob-hero-fit="cover-8-3"
        data-ob-hero-transition={activeTransition}
        data-ob-hero-js={mounted ? '1' : '0'}
        data-ob-hero-variant={heroVariant}
        style={{ position: 'relative', width: '100%', backgroundColor: '#FAF8F4' }}
      >
        {/* Unified Luxury Frame: rounded + crisp dark shadow on BOTH Phone and Desktop */}
        <div
          className="relative w-full overflow-hidden rounded-[18px] shadow-[0_18px_40px_-8px_rgba(12,4,22,0.44),0_8px_18px_-6px_rgba(75,0,75,0.24)] ring-1 ring-black/15 md:rounded-[28px] md:shadow-[0_28px_60px_-10px_rgba(12,4,22,0.52),0_12px_26px_-8px_rgba(75,0,75,0.28)]"
          style={useStackedDesktopTransition ? { perspective: '1400px' } : undefined}
        >
        <div
          ref={trackRef}
          className="ob-hero-track"
          style={
            useStackedDesktopTransition
              ? {
                  position: 'relative',
                  width: '100%',
                  aspectRatio: `${desktopStageAspect.w} / ${desktopStageAspect.h}`,
                  maxHeight: '78vh',
                  overflow: 'hidden',
                  backgroundColor: activeDesktopSlide?.bgColor || '#FAF8F4',
                }
              : {
                  display: 'flex',
                  width: '100%',
                  overflowX: 'auto',
                  overflowY: 'hidden',
                  scrollSnapType: 'x mandatory',
                  WebkitOverflowScrolling: 'touch',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  maxHeight: '78vh',
                  transition: 'height 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                }
          }
        >
          {slides.map((s, i) => {
            // Identical landscape aspect ratio & slide artwork on both desktop and phone
            const aspect = parseAspectRatio(s.aspectRatio || DEFAULT_ASPECT, DEFAULT_ASPECT);
            const fit = (s.fit === 'contain' ? 'contain' : 'cover') as 'cover' | 'contain';
            const fx = Number.isFinite(Number(s.focalX)) ? Number(s.focalX) : 50;
            const fy = Number.isFinite(Number(s.focalY)) ? Number(s.focalY) : 50;
            const bg = s.bgColor || '#FAF8F4';
            const videoSrc = s.videoUrl || s.mobileVideoUrl;
            const rawImageSrc = s.imageUrl || s.mobileImageUrl;
            const imageSrc = rawImageSrc ? (cloudinaryUrl(rawImageSrc, { width: 1600 }) || rawImageSrc) : rawImageSrc;
            const useVideo = Boolean((s.mediaType === 'video' || videoSrc) && videoSrc);

            const isActiveSlide = i === current;
            const stackedStyle: CSSProperties | undefined = useStackedDesktopTransition
              ? {
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  backgroundColor: bg,
                  zIndex: isActiveSlide ? 2 : 1,
                  pointerEvents: isActiveSlide ? 'auto' : 'none',
                  opacity: isActiveSlide ? 1 : 0,
                  transition:
                    activeTransition === 'zoom'
                      ? 'opacity 800ms ease, transform 900ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : activeTransition === 'flip'
                        ? 'opacity 650ms ease, transform 750ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : activeTransition === 'coverflow'
                          ? 'opacity 650ms ease, transform 700ms cubic-bezier(0.22, 1, 0.36, 1)'
                          : 'opacity 750ms ease-in-out',
                  transform:
                    activeTransition === 'zoom'
                      ? isActiveSlide
                        ? 'scale(1)'
                        : 'scale(1.08)'
                      : activeTransition === 'flip'
                        ? isActiveSlide
                          ? 'rotateY(0deg) scale(1)'
                          : 'rotateY(-22deg) scale(0.94)'
                        : activeTransition === 'coverflow'
                          ? isActiveSlide
                            ? 'translateX(0) scale(1)'
                            : i < current
                              ? 'translateX(-12%) scale(0.92)'
                              : 'translateX(12%) scale(0.92)'
                          : 'none',
                }
              : undefined;

            return (
            <div
              key={i}
              className="ob-hero-slide"
              style={
                stackedStyle || {
                  position: 'relative',
                  flex: '0 0 100%',
                  width: '100%',
                  maxWidth: '100%',
                  scrollSnapAlign: 'start',
                  scrollSnapStop: 'always',
                  backgroundColor: bg,
                  aspectRatio: `${aspect.w} / ${aspect.h}`,
                  maxHeight: '78vh',
                }
              }
              aria-hidden={mounted ? i !== current : i !== 0}
            >
              <div aria-hidden style={{ width: '100%', paddingTop: `${aspect.paddingPct}%` }} />
              {useVideo && videoSrc ? (
                <video
                  src={videoSrc}
                  poster={imageSrc || undefined}
                  className="ob-hero-img"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: fit,
                    objectPosition: `${fx}% ${fy}%`,
                    background: bg,
                  }}
                />
              ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={imageSrc}
                alt={s.title || `Banner ${i + 1}`}
                className="ob-hero-img"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: fit,
                  objectPosition: `${fx}% ${fy}%`,
                  background: bg,
                }}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                decoding="async"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.visibility = 'hidden';
                }}
              />
              )}
              {/* Photoshop Multi-Stop Gradient / Blur / Transparency Effect Layer */}
              {(() => {
                const slideFx = computePhotoshopEffectCss(s.effect);
                if (!slideFx.active) return null;
                return (
                  <>
                    {slideFx.hasBlur && imageSrc && !useVideo && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-[4] overflow-hidden"
                        style={
                          slideFx.blurMask
                            ? { maskImage: slideFx.blurMask, WebkitMaskImage: slideFx.blurMask }
                            : undefined
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imageSrc}
                          alt=""
                          className="h-full w-full scale-[1.06]"
                          style={{
                            objectFit: fit,
                            objectPosition: `${fx}% ${fy}%`,
                            filter: `blur(${slideFx.blurPx}px)`,
                          }}
                        />
                        {slideFx.blurTintGradient && (
                          <div className="absolute inset-0" style={{ background: slideFx.blurTintGradient }} />
                        )}
                      </div>
                    )}
                    {slideFx.hasColorOverlay && slideFx.colorGradient && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-[5]"
                        style={{ background: slideFx.colorGradient }}
                      />
                    )}
                  </>
                );
              })()}
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  background: 'linear-gradient(to top, rgba(0,0,0,0.22), transparent 50%)',
                  pointerEvents: 'none',
                }}
              />
              {legacyOverlays(s).length > 0 ? (
                <SlideOverlays slide={s} locale={locale} frameWidth={frameWidth} />
              ) : s.linkUrl ? (
                <a
                  href={
                    /^https?:\/\//i.test(s.linkUrl)
                      ? s.linkUrl
                      : s.linkUrl.startsWith('/en/') || s.linkUrl.startsWith('/bn/')
                        ? s.linkUrl.replace(/^\/(en|bn)\b/, `/${locale}`)
                        : s.linkUrl.startsWith('/')
                          ? `/${locale}${s.linkUrl}`
                          : `/${locale}/${s.linkUrl}`
                  }
                  aria-label={s.title || `Explore banner ${i + 1}`}
                  className="absolute inset-0 z-[8] block"
                />
              ) : null}
            </div>
            );
          })}
        </div>

        <style>{`
          .ob-hero-track::-webkit-scrollbar { display: none; height: 0; }
        `}</style>

        {slides.length > 1 && (
          <>
            <div
              className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5 sm:bottom-4 sm:right-5 sm:gap-2"
              style={{ position: 'absolute', zIndex: 20 }}
            >
              <button
                type="button"
                onClick={prev}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#1B071C]/65 text-white backdrop-blur-sm transition hover:bg-[#4B004B] sm:h-10 sm:w-10"
                aria-label="Previous slide"
              >
                <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <button
                type="button"
                onClick={next}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#1B071C]/65 text-white backdrop-blur-sm transition hover:bg-[#4B004B] sm:h-10 sm:w-10"
                aria-label="Next slide"
              >
                <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>
            <div
              className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2 sm:bottom-5"
              style={{
                position: 'absolute',
                zIndex: 20,
                bottom: frameWidth < 640 ? 10 : 18,
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
              }}
            >
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => scrollToIndex(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  style={{
                    height: 8,
                    width: i === current ? 24 : 8,
                    borderRadius: 999,
                    border: 'none',
                    background: i === current ? '#fff' : 'rgba(255,255,255,0.45)',
                    padding: 0,
                    cursor: 'pointer',
                    marginLeft: i === 0 ? 0 : 8,
                    transition: prefersReducedMotion ? undefined : 'width 0.35s ease, background-color 0.35s ease',
                  }}
                />
              ))}
            </div>
          </>
        )}
        </div>
      </section>
    );
  }

  /* Mid-page hero sections stay hidden until the admin places slides in them */
  if (slot !== 'main') return null;

  /* ─── Fallback editorial hero (only for main top slot) ─── */
  if (slot !== 'main') return null;
  return (
    <section className="relative overflow-hidden">
      <div className="container-tight relative grid items-center gap-8 py-8 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:py-20">
        <div className="max-w-xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-primary">{t('eyebrow')}</p>
          <h1 className="font-display mt-3 text-[2.4rem] leading-[1.05] text-foreground sm:text-6xl">
            {t('title')}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-lg">
            {t('subtitle')}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row">
            <Link
              href={`/${locale}/products`}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-glow-primary transition hover:brightness-110 sm:w-auto"
            >
              <ShoppingBag className="h-5 w-5" />
              {t('shopNow')}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <LiveChatLink
              href={`/${locale}/chat`}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full border border-primary/25 bg-white/80 px-6 py-3.5 text-sm font-semibold text-foreground shadow-soft transition hover:border-primary/50 sm:w-auto"
            >
              {t('messageUs')}
            </LiveChatLink>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className="rounded-full bg-white/70 px-3 py-1 shadow-soft">Nails</span>
            <span className="rounded-full bg-white/70 px-3 py-1 shadow-soft">Tops</span>
            <span className="rounded-full bg-white/70 px-3 py-1 shadow-soft">Sheet masks / শিট মাস্ক</span>
            <Link href={`/${locale}/wholesale`} className="inline-flex items-center gap-1 px-2 py-1 font-semibold text-primary">
              <Package className="h-3.5 w-3.5" />
              {t('wholesaleHub')}
            </Link>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-md">
          <div className="rounded-[2rem] border border-white/80 bg-white/75 p-4 shadow-soft-lg sm:p-6">
            <Logo width={440} priority interaction="none" />
          </div>
        </div>
      </div>
    </section>
  );
}
