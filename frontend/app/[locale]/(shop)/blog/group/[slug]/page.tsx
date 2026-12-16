import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BookOpen, Layers } from 'lucide-react';
import { fetchBlogGroupDetail } from '@/lib/blog';
import BlogCard from '@/components/blog/BlogCard';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

export const revalidate = 30;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, slug } = await props.params;
  const data = await fetchBlogGroupDetail(slug, locale);
  if (!data) return { title: 'Blooming Blog Library | Blooming Buy' };
  const title = `${data.group.name} — ${locale === 'bn' ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'} | Blooming Buy`;
  const description = data.group.description || `Explore ${data.group.name} posts on Blooming Blog.`;
  return {
    title,
    description,
    alternates: {
      canonical: `${SITE_URL}/${locale}/blog/group/${data.group.slug}`,
      languages: {
        en: `${SITE_URL}/en/blog/group/${data.group.slug}`,
        bn: `${SITE_URL}/bn/blog/group/${data.group.slug}`,
      },
    },
  };
}

export default async function BlogGroupPage(props: Props) {
  const { locale, slug } = await props.params;
  const isBn = locale === 'bn';
  const data = await fetchBlogGroupDetail(slug, locale);
  if (!data) notFound();

  const { group, posts } = data;
  const breadcrumbs = [
    { name: isBn ? 'হোম' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog', url: `${SITE_URL}/${locale}/blog` },
    { name: group.name, url: `${SITE_URL}/${locale}/blog/group/${group.slug}` },
  ];

  return (
    <div className="bg-[#FAF8F4] pb-16">
      <BreadcrumbJsonLd items={breadcrumbs} />

      <section className="border-b border-[#E8DEC8] bg-white py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4">
          <Link
            href={`/${locale}/blog`}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-bold text-[#830283] hover:text-[#4B004B]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isBn ? 'সব ব্লগ পোস্টে ফিরুন' : 'Back to Blooming Blog'}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: group.color || '#4B004B' }}
            >
              <Layers className="h-3.5 w-3.5" />
              {isBn ? 'ব্লগ লাইব্রেরি' : 'Blog Library'}
            </span>
            <span className="text-xs font-semibold text-[#6C5775]">
              {group.postCount || posts.length} {isBn ? 'পোস্ট' : 'posts'}
            </span>
          </div>

          <h1
            className="font-serif text-3xl font-bold text-[#4B004B] sm:text-4xl"
            style={isBn ? { lineHeight: 1.4 } : undefined}
          >
            {group.name}
          </h1>
          {group.description && (
            <p className="max-w-2xl text-sm text-[#4A3B52] sm:text-base" style={isBn ? { lineHeight: 1.75 } : undefined}>
              {group.description}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        {posts.length === 0 ? (
          <div className="rounded-3xl border border-[#E8DEC8] bg-white p-12 text-center space-y-2">
            <BookOpen className="mx-auto h-10 w-10 text-[#9A742A]" />
            <p className="font-serif text-xl font-bold text-[#4B004B]">
              {isBn ? 'এই লাইব্রেরিতে এখনও কোনো পোস্ট নেই' : 'No published posts in this library yet'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <BlogCard key={post.id} post={post} locale={locale} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
