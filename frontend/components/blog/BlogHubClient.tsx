'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Layers, Loader2, Pin, Search, Sparkles } from 'lucide-react';
import { blogApi } from '@/lib/api';
import type { BlogGroupBrief, BlogPostSummary } from '@/lib/blog';
import BlogCard from '@/components/blog/BlogCard';

interface BlogHubClientProps {
  locale: string;
  initialPosts: BlogPostSummary[];
  initialGroups: BlogGroupBrief[];
  initialTotal: number;
}

export default function BlogHubClient({
  locale,
  initialPosts,
  initialGroups,
  initialTotal,
}: BlogHubClientProps) {
  const isBn = locale === 'bn';
  const [posts, setPosts] = useState<BlogPostSummary[]>(initialPosts);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(Math.max(1, Math.ceil(initialTotal / 12)));
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [isFiltered, setIsFiltered] = useState(false);

  useEffect(() => {
    const activeFilter = Boolean(selectedGroup || pinnedOnly || search.trim() || page > 1);
    setIsFiltered(activeFilter);
    if (!activeFilter && initialPosts.length > 0) {
      setPosts(initialPosts);
      setTotal(initialTotal);
      setPages(Math.max(1, Math.ceil(initialTotal / 12)));
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await blogApi.posts({
          lang: locale,
          page,
          limit: 12,
          ...(selectedGroup ? { group: selectedGroup } : {}),
          ...(pinnedOnly ? { pinned: 1 } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        });
        if (cancelled) return;
        const data = res?.data;
        setPosts(Array.isArray(data?.posts) ? data.posts : []);
        setTotal(Number(data?.pagination?.total ?? 0));
        setPages(Number(data?.pagination?.pages ?? 1));
      } catch {
        if (!cancelled) setPosts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, search.trim() ? 250 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [locale, page, selectedGroup, pinnedOnly, search, initialPosts, initialTotal]);

  const pinnedSpotlight = !isFiltered ? posts.filter((p) => p.isPinned) : [];
  const regularPosts = !isFiltered && pinnedSpotlight.length > 0 ? posts.filter((p) => !p.isPinned) : posts;

  return (
    <div className="bg-[#FAF8F4] pb-16">
      {/* Editorial Masthead */}
      <section className="border-b border-[#E8DEC8] bg-gradient-to-b from-white to-[#FAF8F4] py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D6BF] bg-[#FAF8F4] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.18em] text-[#9A742A]">
              <Sparkles className="h-3.5 w-3.5" />
              {isBn ? 'ব্লুমিং বাই এডিটোরিয়াল' : 'Blooming Buy Editorial'}
            </span>
            <h1
              className="font-serif text-3xl font-bold text-[#4B004B] sm:text-5xl"
              style={isBn ? { lineHeight: 1.35 } : undefined}
            >
              {isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
            </h1>
            <p
              className="text-sm text-[#4A3B52] sm:text-base"
              style={isBn ? { lineHeight: 1.75 } : undefined}
            >
              {isBn
                ? 'স্কিনকেয়ার টিপস, ভিডিও টিউটোরিয়াল, প্রোডাক্ট রিভিউ এবং বিউটি গাইড — সরাসরি আমাদের কিউরেটেড পণ্যের সাথে যুক্ত।'
                : 'Beauty routines, video tutorials, honest product deep dives, and curated libraries — connected directly to the products you love.'}
            </p>

            {/* Search bar */}
            <div className="mx-auto max-w-lg pt-3">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-4 h-4 w-4 text-[#7D6B85]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={isBn ? 'ব্লগ পোস্ট খুঁজুন…' : 'Search Blooming Blog posts…'}
                  className="h-12 w-full rounded-full border border-[#DFD2BA] bg-white pl-11 pr-4 text-sm text-[#1F1621] shadow-sm placeholder:text-[#7D6B85] focus:border-[#830283] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('');
                setPinnedOnly(false);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                !selectedGroup && !pinnedOnly
                  ? 'border-[#4B004B] bg-[#4B004B] text-white'
                  : 'border-[#DFD2BA] bg-white text-[#4B004B] hover:border-[#830283]'
              }`}
            >
              {isBn ? 'সব পোস্ট' : 'All Posts'} ({total})
            </button>
            <button
              type="button"
              onClick={() => {
                setPinnedOnly((v) => !v);
                setSelectedGroup('');
                setPage(1);
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                pinnedOnly
                  ? 'border-[#4B004B] bg-[#F2E4C6] text-[#4B004B]'
                  : 'border-[#DFD2BA] bg-white text-[#4B004B] hover:border-[#C9A86A]'
              }`}
            >
              <Pin className="h-3.5 w-3.5 text-[#9A742A]" />
              {isBn ? 'পিন করা পোস্ট' : 'Pinned'}
            </button>
            {initialGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedGroup((cur) => (cur === g.slug ? '' : g.slug));
                  setPinnedOnly(false);
                  setPage(1);
                }}
                className={`min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                  selectedGroup === g.slug
                    ? 'border-[#830283] bg-[#830283] text-white'
                    : 'border-[#DFD2BA] bg-white text-[#4B004B] hover:border-[#830283]'
                }`}
              >
                {g.name} {typeof g.postCount === 'number' ? `(${g.postCount})` : ''}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8 space-y-12">
        {/* Browse by Group / Library Shelf */}
        {initialGroups.length > 0 && !isFiltered && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#4B004B] sm:text-2xl">
                <Layers className="h-5 w-5 text-[#9A742A]" />
                {isBn ? 'লাইব্রেরি অনুযায়ী দেখুন' : 'Browse by Library'}
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {initialGroups.map((g) => (
                <Link
                  key={g.id}
                  href={`/${locale}/blog/group/${g.slug}`}
                  className="group relative flex min-h-[124px] flex-col justify-end overflow-hidden rounded-2xl border border-[#E8DEC8] p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  style={
                    g.coverImageUrl
                      ? {
                          backgroundImage: `linear-gradient(to top, rgba(31,14,34,0.82), rgba(31,14,34,0.2)), url(${g.coverImageUrl})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : {
                          background: `linear-gradient(135deg, ${g.color || '#4B004B'} 0%, #830283 100%)`,
                        }
                  }
                >
                  <span className="mb-1 inline-block w-fit rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#4B004B]">
                    {g.postCount || 0} {isBn ? 'পোস্ট' : 'posts'}
                  </span>
                  <h3 className="font-serif text-lg font-bold leading-snug">{g.name}</h3>
                  {g.description && (
                    <p className="mt-0.5 line-clamp-1 text-xs text-white/85">{g.description}</p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Pinned Spotlight Band */}
        {pinnedSpotlight.length > 0 && (
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#4B004B] sm:text-2xl">
              <Pin className="h-5 w-5 text-[#9A742A]" />
              {isBn ? 'পিন করা গুরুত্বপূর্ণ পোস্ট' : 'Pinned Highlights'}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {pinnedSpotlight.map((post) => (
                <BlogCard key={post.id} post={post} locale={locale} />
              ))}
            </div>
          </section>
        )}

        {/* Main Posts Grid */}
        <section className="space-y-5">
          {pinnedSpotlight.length > 0 && regularPosts.length > 0 && (
            <h2 className="font-serif text-xl font-bold text-[#4B004B] sm:text-2xl">
              {isBn ? 'সাম্প্রতিক পোস্টসমূহ' : 'Latest Stories'}
            </h2>
          )}

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-[#4B004B]" />
            </div>
          ) : regularPosts.length === 0 && pinnedSpotlight.length === 0 ? (
            <div className="rounded-3xl border border-[#E8DEC8] bg-white p-12 text-center space-y-2">
              <BookOpen className="mx-auto h-10 w-10 text-[#9A742A]" />
              <p className="font-serif text-xl font-bold text-[#4B004B]">
                {isBn ? 'কোনো পোস্ট পাওয়া যায়নি' : 'No posts found yet'}
              </p>
              <p className="text-sm text-[#5C4D68]">
                {isBn
                  ? 'খুব শীঘ্রই নতুন আর্টিকেল ও ভিডিও আসছে।'
                  : 'Check back soon for fresh beauty guides, tutorials, and product stories.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {regularPosts.map((post) => (
                <BlogCard key={post.id} post={post} locale={locale} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-6">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] rounded-full border border-[#DFD2BA] bg-white px-5 text-xs font-bold text-[#4B004B] disabled:opacity-40"
              >
                {isBn ? '← পূর্ববর্তী' : '← Previous'}
              </button>
              <span className="px-3 text-xs font-semibold text-[#5C4D68]">
                {page} / {pages}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                className="min-h-[44px] rounded-full border border-[#DFD2BA] bg-white px-5 text-xs font-bold text-[#4B004B] disabled:opacity-40"
              >
                {isBn ? 'পরবর্তী →' : 'Next →'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
