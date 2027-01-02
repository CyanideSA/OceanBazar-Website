'use client';

import Link from 'next/link';
import { BookOpen, Clock, MessageSquare, Package, Pin, Play } from 'lucide-react';
import type { BlogPostSummary } from '@/lib/blog';

interface BlogCardProps {
  post: BlogPostSummary;
  locale: string;
  compact?: boolean;
}

export default function BlogCard({ post, locale, compact = false }: BlogCardProps) {
  const isBn = locale === 'bn';
  const dateLabel = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  const primaryGroup = post.groups?.[0] || null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8DEC8] bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#C9A86A] hover:shadow-md">
      <Link
        href={`/${locale}/blog/${post.slug}`}
        className="relative flex h-60 w-full items-center justify-center overflow-hidden bg-[#FAF8F4] p-2"
      >
        {post.coverImageUrl ? (
          <img
            src={post.coverImageUrl}
            alt={post.title}
            loading="lazy"
            className="max-h-full w-auto max-w-full rounded-xl object-contain transition-transform duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FAF8F4] to-[#F2E4C6]/60 text-[#4B004B]/45">
            <BookOpen className="h-9 w-9" />
            <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-widest">
              {isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
            </span>
          </div>
        )}

        {/* Badges top-left */}
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          {post.isPinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E4C6] px-2.5 py-0.5 text-[11px] font-bold text-[#4B004B] shadow-sm">
              <Pin className="h-3 w-3 text-[#9A742A]" />
              {isBn ? 'পিন করা' : 'Pinned'}
            </span>
          )}
          {primaryGroup && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm"
              style={{ backgroundColor: primaryGroup.color || '#4B004B' }}
            >
              {primaryGroup.name}
            </span>
          )}
        </div>

        {/* Video badge bottom-right */}
        {(post.videoCount ?? 0) > 0 && (
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#4B004B]/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow">
            <Play className="h-3 w-3 fill-current" />
            {isBn ? 'ভিডিও' : 'Video'}
          </span>
        )}
      </Link>

      <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-4' : 'p-5'}`}>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-[#6C5775]">
            {dateLabel && <span>{dateLabel}</span>}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[#9A742A]" />
              {isBn ? `${post.readingTimeMin} মিনিট` : `${post.readingTimeMin} min read`}
            </span>
          </div>

          <Link href={`/${locale}/blog/${post.slug}`} className="block">
            <h3
              className={`font-serif font-bold text-[#4B004B] transition-colors group-hover:text-[#830283] ${
                compact ? 'text-base leading-snug line-clamp-2' : 'text-lg leading-snug line-clamp-2'
              }`}
              style={isBn ? { lineHeight: 1.5 } : undefined}
            >
              {post.title}
            </h3>
          </Link>

          {!compact && post.excerpt && (
            <p
              className="text-sm text-[#4A3B52] line-clamp-2"
              style={isBn ? { lineHeight: 1.7 } : undefined}
            >
              {post.excerpt}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0E7D6] pt-3 text-xs">
          <div className="flex items-center gap-3 text-[#6C5775]">
            {(post.productCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-[#4B004B]">
                <Package className="h-3.5 w-3.5 text-[#9A742A]" />
                {isBn ? `${post.productCount}টি পণ্য` : `${post.productCount} products`}
              </span>
            )}
            {(post.commentCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 text-[#9A742A]" />
                {post.commentCount}
              </span>
            )}
          </div>

          <Link
            href={`/${locale}/blog/${post.slug}`}
            className="font-semibold text-[#830283] transition-colors hover:text-[#4B004B]"
          >
            {isBn ? 'পড়ুন →' : 'Read →'}
          </Link>
        </div>
      </div>
    </article>
  );
}
