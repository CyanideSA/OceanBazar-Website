import type { Metadata } from 'next';
import { fetchBlogGroups, fetchBlogPosts } from '@/lib/blog';
import BlogHubClient from '@/components/blog/BlogHubClient';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

export const revalidate = 30;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const isBn = locale === 'bn';
  const title = isBn ? 'ব্লুমিং ব্লগ | Blooming Buy' : 'Blooming Blog — Stories, Guides & Tutorials | Blooming Buy';
  const description = isBn
    ? 'স্কিনকেয়ার, বিউটি টিউটোরিয়াল, ভিডিও গাইড এবং প্রোডাক্ট স্টোরি — ব্লুমিং বাই।'
    : 'Editorial guides, skincare tutorials, videos, and curated product libraries from Blooming Buy.';
  return {
    title,
    description,
    alternates: {
      canonical: `${SITE_URL}/${locale}/blog`,
      languages: {
        en: `${SITE_URL}/en/blog`,
        bn: `${SITE_URL}/bn/blog`,
        'x-default': `${SITE_URL}/en/blog`,
      },
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/${locale}/blog`,
      siteName: 'Blooming Buy',
      type: 'website',
    },
  };
}

export default async function BloomingBlogPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  const [feed, groups] = await Promise.all([
    fetchBlogPosts(locale, { page: 1, limit: 12 }),
    fetchBlogGroups(locale),
  ]);

  const breadcrumbs = [
    { name: locale === 'bn' ? 'হোম' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: locale === 'bn' ? 'ব্লুমিং ব্লগ' : 'Blooming Blog', url: `${SITE_URL}/${locale}/blog` },
  ];

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbs} />
      <BlogHubClient
        locale={locale}
        initialPosts={feed.posts}
        initialGroups={groups}
        initialTotal={feed.pagination.total}
      />
    </>
  );
}
