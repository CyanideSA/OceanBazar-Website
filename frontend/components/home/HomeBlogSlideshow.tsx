'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Clock, Pin, Play } from 'lucide-react';
import { blogApi } from '@/lib/api';
import { cloudinaryUrl } from '@/lib/mediaUrl';
import type { BlogPostSummary } from '@/lib/blog';

interface HomeBlogSlideshowProps {
  initialPosts?: BlogPostSummary[];
}

const SLIDE_INTERVAL_MS = 4500;

export default function HomeBlogSlideshow({ initialPosts = [] }: HomeBlogSlideshowProps) {
  const params = useParams();
  const locale = (params?.locale as string) || 'en';
  const isBn = locale === 'bn';

  const { data } = useQuery<BlogPostSummary[]>({
    queryKey: ['blog-slideshow', locale],
    queryFn: async () => {
      const res = await blogApi.slideshow(locale, 8);
      return Array.isArray(res?.data?.posts) ? res.data.posts : [];
    },
    placeholderData: initialPosts.length > 0 ? initialPosts : undefined,
    staleTime: 60_000,
    refetchOnMount: initialPosts.length === 0 ? 'always' : false,
  });

  const posts = (data && data.length > 0 ? data : initialPosts) || [];
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const count = posts.length;
  const safeIdx = count > 0 ? activeIdx % count : 0;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Automatic sliding timer for both Desktop and Mobile
  useEffect(() => {
    if (count <= 1 || paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % count);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reducedMotion]);

  if (count === 0) return null;

  const prevSlide = () => setActiveIdx((i) => (i - 1 + count) % count);
  const nextSlide = () => setActiveIdx((i) => (i + 1) % count);

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchEndX.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null && count > 1) {
      const delta = touchStartX.current - touchEndX.current;
      if (Math.abs(delta) >= 40) {
        if (delta > 0) nextSlide();
        else prevSlide();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
    setPaused(false);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
      data-bb-home-blog="1"
      className="border-t border-[#E8DEC8] bg-[#FAF8F4] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#82601C]">
              {isBn ? 'ব্লুমিং ব্লগ · স্টোরি ও গাইড' : 'Blooming Blog · Stories & Guides'}
            </p>
            <h2
              className="font-serif text-2xl font-bold text-[#4B004B] sm:text-3xl"
              style={isBn ? { lineHeight: 1.4 } : undefined}
            >
              {isBn ? 'সাম্প্রতিক পোস্ট ও প্রোডাক্ট গাইড' : 'Latest Stories, Tutorials & Product Guides'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            {count > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={prevSlide}
                  aria-label={isBn ? 'আগের পোস্ট' : 'Previous post'}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#D9C9AA] bg-white text-[#4B004B] transition hover:border-[#830283] hover:bg-[#F5EEF7]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={nextSlide}
                  aria-label={isBn ? 'পরের পোস্ট' : 'Next post'}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#D9C9AA] bg-white text-[#4B004B] transition hover:border-[#830283] hover:bg-[#F5EEF7]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
            <Link
              href={`/${locale}/blog`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#4B004B]/20 bg-white px-4 py-2 text-xs font-bold text-[#4B004B] transition hover:border-[#830283] hover:text-[#830283]"
            >
              <span>{isBn ? 'সব পোস্ট দেখুন' : 'Visit Blooming Blog'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Desktop: Smooth Auto-Sliding Editorial Track */}
        <div
          className="hidden md:block"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          <div className="relative overflow-hidden rounded-3xl border border-[#E8DEC8] bg-white shadow-sm">
            {/* Subtle auto-advance progress bar */}
            {count > 1 && !reducedMotion && (
              <div className="h-1 w-full bg-[#F2E4C6]/60 overflow-hidden">
                <div
                  key={`${safeIdx}-${paused ? 'p' : 'r'}`}
                  className="h-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#C9A86A]"
                  style={{
                    animation: paused
                      ? 'none'
                      : `bb-blog-progress ${SLIDE_INTERVAL_MS}ms linear forwards`,
                  }}
                />
              </div>
            )}

            <div
              className="flex transition-transform duration-700 ease-out"
              style={{ transform: `translateX(-${safeIdx * 100}%)` }}
            >
              {posts.map((slide) => (
                <div key={slide.id} className="w-full shrink-0 grid grid-cols-12">
                  {/* Left 7 cols: Cover Media — Auto-fits portrait & landscape without cropping */}
                  <Link
                    href={`/${locale}/blog/${slide.slug}`}
                    className="group relative col-span-7 flex min-h-[300px] max-h-[480px] w-full items-center justify-center overflow-hidden bg-[#FAF8F4] p-3"
                  >
                    {slide.coverImageUrl ? (
                      <img
                        src={cloudinaryUrl(slide.coverImageUrl, { width: 960 })}
                        alt={slide.title}
                        className="max-h-[456px] w-auto max-w-full rounded-2xl object-contain transition-transform duration-700 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FAF8F4] to-[#F2E4C6]/70 text-[#4B004B]/45">
                        <BookOpen className="h-12 w-12" />
                        <span className="mt-2 text-xs font-bold uppercase tracking-widest">Blooming Blog</span>
                      </div>
                    )}

                    <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                      {slide.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E4C6] px-3 py-1 text-xs font-bold text-[#4B004B] shadow-sm">
                          <Pin className="h-3.5 w-3.5 text-[#82601C]" />
                          {isBn ? 'পিন করা' : 'Pinned'}
                        </span>
                      )}
                      {slide.groups?.[0] && (
                        <span
                          className="rounded-full px-3 py-1 text-xs font-semibold text-white shadow-sm"
                          style={{ backgroundColor: slide.groups[0].color || '#4B004B' }}
                        >
                          {slide.groups[0].name}
                        </span>
                      )}
                    </div>

                    {(slide.videoCount ?? 0) > 0 && (
                      <span className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-[#4B004B]/90 px-3 py-1.5 text-xs font-semibold text-white shadow">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {isBn ? 'ভিডিও সহ পোস্ট' : 'Includes Video'}
                      </span>
                    )}
                  </Link>

                  {/* Right 5 cols: Editorial Panel */}
                  <div className="col-span-5 flex flex-col justify-between p-7 lg:p-9">
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#6C5775]">
                        {slide.publishedAt && (
                          <span>
                            {new Date(slide.publishedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#82601C]" />
                          {isBn ? `${slide.readingTimeMin} মিনিট পড়া` : `${slide.readingTimeMin} min read`}
                        </span>
                      </div>

                      <Link href={`/${locale}/blog/${slide.slug}`} className="block">
                        <h3
                          className="font-serif text-2xl font-bold leading-snug text-[#4B004B] transition-colors hover:text-[#830283] lg:text-[28px]"
                          style={isBn ? { lineHeight: 1.45 } : undefined}
                        >
                          {slide.title}
                        </h3>
                      </Link>

                      {slide.excerpt && (
                        <p
                          className="text-sm leading-relaxed text-[#4A3B52] line-clamp-3"
                          style={isBn ? { lineHeight: 1.75 } : undefined}
                        >
                          {slide.excerpt}
                        </p>
                      )}

                      {Array.isArray(slide.linkedProducts) && slide.linkedProducts.length > 0 && (
                        <div className="pt-2">
                          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#82601C]">
                            {isBn ? 'এই পোস্টে সংযুক্ত পণ্য' : 'Featured in this post'}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {slide.linkedProducts.slice(0, 3).map((prod) => (
                              <Link
                                key={prod.id}
                                href={`/${locale}/product/${prod.id}`}
                                className="inline-flex items-center gap-2 rounded-xl border border-[#E8DEC8] bg-[#FAF8F4] px-2 py-1.5 text-xs transition hover:border-[#830283]"
                              >
                                {prod.imageUrl ? (
                                  <img src={cloudinaryUrl(prod.imageUrl, { width: 96 }) || prod.imageUrl} alt={prod.title} loading="lazy" decoding="async" className="h-8 w-8 rounded-lg object-cover" />
                                ) : null}
                                <span className="max-w-[120px] truncate font-semibold text-[#4B004B]">{prod.title}</span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#F0E7D6] pt-4">
                      <Link
                        href={`/${locale}/blog/${slide.slug}`}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#830283] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#4B004B]"
                      >
                        <span>{isBn ? 'সম্পূর্ণ পোস্ট পড়ুন' : 'Read Post'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>

                      {count > 1 && (
                        <div className="flex items-center gap-1.5">
                          {posts.map((p, idx) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setActiveIdx(idx)}
                              aria-label={`Slide ${idx + 1}`}
                              className={`h-2.5 rounded-full transition-all ${
                                idx === safeIdx ? 'w-7 bg-[#4B004B]' : 'w-2.5 bg-[#D9C9AA] hover:bg-[#9A742A]'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Slides Thumbnail Rail */}
          {count > 1 && (
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {posts.slice(0, 4).map((p, idx) => {
                const isCurrent = idx === safeIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                      isCurrent
                        ? 'border-[#830283] bg-white shadow-sm ring-1 ring-[#830283]/20'
                        : 'border-[#E8DEC8] bg-white/75 hover:border-[#C9A86A] hover:bg-white'
                    }`}
                  >
                    <div className="h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-[#FAF8F4] flex items-center justify-center">
                      {p.coverImageUrl ? (
                        <img src={cloudinaryUrl(p.coverImageUrl, { width: 160 }) || p.coverImageUrl} alt={p.title} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#82601C]">
                          <BookOpen className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-bold leading-snug text-[#4B004B]">{p.title}</p>
                      <p className="mt-0.5 text-[10px] text-[#6C5775]">
                        {p.isPinned ? (isBn ? 'পিন করা · ' : 'Pinned · ') : ''}
                        {p.readingTimeMin} {isBn ? 'মি.' : 'min'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile: Smooth Auto-Sliding Carousel with Touch Swipe + Dots */}
        <div
          className="md:hidden"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => setPaused(false)}
        >
          <div className="overflow-hidden rounded-2xl border border-[#E8DEC8] bg-white shadow-sm">
            {count > 1 && !reducedMotion && (
              <div className="h-1 w-full bg-[#F2E4C6]/60 overflow-hidden">
                <div
                  key={`m-${safeIdx}-${paused ? 'p' : 'r'}`}
                  className="h-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#C9A86A]"
                  style={{
                    animation: paused
                      ? 'none'
                      : `bb-blog-progress ${SLIDE_INTERVAL_MS}ms linear forwards`,
                  }}
                />
              </div>
            )}

            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${safeIdx * 100}%)` }}
            >
              {posts.map((p) => (
                <div key={p.id} className="w-full shrink-0">
                  <Link href={`/${locale}/blog/${p.slug}`} className="relative flex min-h-[210px] w-full items-center justify-center bg-[#FAF8F4] p-2">
                    {p.coverImageUrl ? (
                      <img src={cloudinaryUrl(p.coverImageUrl, { width: 720 }) || p.coverImageUrl} alt={p.title} loading="lazy" decoding="async" className="mx-auto block h-auto max-h-[420px] w-auto max-w-full rounded-xl object-contain" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FAF8F4] to-[#F2E4C6]/70 text-[#4B004B]/45">
                        <BookOpen className="h-8 w-8" />
                        <span className="mt-1 text-[10px] font-bold uppercase tracking-widest">Blooming Blog</span>
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                      {p.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E4C6] px-2.5 py-0.5 text-[11px] font-bold text-[#4B004B]">
                          <Pin className="h-3 w-3 text-[#82601C]" /> {isBn ? 'পিন করা' : 'Pinned'}
                        </span>
                      )}
                      {p.groups?.[0] && (
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: p.groups[0].color || '#4B004B' }}
                        >
                          {p.groups[0].name}
                        </span>
                      )}
                    </div>
                    {(p.videoCount ?? 0) > 0 && (
                      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#4B004B]/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                        <Play className="h-3 w-3 fill-current" />
                        {isBn ? 'ভিডিও' : 'Video'}
                      </span>
                    )}
                  </Link>
                  <div className="space-y-2.5 p-4">
                    <Link href={`/${locale}/blog/${p.slug}`}>
                      <h3
                        className="font-serif text-lg font-bold text-[#4B004B] line-clamp-2"
                        style={isBn ? { lineHeight: 1.45 } : undefined}
                      >
                        {p.title}
                      </h3>
                    </Link>
                    {p.excerpt && (
                      <p className="text-xs text-[#4A3B52] line-clamp-2" style={isBn ? { lineHeight: 1.7 } : undefined}>
                        {p.excerpt}
                      </p>
                    )}
                    <Link
                      href={`/${locale}/blog/${p.slug}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[#830283]"
                    >
                      <span>{isBn ? 'সম্পূর্ণ পোস্ট পড়ুন' : 'Read Post'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {count > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2">
              {posts.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`Go to blog slide ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === safeIdx ? 'w-7 bg-[#4B004B]' : 'w-2.5 bg-[#D9C9AA]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes bb-blog-progress {
          from { width: 0%; }
          to { width: 100%; }
        }
      `}</style>
    </section>
  );
}
