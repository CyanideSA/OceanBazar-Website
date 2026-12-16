'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen } from 'lucide-react';
import { blogApi } from '@/lib/api';
import type { BlogPostSummary } from '@/lib/blog';
import BlogCard from '@/components/blog/BlogCard';

interface ProductBlogPostsProps {
  productId: string;
  locale: string;
  initialPosts?: BlogPostSummary[];
}

export default function ProductBlogPosts({
  productId,
  locale,
  initialPosts = [],
}: ProductBlogPostsProps) {
  const isBn = locale === 'bn';

  const { data } = useQuery<BlogPostSummary[]>({
    queryKey: ['product-blog-posts', productId, locale],
    queryFn: async () => {
      const res = await blogApi.byProduct(productId, locale);
      return Array.isArray(res?.data?.posts) ? res.data.posts : [];
    },
    placeholderData: initialPosts.length > 0 ? initialPosts : undefined,
    staleTime: 60_000,
    enabled: Boolean(productId),
  });

  const posts = (data && data.length > 0 ? data : initialPosts) || [];
  if (posts.length === 0) return null;

  return (
    <section
      id="product-blog-posts"
      data-bb-product-blog="1"
      className="mt-10 rounded-3xl border border-[#E8DEC8] bg-[#FAF8F4] p-5 sm:p-8"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white border border-[#E8DEC8] text-[#830283]">
            <BookOpen className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A742A]">
              {isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
            </p>
            <h2 className="font-serif text-xl font-bold text-[#4B004B] sm:text-2xl">
              {isBn ? 'ব্লুমিং ব্লগে এই পণ্য' : 'Featured in Blooming Blog'}
            </h2>
          </div>
        </div>

        <Link
          href={`/${locale}/blog`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[#830283] hover:text-[#4B004B]"
        >
          <span>{isBn ? 'সব পোস্ট দেখুন' : 'Explore Blooming Blog'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posts.slice(0, 6).map((post) => (
          <BlogCard key={post.id} post={post} locale={locale} compact />
        ))}
      </div>
    </section>
  );
}
