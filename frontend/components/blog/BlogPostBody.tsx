'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface BlogPostBodyProps {
  html: string;
  locale: string;
}

declare global {
  interface Window {
    YT?: {
      Player?: new (
        el: HTMLElement | string,
        opts: {
          events?: {
            onReady?: (e: { target: YTPlayerLike }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerLike }) => void;
          };
        }
      ) => YTPlayerLike;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerLike {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  getPlayerState: () => number;
  destroy?: () => void;
}

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  });
}

export default function BlogPostBody({ html, locale }: BlogPostBodyProps) {
  const isBn = locale === 'bn';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; alt: string } | null>(null);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxImg) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImg(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImg]);

  // Attach lightbox click + smart 50%-volume video & YouTube autoplay controller
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Photo lightbox handler
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'IMG') {
        const img = target as HTMLImageElement;
        if (img.src) {
          setLightboxImg({ src: img.src, alt: img.alt || 'Blooming Blog image' });
        }
      }
    };
    root.addEventListener('click', onClick);

    const videos = Array.from(root.querySelectorAll<HTMLVideoElement>('video'));
    const ytIframes = Array.from(root.querySelectorAll<HTMLIFrameElement>('iframe[data-bb-yt-embed]'));
    const ytPlayers = new Map<HTMLIFrameElement, YTPlayerLike>();
    const soundPills: HTMLButtonElement[] = [];

    const soundLabel = isBn ? '🔊 সাউন্ড চালু করুন (৫০%)' : '🔊 Tap for sound (50%)';

    const pauseAllExcept = (activeEl: Element) => {
      for (const v of videos) {
        if (v !== activeEl && !v.paused) v.pause();
      }
      for (const [iframe, player] of ytPlayers.entries()) {
        if (iframe !== activeEl) {
          try {
            player.pauseVideo();
          } catch { /* ignore */ }
        }
      }
    };

    const attachSoundPill = (wrap: HTMLElement, onUnmute: () => void) => {
      const existing = wrap.querySelector<HTMLButtonElement>('.bb-sound-pill');
      if (existing) return existing;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bb-sound-pill';
      btn.textContent = soundLabel;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onUnmute();
        btn.remove();
      });
      wrap.appendChild(btn);
      soundPills.push(btn);
      return btn;
    };

    // Set default 50% volume on all HTML5 videos immediately
    for (const v of videos) {
      v.volume = 0.5;
      v.playsInline = true;
      v.controls = true;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target;

          if (el instanceof HTMLVideoElement) {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
              if (prefersReducedMotion) continue;
              if (el.dataset.bbUserPaused === '1') continue;
              pauseAllExcept(el);
              if (el.dataset.bbUserVolChanged !== '1') {
                el.volume = 0.5;
              }
              el.muted = false;
              const playPromise = el.play();
              if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(() => {
                  // Browser autoplay policy blocked unmuted playback -> start muted + offer instant 50% sound pill
                  el.muted = true;
                  el.play().catch(() => {});
                  const wrap = (el.closest('.bb-media-video-wrap') || el.parentElement) as HTMLElement | null;
                  if (wrap) {
                    attachSoundPill(wrap, () => {
                      el.muted = false;
                      el.volume = 0.5;
                      el.play().catch(() => {});
                    });
                  }
                });
              }
            } else if (!entry.isIntersecting && !el.paused) {
              el.pause();
            }
          } else if (el instanceof HTMLIFrameElement) {
            const player = ytPlayers.get(el);
            if (!player) continue;
            if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
              if (prefersReducedMotion) continue;
              pauseAllExcept(el);
              try {
                player.setVolume(50);
                player.unMute();
                player.playVideo();
                // Check shortly after if browser blocked unmuted YouTube autoplay
                window.setTimeout(() => {
                  try {
                    const state = player.getPlayerState();
                    // 1 = playing, 3 = buffering
                    if (state !== 1 && state !== 3) {
                      player.mute();
                      player.playVideo();
                      const wrap = el.closest('.bb-media-yt-wrap') as HTMLElement | null;
                      if (wrap) {
                        attachSoundPill(wrap, () => {
                          try {
                            player.unMute();
                            player.setVolume(50);
                            player.playVideo();
                          } catch { /* ignore */ }
                        });
                      }
                    }
                  } catch { /* ignore */ }
                }, 700);
              } catch { /* ignore */ }
            } else if (!entry.isIntersecting) {
              try {
                player.pauseVideo();
              } catch { /* ignore */ }
            }
          }
        }
      },
      { threshold: [0, 0.55] }
    );

    const trackVolumeListeners: Array<() => void> = [];
    for (const v of videos) {
      const onVolChange = () => {
        if (!v.muted) {
          v.dataset.bbUserVolChanged = '1';
          const wrap = v.closest('.bb-media-video-wrap') || v.parentElement;
          wrap?.querySelector('.bb-sound-pill')?.remove();
        }
      };
      const onPlay = () => {
        delete v.dataset.bbUserPaused;
        pauseAllExcept(v);
      };
      v.addEventListener('volumechange', onVolChange);
      v.addEventListener('play', onPlay);
      trackVolumeListeners.push(() => {
        v.removeEventListener('volumechange', onVolChange);
        v.removeEventListener('play', onPlay);
      });
      observer.observe(v);
    }

    // Initialize YouTube IFrame API players if post has any YouTube embeds
    let cancelled = false;
    if (ytIframes.length > 0) {
      loadYouTubeIframeApi().then(() => {
        if (cancelled || !window.YT?.Player) return;
        for (const iframe of ytIframes) {
          try {
            // Ensure origin param is present for JS API control
            const url = new URL(iframe.src);
            if (!url.searchParams.get('origin') && typeof window !== 'undefined') {
              url.searchParams.set('origin', window.location.origin);
              url.searchParams.set('enablejsapi', '1');
              iframe.src = url.toString();
            }
            const player = new window.YT.Player(iframe, {
              events: {
                onReady: (ev) => {
                  try {
                    ev.target.setVolume(50);
                  } catch { /* ignore */ }
                  ytPlayers.set(iframe, ev.target);
                  observer.observe(iframe);
                },
              },
            });
            ytPlayers.set(iframe, player);
          } catch { /* ignore */ }
        }
      });
    }

    return () => {
      cancelled = true;
      root.removeEventListener('click', onClick);
      observer.disconnect();
      trackVolumeListeners.forEach((fn) => fn());
      soundPills.forEach((b) => b.remove());
      ytPlayers.forEach((p) => {
        try {
          p.destroy?.();
        } catch { /* ignore */ }
      });
      ytPlayers.clear();
    };
  }, [html, isBn]);

  return (
    <>
      <div
        ref={containerRef}
        className="bb-prose"
        style={isBn ? { lineHeight: 1.85 } : undefined}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {/* Click-to-zoom Image Lightbox */}
      {lightboxImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImg.alt}
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close image'}
            className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxImg.src}
            alt={lightboxImg.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
