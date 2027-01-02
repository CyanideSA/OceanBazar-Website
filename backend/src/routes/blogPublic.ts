import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { cacheResponse, invalidateCache } from '../cache/cacheMiddleware';
import { routeParam } from '../utils/params';
import { formatProduct } from './products';
import { sanitizeCommentBody } from '../lib/blogSanitizer';

const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const commentCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many comments in a short time. Please wait a few minutes.' },
});

function publishedPostWhere(extra: Record<string, unknown> = {}) {
  return {
    status: 'published',
    OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
    ...extra,
  };
}

function primaryProductImage(product: any): string | null {
  const assets = Array.isArray(product?.productAssets) ? product.productAssets : [];
  const sorted = [...assets].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const hit = sorted.find((a) => a?.isPrimary && a?.assetType !== 'video')
    || sorted.find((a) => a?.assetType !== 'video')
    || sorted[0];
  return hit?.url || null;
}

function pickLocalized(lang: string, enVal: string | null | undefined, bnVal: string | null | undefined): string {
  const en = String(enVal || '').trim();
  const bn = String(bnVal || '').trim();
  return lang === 'bn' ? (bn || en) : (en || bn);
}

function formatGroupBrief(g: any, lang: string) {
  return {
    id: g.id,
    slug: g.slug,
    name: pickLocalized(lang, g.nameEn, g.nameBn),
    nameEn: g.nameEn || '',
    nameBn: g.nameBn || '',
    description: pickLocalized(lang, g.descriptionEn, g.descriptionBn),
    descriptionEn: g.descriptionEn || '',
    descriptionBn: g.descriptionBn || '',
    coverImageUrl: g.coverImageUrl || null,
    color: g.color || '#4B004B',
  };
}

function formatPostSummary(row: any, lang: string) {
  const groups = (row.groups || [])
    .map((l: any) => l?.group)
    .filter((g: any) => g && g.active !== false)
    .map((g: any) => formatGroupBrief(g, lang));

  const linkedProducts = (row.products || [])
    .map((l: any) => {
      const p = l?.product;
      if (!p || !['active', 'published'].includes(p.status)) return null;
      const retail = Array.isArray(p.pricing) ? p.pricing.find((pr: any) => pr.customerType === 'retail') || p.pricing[0] : null;
      return {
        id: p.id,
        title: pickLocalized(lang, p.titleEn, p.titleBn),
        titleEn: p.titleEn,
        titleBn: p.titleBn,
        imageUrl: primaryProductImage(p),
        retailPrice: retail?.price != null ? Number(retail.price) : null,
        stock: p.stock ?? 0,
      };
    })
    .filter(Boolean);

  return {
    id: row.id,
    slug: row.slug,
    title: pickLocalized(lang, row.titleEn, row.titleBn),
    titleEn: row.titleEn || '',
    titleBn: row.titleBn || '',
    excerpt: pickLocalized(lang, row.excerptEn, row.excerptBn),
    excerptEn: row.excerptEn || '',
    excerptBn: row.excerptBn || '',
    coverImageUrl: row.coverImageUrl || null,
    showCoverInPost: row.showCoverInPost !== false,
    isPinned: Boolean(row.isPinned),
    pinOrder: Number(row.pinOrder ?? 0),
    showInSlideshow: row.showInSlideshow !== false,
    commentsEnabled: row.commentsEnabled !== false,
    readingTimeMin: Number(row.readingTimeMin ?? 1),
    imageCount: Number(row.imageCount ?? 0),
    videoCount: Number(row.videoCount ?? 0),
    viewCount: Number(row.viewCount ?? 0),
    authorName: row.authorName || 'Blooming Buy Editorial',
    publishedAt: row.publishedAt || row.createdAt,
    updatedAt: row.updatedAt,
    groups,
    linkedProducts,
    productCount: row._count?.products ?? linkedProducts.length,
    commentCount: row._count?.comments ?? 0,
  };
}

