import type { Product } from '@/types';
import {
  fetchStorefrontJson,
  STOREFRONT_API_URL,
  shouldSkipBuildFetch,
} from '@/lib/fetchStorefrontCatalog';

export interface BlogGroupBrief {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  nameBn: string;
  description?: string;
  descriptionEn?: string;
  descriptionBn?: string;
  coverImageUrl?: string | null;
  color?: string;
  postCount?: number;
}

export interface BlogLinkedProductBrief {
  id: string;
  title: string;
  titleEn?: string;
  titleBn?: string;
  imageUrl?: string | null;
  retailPrice?: number | null;
  stock?: number;
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  titleBn: string;
  excerpt: string;
  excerptEn?: string;
  excerptBn?: string;
  coverImageUrl: string | null;
  showCoverInPost?: boolean;
  isPinned: boolean;
  pinOrder?: number;
  showInSlideshow?: boolean;
  commentsEnabled?: boolean;
  readingTimeMin: number;
  imageCount?: number;
  videoCount?: number;
  viewCount?: number;
  authorName?: string;
  publishedAt: string;
  updatedAt?: string;
  groups: BlogGroupBrief[];
  linkedProducts?: BlogLinkedProductBrief[];
  productCount?: number;
  commentCount?: number;
}

export interface BlogPostDetail extends BlogPostSummary {
  contentHtml: string;
  contentHtmlEn?: string;
  contentHtmlBn?: string;
  seoTitle?: string;
  seoDescription?: string;
  products: Array<Product & { blogNote?: string | null }>;
}

export interface BlogCommentReply {
  id: string;
  authorName: string;
  isAdminReply: boolean;
  body: string;
  createdAt: string;
}

export interface BlogCommentItem {
  id: string;
  authorName: string;
  avatarUrl: string | null;
  isAdminReply: boolean;
  isOwner: boolean;
  body: string;
  createdAt: string;
  updatedAt?: string;
  replies: BlogCommentReply[];
}

export async function fetchBlogSlideshow(locale: string, limit = 8): Promise<BlogPostSummary[]> {
  if (shouldSkipBuildFetch()) return [];
  const data = await fetchStorefrontJson<{ posts?: BlogPostSummary[] }>(
    `${STOREFRONT_API_URL}/api/blog/slideshow?lang=${encodeURIComponent(locale)}&limit=${limit}`,
    30,
    ['blog-slideshow'],
  );
  return Array.isArray(data?.posts) ? data!.posts! : [];
}

export async function fetchBlogGroups(locale: string): Promise<BlogGroupBrief[]> {
  if (shouldSkipBuildFetch()) return [];
  const data = await fetchStorefrontJson<{ groups?: BlogGroupBrief[] }>(
    `${STOREFRONT_API_URL}/api/blog/groups?lang=${encodeURIComponent(locale)}`,
    60,
    ['blog-groups'],
  );
  return Array.isArray(data?.groups) ? data!.groups! : [];
}

export async function fetchBlogPosts(
  locale: string,
  opts?: { group?: string; pinned?: boolean; search?: string; page?: number; limit?: number },
): Promise<{ posts: BlogPostSummary[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
  const empty = { posts: [], pagination: { page: 1, limit: opts?.limit || 12, total: 0, pages: 1 } };
  if (shouldSkipBuildFetch()) return empty;
  const qs = new URLSearchParams({ lang: locale });
  if (opts?.group) qs.set('group', opts.group);
  if (opts?.pinned) qs.set('pinned', '1');
  if (opts?.search) qs.set('search', opts.search);
  if (opts?.page) qs.set('page', String(opts.page));
  if (opts?.limit) qs.set('limit', String(opts.limit));
  const data = await fetchStorefrontJson<{
    posts?: BlogPostSummary[];
    pagination?: { page: number; limit: number; total: number; pages: number };
  }>(`${STOREFRONT_API_URL}/api/blog/posts?${qs.toString()}`, 30, ['blog-posts']);
  return {
    posts: Array.isArray(data?.posts) ? data!.posts! : [],
    pagination: data?.pagination || empty.pagination,
  };
}

export async function fetchBlogGroupDetail(
  slug: string,
  locale: string,
  page = 1,
): Promise<{
  group: BlogGroupBrief;
  posts: BlogPostSummary[];
  pagination: { page: number; limit: number; total: number; pages: number };
} | null> {
  if (shouldSkipBuildFetch()) return null;
  const data = await fetchStorefrontJson<{
    group?: BlogGroupBrief;
    posts?: BlogPostSummary[];
    pagination?: { page: number; limit: number; total: number; pages: number };
  }>(
    `${STOREFRONT_API_URL}/api/blog/groups/${encodeURIComponent(slug)}?lang=${encodeURIComponent(locale)}&page=${page}`,
    30,
    ['blog-groups'],
  );
  if (!data?.group) return null;
  return {
    group: data.group,
    posts: Array.isArray(data.posts) ? data.posts : [],
    pagination: data.pagination || { page, limit: 12, total: 0, pages: 1 },
  };
}

export async function fetchBlogPostDetail(
  slug: string,
  locale: string,
): Promise<{ post: BlogPostDetail; relatedPosts: BlogPostSummary[] } | null> {
  if (shouldSkipBuildFetch()) return null;
  const data = await fetchStorefrontJson<{
    post?: BlogPostDetail;
    relatedPosts?: BlogPostSummary[];
  }>(
    `${STOREFRONT_API_URL}/api/blog/posts/${encodeURIComponent(slug)}?lang=${encodeURIComponent(locale)}`,
    30,
    ['blog-posts'],
  );
  if (!data?.post) return null;
  return {
    post: data.post,
    relatedPosts: Array.isArray(data.relatedPosts) ? data.relatedPosts : [],
  };
}
