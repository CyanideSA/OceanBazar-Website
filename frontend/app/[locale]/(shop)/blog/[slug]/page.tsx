import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Clock, Package, Pin, ShoppingBag, User } from 'lucide-react';
import { fetchBlogPostDetail } from '@/lib/blog';
import BlogPostBody from '@/components/blog/BlogPostBody';
import BlogCommentsSection from '@/components/blog/BlogCommentsSection';
import BlogShareButton from '@/components/blog/BlogShareButton';
import BlogCard from '@/components/blog/BlogCard';
import { ArticleJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd';

export const revalidate = 30;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, slug } = await props.params;
  const data = await fetchBlogPostDetail(slug, locale);
  if (!data) return { title: 'Blooming Blog | Blooming Buy' };
  const { post } = data;
  const title = `${post.seoTitle || post.title} | Blooming Blog`;
  const description = post.seoDescription || post.excerpt || post.title;
  const url = `${SITE_URL}/${locale}/blog/${post.slug}`;
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        en: `${SITE_URL}/en/blog/${post.slug}`,
        bn: `${SITE_URL}/bn/blog/${post.slug}`,
      },
    },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      siteName: 'Blooming Buy',
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt || post.publishedAt,
      images: post.coverImageUrl ? [{ url: post.coverImageUrl, width: 1200, height: 675, alt: post.title }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: post.coverImageUrl ? [post.coverImageUrl] : [],
    },
  };
}