/** GET /api/blog/slideshow — Top 8 published slideshow posts for homepage carousel */
router.get(
  '/slideshow',
  cacheResponse({ ttlSeconds: 60, keyPrefix: 'bff:blog:slideshow' }),
  async (req: Request, res: Response) => {
    try {
      const lang = String(req.query.lang || 'en');
      const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 8));
      const rows = await db.blogPost.findMany({
        where: publishedPostWhere({ showInSlideshow: true }),
        orderBy: [{ isPinned: 'desc' }, { pinOrder: 'asc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: limit,
        include: {
          groups: {
            orderBy: { sortOrder: 'asc' },
            include: { group: true },
          },
          products: {
            orderBy: { sortOrder: 'asc' },
            take: 3,
            where: { product: { status: { in: ['active', 'published'] } } },
            include: {
              product: {
                select: {
                  id: true,
                  titleEn: true,
                  titleBn: true,
                  status: true,
                  stock: true,
                  productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                  pricing: { take: 2 },
                },
              },
            },
          },
          _count: {
            select: {
              products: true,
              comments: { where: { status: 'visible', parentId: null } },
            },
          },
        },
      });

      res.json({ posts: rows.map((r: any) => formatPostSummary(r, lang)) });
    } catch (err: any) {
      console.error('[blog public] slideshow failed:', err);
      res.json({ posts: [] });
    }
  }
);

/** GET /api/blog/groups — Active groups/libraries with published post counts */
router.get(
  '/groups',
  cacheResponse({ ttlSeconds: 60, keyPrefix: 'bff:blog:groups' }),
  async (req: Request, res: Response) => {
    try {
      const lang = String(req.query.lang || 'en');
      const now = new Date();
      const rows = await db.blogGroup.findMany({
        where: { active: true, showOnBlog: true },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        include: {
          posts: {
            where: {
              post: {
                status: 'published',
                OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
              },
            },
            select: { postId: true, post: { select: { coverImageUrl: true } } },
            orderBy: { sortOrder: 'asc' },
          },
        },
      });

      res.json({
        groups: rows.map((g: any) => ({
          ...formatGroupBrief(g, lang),
          coverImageUrl: g.coverImageUrl || g.posts?.find((p: any) => p?.post?.coverImageUrl)?.post?.coverImageUrl || null,
          postCount: Array.isArray(g.posts) ? g.posts.length : 0,
        })),
      });
    } catch (err: any) {
      console.error('[blog public] groups failed:', err);
      res.json({ groups: [] });
    }
  }
);

/** GET /api/blog/groups/:slugOrId — Single group + paginated published posts */
router.get('/groups/:slugOrId', async (req: Request, res: Response) => {
  try {
    const key = routeParam(req.params.slugOrId).trim();
    const lang = String(req.query.lang || 'en');
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));

    const group = await db.blogGroup.findFirst({
      where: { active: true, OR: [{ slug: key }, { id: key }] },
    });
    if (!group) {
      res.status(404).json({ error: 'Blog library not found' });
      return;
    }

    const now = new Date();
    const where = {
      groupId: group.id,
      post: {
        status: 'published',
        OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
    };

    const [total, links] = await Promise.all([
      db.blogPostGroup.count({ where }),
      db.blogPostGroup.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [
          { post: { isPinned: 'desc' } },
          { sortOrder: 'asc' },
          { post: { publishedAt: 'desc' } },
        ],
        include: {
          post: {
            include: {
              groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
              products: {
                orderBy: { sortOrder: 'asc' },
                take: 3,
                where: { product: { status: { in: ['active', 'published'] } } },
                include: {
                  product: {
                    select: {
                      id: true, titleEn: true, titleBn: true, status: true, stock: true,
                      productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                      pricing: { take: 2 },
                    },
                  },
                },
              },
              _count: {
                select: {
                  products: true,
                  comments: { where: { status: 'visible', parentId: null } },
                },
              },
            },
          },
        },
      }),
    ]);

    res.json({
      group: { ...formatGroupBrief(group, lang), postCount: total },
      posts: links.map((l: any) => formatPostSummary(l.post, lang)),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err: any) {
    console.error('[blog public] group detail failed:', err);
    res.status(500).json({ error: 'Failed to load blog library' });
  }
});

