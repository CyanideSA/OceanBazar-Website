'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { cloudinaryUrl, cloudinaryVideoPosterUrl, getMediaUrl } from '@/lib/mediaUrl';
import type { ProductImage } from '@/types';
import { cn } from '@/lib/utils';

/** Lens square size (px) over the main image */
const LENS = 100;
/** Floating zoom box size (px) */
const ZOOM_BOX = 320;
/** Gap between cursor and the floating zoom box */
const FLOAT_OFFSET = 16;
/** Scale factor: how many times bigger the zoomed image is */
const SCALE = ZOOM_BOX / LENS;

interface Props {
  images: ProductImage[];
  title: string;
  activeIndex: number;
  onSelectIndex: (i: number) => void;
}

export default function ProductZoomGallery({ images, title, activeIndex, onSelectIndex }: Props) {
  const imgRef = useRef<HTMLImageElement>(null);

  /* Zoom state */
  const [zooming, setZooming]   = useState(false);
  const [lightbox, setLightbox] = useState(false);
  /* lens position in page coords */
  const [lensPage, setLensPage] = useState({ x: 0, y: 0 });
  /* floating zoom box position in viewport */
  const [floatPos, setFloatPos] = useState({ x: 0, y: 0 });
  /* fraction (0‒1) of cursor within the image */
  const [fraction, setFraction] = useState({ x: 0, y: 0 });
  /* image natural / rendered dimensions */
  const [imgRect, setImgRect] = useState({ left: 0, top: 0, w: 0, h: 0 });

  /* ── Touch / swipe ── */
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartY.current);
    touchStartX.current = null; touchStartY.current = null;
    if (Math.abs(dx) < 30 || dy > Math.abs(dx)) return;
    if (dx < 0) onSelectIndex(Math.min(activeIndex + 1, images.length - 1));
    else        onSelectIndex(Math.max(activeIndex - 1, 0));
  };

  const current = images[activeIndex];
  const isVideo = current?.mediaType === 'video';
  const src = current?.url ? getMediaUrl(current.url) : '';
  const activePoster = isVideo ? cloudinaryVideoPosterUrl(current?.url, { width: 1200, height: 1200, crop: 'fill' }) : '';

  /* Recalculate image bounding rect */
  const measureImg = useCallback(() => {
    const el = imgRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setImgRect({ left: r.left, top: r.top, w: r.width, h: r.height });
  }, []);

  /* Re-measure on resize/scroll */
  useEffect(() => {
    window.addEventListener('resize', measureImg);
    window.addEventListener('scroll', measureImg, { passive: true });
    return () => {
      window.removeEventListener('resize', measureImg);
      window.removeEventListener('scroll', measureImg);
    };
  }, [measureImg]);

  /* Reset zoom when image changes */
  useEffect(() => { setZooming(false); }, [activeIndex]);

  /* Auto-advance product media every 7 seconds with smooth fade-in / fade-out */
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (images.length <= 1 || zooming || lightbox || hovered) return;
    const id = window.setInterval(() => {
      onSelectIndex((activeIndex + 1) % images.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [images.length, activeIndex, onSelectIndex, zooming, lightbox, hovered]);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isVideo) return;
      const el = imgRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();

      /* cursor relative to the image */
      const rx = e.clientX - r.left;
      const ry = e.clientY - r.top;
      if (rx < 0 || ry < 0 || rx > r.width || ry > r.height) { setZooming(false); return; }

      /* lens clamped inside image */
      const half = LENS / 2;
      const lx = Math.max(0, Math.min(rx - half, r.width  - LENS));
      const ly = Math.max(0, Math.min(ry - half, r.height - LENS));

      /* fraction used to translate the zoomed image */
      const fx = lx / (r.width  - LENS);
      const fy = ly / (r.height - LENS);

      /* floating box position — prefer right of cursor, flip left if near edge */
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let bx = e.clientX + FLOAT_OFFSET;
      let by = e.clientY - ZOOM_BOX / 2;
      if (bx + ZOOM_BOX > vw - 8) bx = e.clientX - FLOAT_OFFSET - ZOOM_BOX;
      by = Math.max(8, Math.min(by, vh - ZOOM_BOX - 8));

      setImgRect({ left: r.left, top: r.top, w: r.width, h: r.height });
      setLensPage({ x: r.left + lx + window.scrollX, y: r.top + ly + window.scrollY });
      setFloatPos({ x: bx, y: by });
      setFraction({ x: fx, y: fy });
      setZooming(true);
    },
    [isVideo]
  );

  /* Zoomed-image offset: how much to shift the image so the lens area is centred */
  const zoomed = {
    w: imgRect.w * SCALE,
    h: imgRect.h * SCALE,
    tx: -fraction.x * (imgRect.w * SCALE - ZOOM_BOX),
    ty: -fraction.y * (imgRect.h * SCALE - ZOOM_BOX),
  };

  return (
    <div className="space-y-3">
      {/* ── Main media stage with 7s fade-in / fade-out transitions ── */}
      <div
        className={cn(
          'relative aspect-square w-full overflow-hidden rounded-[24px] border-2 border-[#EFE1C6] bg-white shadow-[0_14px_38px_-16px_rgba(75,0,75,0.18)]',
          !isVideo && src && 'cursor-zoom-in',
        )}
        onClick={() => { if (src && !isVideo) setLightbox(true); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => { setHovered(false); setZooming(false); }}
        onMouseMove={onMouseMove}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {images.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center text-6xl text-muted-foreground/30">📦</div>
        ) : (
          images.map((item, idx) => {
            const itemSrc = item?.url ? getMediaUrl(item.url) : '';
            const itemIsVideo = item?.mediaType === 'video';
            const itemPoster = itemIsVideo
              ? cloudinaryVideoPosterUrl(item?.url, { width: 1200, height: 1200, crop: 'fill' })
              : '';
            const isActive = idx === activeIndex;
            return (
              <div
                key={item.id ?? idx}
                className={cn(
                  'absolute inset-0 transition-opacity duration-700 ease-in-out',
                  isActive ? 'z-[2] opacity-100' : 'z-[1] opacity-0 pointer-events-none',
                )}
              >
                {itemIsVideo ? (
                  <video
                    src={itemSrc}
                    poster={itemPoster || undefined}
                    controls
                    className="h-full w-full object-cover"
                    playsInline
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={isActive ? imgRef : undefined}
                    src={itemSrc}
                    alt={isActive ? title : ''}
                    className="h-full w-full object-contain p-3"
                    onLoad={isActive ? measureImg : undefined}
                    draggable={false}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                  />
                )}
              </div>
            );
          })
        )}

        {/* ── Lens box ── desktop only ── */}
        {zooming && !isVideo && (
          <div
            className="pointer-events-none absolute z-20 hidden border-2 border-[#830283]/60 bg-[#830283]/10 shadow-lg lg:block"
            style={{
              width: LENS,
              height: LENS,
              left: lensPage.x - imgRect.left - window.scrollX,
              top: lensPage.y - imgRect.top - window.scrollY,
            }}
          />
        )}

        {/* Mobile prev/next arrows */}
        {images.length > 1 && (
          <>
            <button type="button" aria-label="Previous image"
              onClick={() => onSelectIndex(Math.max(activeIndex - 1, 0))}
              className={cn(
                'absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm transition-opacity lg:hidden',
                activeIndex === 0 ? 'opacity-30 pointer-events-none' : 'opacity-80'
              )}
            >
              <ChevronLeft className="h-5 w-5 text-foreground" />
            </button>
            <button type="button" aria-label="Next image"
              onClick={() => onSelectIndex(Math.min(activeIndex + 1, images.length - 1))}
              className={cn(
                'absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm transition-opacity lg:hidden',
                activeIndex === images.length - 1 ? 'opacity-30 pointer-events-none' : 'opacity-80'
              )}
            >
              <ChevronRight className="h-5 w-5 text-foreground" />
            </button>
            {/* Dot indicators — mobile */}
            <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 gap-1.5 lg:hidden">
              {images.map((_, i) => (
                <button key={i} type="button" aria-label={`Image ${i + 1}`}
                  onClick={() => onSelectIndex(i)}
                  className={cn('h-1.5 rounded-full transition-all',
                    i === activeIndex ? 'w-5 bg-primary' : 'w-1.5 bg-foreground/30')}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {lightbox && src && !isVideo && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setLightbox(false)}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-black"
            onClick={() => setLightbox(false)}
          >
            Close
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={title}
            className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* ── Thumbnail strip ── */}
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          {images.map((img, i) => {
            const u = cloudinaryUrl(img.url, { width: 160 }) || getMediaUrl(img.url);
            return (
              <button
                key={img.id ?? i}
                type="button"
                onClick={() => onSelectIndex(i)}
                aria-label={`View ${img.mediaType === 'video' ? 'video' : 'image'} ${i + 1} of ${images.length}`}
                aria-current={i === activeIndex ? 'true' : undefined}
                className={cn(
                  'relative h-[60px] w-[60px] shrink-0 overflow-hidden rounded-lg border-2 transition-colors sm:h-[72px] sm:w-[72px]',
                  i === activeIndex ? 'border-primary' : 'border-border hover:border-primary/50'
                )}
              >
                {img.mediaType === 'video' ? (
                  <div className="relative h-full w-full">
                    {cloudinaryVideoPosterUrl(img.url, { width: 144, height: 144, crop: 'fill' }) ? (
                      <Image
                        src={cloudinaryVideoPosterUrl(img.url, { width: 144, height: 144, crop: 'fill' })}
                        alt=""
                        width={72}
                        height={72}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-muted" />
                    )}
                    <Play className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow" />
                  </div>
                ) : (
                  <Image src={u} alt="" width={64} height={64} className="h-full w-full object-cover" unoptimized={u.startsWith('http')} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