export default async function BlogPostPage(props: Props) {
  const { locale, slug } = await props.params;
  const isBn = locale === 'bn';
  const data = await fetchBlogPostDetail(slug, locale);
  if (!data) notFound();

  const { post, relatedPosts } = data;
  const hasProducts = Array.isArray(post.products) && post.products.length > 0;
  const primaryGroup = post.groups?.[0] || null;

  const breadcrumbs = [
    { name: isBn ? 'হোম' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog', url: `${SITE_URL}/${locale}/blog` },
    ...(primaryGroup
      ? [{ name: primaryGroup.name, url: `${SITE_URL}/${locale}/blog/group/${primaryGroup.slug}` }]
      : []),
    { name: post.title, url: `${SITE_URL}/${locale}/blog/${post.slug}` },
  ];

  const publishedDate = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <div className="bg-[#FAF8F4] pb-16">
      <ArticleJsonLd post={post} locale={locale} />
      <BreadcrumbJsonLd items={breadcrumbs} />

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* Breadcrumb bar */}
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#6C5775]">
          <Link href={`/${locale}`} className="hover:text-[#4B004B]">
            {isBn ? 'হোম' : 'Home'}
          </Link>
          <span>/</span>
          <Link href={`/${locale}/blog`} className="font-semibold text-[#830283] hover:text-[#4B004B]">
            {isBn ? 'ব্লুমিং ব্লগ' : 'Blooming Blog'}
          </Link>
          {primaryGroup && (
            <>
              <span>/</span>
              <Link href={`/${locale}/blog/group/${primaryGroup.slug}`} className="hover:text-[#4B004B]">
                {primaryGroup.name}
              </Link>
            </>
          )}
        </nav>

        <div className={hasProducts ? 'grid grid-cols-1 gap-8 lg:grid-cols-12' : 'mx-auto max-w-3xl'}>
          {/* Main Article Column */}
          <article className={hasProducts ? 'lg:col-span-8' : ''}>
            <div className="rounded-3xl border border-[#E8DEC8] bg-white p-5 shadow-sm sm:p-10">
              {/* Post Header */}
              <header className="space-y-4 border-b border-[#F0E7D6] pb-6">
                <div className="flex flex-wrap items-center gap-2">
                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E4C6] px-3 py-1 text-xs font-bold text-[#4B004B]">
                      <Pin className="h-3.5 w-3.5 text-[#9A742A]" />
                      {isBn ? 'পিন করা' : 'Pinned'}
                    </span>
                  )}
                  {(post.groups || []).map((g) => (
                    <Link
                      key={g.id}
                      href={`/${locale}/blog/group/${g.slug}`}
                      className="rounded-full px-3 py-1 text-xs font-semibold text-white transition hover:opacity-90"
                      style={{ backgroundColor: g.color || '#4B004B' }}
                    >
                      {g.name}
                    </Link>
                  ))}
                </div>

                <h1
                  className="font-serif text-2xl font-bold leading-tight text-[#4B004B] sm:text-4xl"
                  style={isBn ? { lineHeight: 1.4 } : undefined}
                >
                  {post.title}
                </h1>

                {post.excerpt && (
                  <p
                    className="text-base text-[#4A3B52]"
                    style={isBn ? { lineHeight: 1.75 } : undefined}
                  >
                    {post.excerpt}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#6C5775]">
                    <span className="inline-flex items-center gap-1.5 text-[#4B004B] font-semibold">
                      <User className="h-3.5 w-3.5 text-[#9A742A]" />
                      {post.authorName || 'Blooming Buy Editorial'}
                    </span>
                    {publishedDate && <span>· {publishedDate}</span>}
                    <span className="inline-flex items-center gap-1">
                      · <Clock className="h-3.5 w-3.5 text-[#9A742A]" />
                      {isBn ? `${post.readingTimeMin} মিনিট পড়া` : `${post.readingTimeMin} min read`}
                    </span>
                  </div>

                  <BlogShareButton title={post.title} locale={locale} />
                </div>
              </header>

              {/* Cover Hero */}
              {post.coverImageUrl && post.showCoverInPost !== false && (
                <div className="my-7 overflow-hidden rounded-2xl border border-[#E8DEC8] bg-[#FAF8F4]">
                  <img
                    src={post.coverImageUrl}
                    alt={post.title}
                    className="max-h-[480px] w-full object-cover"
                  />
                </div>
              )}

              {/* Rich Editorial Body + Smart 50%-Vol Video Controller + Lightbox */}
              <div className="mt-6">
                <BlogPostBody html={post.contentHtml || ''} locale={locale} />
              </div>

              {/* Footer back link */}
              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0E7D6] pt-6">
                <Link
                  href={`/${locale}/blog`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[#830283] hover:text-[#4B004B]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>{isBn ? 'সব পোস্টে ফিরুন' : 'Back to Blooming Blog'}</span>
                </Link>
                <BlogShareButton title={post.title} locale={locale} />
              </div>
            </div>

            {/* Customer Comments Section (Logged-in Comment / Visitor View-Only) */}
            <BlogCommentsSection
              slug={post.slug}
              locale={locale}
              commentsEnabled={post.commentsEnabled !== false}
            />
          </article>

          {/* Sticky Connected Products Rail */}
          {hasProducts && (
            <aside className="lg:col-span-4">
              <div className="sticky top-24 rounded-3xl border border-[#E8DEC8] bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center gap-2 border-b border-[#F0E7D6] pb-3.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF8F4] text-[#830283] border border-[#E8DEC8]">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A742A]">
                      {isBn ? 'সরাসরি শপিং করুন' : 'Shop This Post'}
                    </p>
                    <h2 className="font-serif text-lg font-bold text-[#4B004B]">
                      {isBn ? 'এই পোস্টের পণ্যসমূহ' : 'Featured Products'}
                    </h2>
                  </div>
                </div>

                <div className="space-y-3">
                  {post.products.map((product) => {
                    const price =
                      product.retailPrice ??
                      (product.pricing?.retail?.price != null ? Number(product.pricing.retail.price) : null);
                    return (
                      <Link
                        key={product.id}
                        href={`/${locale}/product/${product.id}`}
                        className="group flex items-center gap-3 rounded-2xl border border-[#EFE6D5] bg-[#FAF8F4] p-2.5 transition hover:border-[#830283] hover:bg-white"
                      >
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E8DEC8] bg-white flex items-center justify-center">
                          {product.primaryImage ? (
                            <img
                              src={product.primaryImage}
                              alt={product.title}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-[#9A742A]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className="text-xs font-bold text-[#4B004B] line-clamp-2 group-hover:text-[#830283]"
                            style={isBn ? { lineHeight: 1.5 } : undefined}
                          >
                            {product.title}
                          </p>
                          {price != null && (
                            <p className="mt-1 text-sm font-bold text-[#830283]">
                              ৳{Number(price).toLocaleString()}
                            </p>
                          )}
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A742A]">
                            {isBn ? 'পণ্য দেখুন' : 'View Product'} <ArrowRight className="h-3 w-3" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* Related Posts */}
        {relatedPosts.length > 0 && (
          <section className="mt-14 space-y-5">
            <h2 className="font-serif text-2xl font-bold text-[#4B004B]">
              {isBn ? 'সম্পর্কিত আরও পোস্ট' : 'Related Stories from Blooming Blog'}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedPosts.map((rp) => (
                <BlogCard key={rp.id} post={rp} locale={locale} compact />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