/** GET /api/blog/posts — Paginated public blog feed */
router.get(
  '/posts',
  cacheResponse({ ttlSeconds: 45, keyPrefix: 'bff:blog:posts' }),
  async (req: Request, res: Response) => {
    try {
      const lang = String(req.query.lang || 'en');
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
      const groupKey = String(req.query.group || '').trim();
      const pinnedOnly = String(req.query.pinned || '') === '1' || String(req.query.pinned || '') === 'true';
      const search = String(req.query.search || '').trim();

      const andClauses: Record<string, unknown>[] = [publishedPostWhere()];
      if (pinnedOnly) andClauses.push({ isPinned: true });
      if (groupKey) {
        andClauses.push({
          groups: {
            some: {
              group: { active: true, OR: [{ slug: groupKey }, { id: groupKey }] },
            },
          },
        });
      }
      if (search) {
        andClauses.push({
          OR: [
            { titleEn: { contains: search, mode: 'insensitive' } },
            { titleBn: { contains: search, mode: 'insensitive' } },
            { excerptEn: { contains: search, mode: 'insensitive' } },
            { excerptBn: { contains: search, mode: 'insensitive' } },
          ],
        });
      }

      const where = { AND: andClauses };
      const [total, rows] = await Promise.all([
        db.blogPost.count({ where }),
        db.blogPost.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ isPinned: 'desc' }, { pinOrder: 'asc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
          include: {
            groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
            products: {
              orderBy: { sortOrder: 'asc' },
              take: 3,
              where: { product: { status: { in: ['active', 'published'] } } },
              include: {
                product: {
                  select: {
                    id: true, titleEn: true, titleBn: true, status: true, stock: true,
                    productAssets: { orderBy: { sortOrder: 'asc' }, take: 2 },
                    pricing: { take: 2 },
                  },
                },
              },
            },
            _count: {
              select: {
                products: true,
                comments: { where: { status: 'visible', parentId: null } },
              },
            },
          },
        }),
      ]);

      res.json({
        posts: rows.map((r: any) => formatPostSummary(r, lang)),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      });
    } catch (err: any) {
      console.error('[blog public] posts failed:', err);
      res.status(500).json({ error: 'Failed to load Blooming Blog posts' });
    }
  }
);

/** GET /api/blog/by-product/:productId — Published posts featuring a product */
router.get(
  '/by-product/:productId',
  cacheResponse({ ttlSeconds: 60, keyPrefix: 'bff:blog:by-product' }),
  async (req: Request, res: Response) => {
    try {
      const productId = routeParam(req.params.productId).trim().toUpperCase();
      const lang = String(req.query.lang || 'en');
      const now = new Date();
      const links = await db.blogPostProduct.findMany({
        where: {
          productId,
          post: {
            status: 'published',
            OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
          },
        },
        orderBy: [{ post: { isPinned: 'desc' } }, { post: { publishedAt: 'desc' } }],
        take: 6,
        include: {
          post: {
            include: {
              groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
              _count: {
                select: {
                  products: true,
                  comments: { where: { status: 'visible', parentId: null } },
                },
              },
            },
          },
        },
      });
      res.json({ posts: links.map((l: any) => formatPostSummary(l.post, lang)) });
    } catch (err: any) {
      console.error('[blog public] by-product failed:', err);
      res.json({ posts: [] });
    }
  }
);

/** GET /api/blog/posts/:slugOrId — Full single post + connected products + related posts */
router.get('/posts/:slugOrId', async (req: Request, res: Response) => {
  try {
    const key = routeParam(req.params.slugOrId).trim();
    const lang = String(req.query.lang || 'en');

    const row = await db.blogPost.findFirst({
      where: {
        AND: [
          publishedPostWhere(),
          { OR: [{ slug: key }, { id: key }] },
        ],
      },
      include: {
        groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
        products: {
          orderBy: { sortOrder: 'asc' },
          where: { product: { status: { in: ['active', 'published'] } } },
          include: {
            product: {
              include: {
                productAssets: { orderBy: { sortOrder: 'asc' }, take: 6 },
                pricing: true,
                productCategories: { include: { category: true } },
                brandRelation: true,
                productTags: { include: { tags: true } },
                trustBadges: { orderBy: { sortOrder: 'asc' }, include: { badge: true } },
                metrics: true,
              },
            },
          },
        },
        _count: {
          select: {
            products: true,
            comments: { where: { status: 'visible', parentId: null } },
          },
        },
      },
    });

    if (!row) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }

    // Increment view count asynchronously (non-blocking)
    db.blogPost
      .update({ where: { id: row.id }, data: { viewCount: { increment: 1 } } })
      .catch(() => {});

    const groupIds = (row.groups || []).map((g: any) => g.groupId);
    const relatedRows = await db.blogPost.findMany({
      where: {
        AND: [
          publishedPostWhere(),
          { id: { not: row.id } },
          ...(groupIds.length ? [{ groups: { some: { groupId: { in: groupIds } } } }] : []),
        ],
      },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
      take: 3,
      include: {
        groups: { orderBy: { sortOrder: 'asc' }, include: { group: true } },
        _count: { select: { products: true, comments: { where: { status: 'visible', parentId: null } } } },
      },
    });

    const formattedProducts = (row.products || [])
      .map((l: any) => {
        if (!l?.product) return null;
        return {
          ...formatProduct(l.product, lang),
          blogNote: pickLocalized(lang, l.noteEn, l.noteBn) || null,
        };
      })
      .filter(Boolean);

    const summary = formatPostSummary(row, lang);
    const contentHtml = pickLocalized(lang, row.contentHtmlEn, row.contentHtmlBn);

    res.json({
      post: {
        ...summary,
        contentHtml,
        contentHtmlEn: row.contentHtmlEn || '',
        contentHtmlBn: row.contentHtmlBn || '',
        seoTitle: row.seoTitle || summary.title,
        seoDescription: row.seoDescription || summary.excerpt,
        products: formattedProducts,
      },
      relatedPosts: relatedRows.map((r: any) => formatPostSummary(r, lang)),
    });
  } catch (err: any) {
    console.error('[blog public] post detail failed:', err);
    res.status(500).json({ error: 'Failed to load blog post' });
  }
});

// ─── Customer Comments (Public View-Only + Auth-Gated Posting) ───────────────

/** GET /api/blog/posts/:slugOrId/comments — Publicly readable; marks isOwner when customer JWT present */
router.get('/posts/:slugOrId/comments', optionalAuth, async (req: Request, res: Response) => {
  try {
    const key = routeParam(req.params.slugOrId).trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const post = await db.blogPost.findFirst({
      where: { AND: [publishedPostWhere(), { OR: [{ slug: key }, { id: key }] }] },
      select: { id: true, commentsEnabled: true },
    });
    if (!post) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }

    const where = { postId: post.id, status: 'visible', parentId: null };
    const [total, rows] = await Promise.all([
      db.blogComment.count({ where }),
      db.blogComment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, profileImage: true } },
          replies: {
            where: { status: 'visible' },
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              authorName: true,
              isAdminReply: true,
              body: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      }),
    ]);

    const viewerUserId = req.user?.userId || null;

    res.json({
      commentsEnabled: post.commentsEnabled !== false,
      comments: rows.map((c: any) => ({
        id: c.id,
        authorName: c.user?.name || c.authorName || 'Customer',
        avatarUrl: c.user?.profileImage || null,
        isAdminReply: Boolean(c.isAdminReply),
        isOwner: Boolean(viewerUserId && c.userId && c.userId === viewerUserId),
        body: c.body,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        replies: (c.replies || []).map((r: any) => ({
          id: r.id,
          authorName: r.authorName || 'Blooming Buy',
          isAdminReply: Boolean(r.isAdminReply),
          body: r.body,
          createdAt: r.createdAt,
        })),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err: any) {
    console.error('[blog public] list comments failed:', err);
    res.status(500).json({ error: 'Failed to load comments' });
  }
});

/** POST /api/blog/posts/:slugOrId/comments — Logged-in customer accounts only */
router.post('/posts/:slugOrId/comments', requireAuth, commentCreateLimiter, async (req: Request, res: Response) => {
  try {
    const key = routeParam(req.params.slugOrId).trim();
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: 'Please sign in to post a comment' });
      return;
    }

    const [post, user] = await Promise.all([
      db.blogPost.findFirst({
        where: { AND: [publishedPostWhere(), { OR: [{ slug: key }, { id: key }] }] },
        select: { id: true, commentsEnabled: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, accountStatus: true, profileImage: true },
      }),
    ]);

    if (!post) {
      res.status(404).json({ error: 'Blog post not found' });
      return;
    }
    if (post.commentsEnabled === false) {
      res.status(403).json({ error: 'Comments are disabled for this post' });
      return;
    }
    if (!user || user.accountStatus === 'suspended') {
      res.status(403).json({ error: 'Active customer account required to comment' });
      return;
    }

    const cleanBody = sanitizeCommentBody(req.body?.body);
    if (!cleanBody) {
      res.status(400).json({ error: 'Comment text is required' });
      return;
    }

    const created = await db.blogComment.create({
      data: {
        postId: post.id,
        userId: user.id,
        authorName: (user.name || 'Customer').slice(0, 120),
        isAdminReply: false,
        body: cleanBody,
        status: 'visible',
      },
    });

    void invalidateCache('bff:blog');

    res.status(201).json({
      comment: {
        id: created.id,
        authorName: created.authorName,
        avatarUrl: user.profileImage || null,
        isAdminReply: false,
        isOwner: true,
        body: created.body,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
        replies: [],
      },
    });
  } catch (err: any) {
    console.error('[blog public] create comment failed:', err);
    res.status(500).json({ error: 'Failed to post comment' });
  }
});

/** PUT /api/blog/comments/:id — Customer edits their own comment */
router.put('/comments/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = routeParam(req.params.id).trim();
    const userId = req.user?.userId;
    const existing = await db.blogComment.findUnique({ where: { id } });
    if (!existing || existing.status === 'hidden') {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    if (!userId || existing.userId !== userId || existing.isAdminReply) {
      res.status(403).json({ error: 'You can only edit your own comments' });
      return;
    }
    const cleanBody = sanitizeCommentBody(req.body?.body);
    if (!cleanBody) {
      res.status(400).json({ error: 'Comment text is required' });
      return;
    }
    const updated = await db.blogComment.update({
      where: { id },
      data: { body: cleanBody },
    });
    res.json({
      comment: {
        id: updated.id,
        body: updated.body,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err: any) {
    console.error('[blog public] edit comment failed:', err);
    res.status(500).json({ error: 'Failed to update comment' });
  }
});

/** DELETE /api/blog/comments/:id — Customer deletes their own comment */
router.delete('/comments/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = routeParam(req.params.id).trim();
    const userId = req.user?.userId;
    const existing = await db.blogComment.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    if (!userId || existing.userId !== userId || existing.isAdminReply) {
      res.status(403).json({ error: 'You can only delete your own comments' });
      return;
    }
    await db.blogComment.delete({ where: { id } });
    void invalidateCache('bff:blog');
    res.json({ ok: true });
  } catch (err: any) {
    console.error('[blog public] delete comment failed:', err);
    res.status(500).json({ error: 'Failed to delete comment' });
  }
});

export default router;
