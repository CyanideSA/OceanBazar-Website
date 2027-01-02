/**
 * Idempotent demo trust badges + product links.
 * Shared by `npm run seed:trust-badges` and POST /api/admin/trust-badges/seed-demo.
 */

export const DEMO_TRUST_BADGES = [
  {
    slug: 'authentic-skin-safe',
    nameEn: '100% Authentic & Skin-Safe',
    nameBn: '১০০% অরিজিনাল ও ত্বক-নিরাপদ',
    descriptionEn:
      'Sealed, genuine beauty & skin care — checked by Blooming Buy before it ships.',
    descriptionBn:
      'সিল করা, আসল বিউটি ও স্কিন কেয়ার পণ্য — পাঠানোর আগে Blooming Buy যাচাই করে।',
    iconType: 'preset',
    iconKey: 'ShieldCheck',
    color: '#4B004B',
    active: true,
    showOnHome: true,
    sortOrder: 0,
    patterns: [
      'mask',
      'শিট মাস্ক',
      'sheet mask',
      'skin',
      'স্কিন',
      'serum',
      'cream',
      'স্কিনকেয়ার',
      'skincare',
    ],
  },
  {
    slug: 'quality-verified',
    nameEn: 'Blooming Buy Quality Verified',
    nameBn: 'ব্লুমিং বাই কোয়ালিটি ভেরিফায়েড',
    descriptionEn:
      'Hand-checked nails, tops & jewellery — true to photo, quality you can trust.',
    descriptionBn:
      'হাতে যাচাই করা নেইলস, টপস ও গহনা — ছবির মতোই, ভরসার মান।',
    iconType: 'preset',
    iconKey: 'BadgeCheck',
    color: '#C9A86A',
    active: true,
    showOnHome: true,
    sortOrder: 1,
    patterns: [
      'nail',
      'nails',
      'নেইল',
      'top',
      'tops',
      'টপস',
      'jewellery',
      'jewelry',
      'bracelet',
      'earring',
      'bangle',
      'pendant',
      'গহনা',
    ],
  },
] as const;

type AnyPrisma = {
  trustBadge: {
    findUnique(args: { where: { slug: string } }): Promise<{ id: string; slug: string } | null>;
    create(args: { data: Record<string, unknown> }): Promise<{ id: string; slug: string }>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  };
  product: {
    findMany(args: Record<string, unknown>): Promise<
      Array<{
        id: string;
        titleEn?: string | null;
        titleBn?: string | null;
        productCategories?: Array<{ category?: { nameEn?: string | null; nameBn?: string | null; slug?: string | null } }>;
        productTags?: Array<{ tags?: { name_en?: string | null; name_bn?: string | null; slug?: string | null } }>;
      }>
    >;
  };
  productTrustBadge: {
    findMany(args: Record<string, unknown>): Promise<Array<{ productId: string }>>;
    createMany(args: { data: Array<Record<string, unknown>>; skipDuplicates?: boolean }): Promise<{ count: number }>;
  };
};

function matchesPatterns(
  product: {
    titleEn?: string | null;
    titleBn?: string | null;
    productCategories?: Array<{ category?: { nameEn?: string | null; nameBn?: string | null; slug?: string | null } }>;
    productTags?: Array<{ tags?: { name_en?: string | null; name_bn?: string | null; slug?: string | null } }>;
  },
  patterns: readonly string[],
): boolean {
  const hay = [
    product.titleEn,
    product.titleBn,
    ...(product.productCategories || []).flatMap((c) => [
      c.category?.nameEn,
      c.category?.nameBn,
      c.category?.slug,
    ]),
    ...(product.productTags || []).flatMap((t) => [t.tags?.name_en, t.tags?.name_bn, t.tags?.slug]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return patterns.some((p) => hay.includes(String(p).toLowerCase()));
}

export async function seedDemoTrustBadges(prisma: AnyPrisma) {
  const summary: Array<{ slug: string; badgeId: string; linked: number; created: boolean }> = [];

  const candidates = await prisma.product.findMany({
    where: { status: { in: ['active', 'published'] } },
    take: 200,
    orderBy: [{ isBestSeller: 'desc' }, { ratingAvg: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      titleEn: true,
      titleBn: true,
      productCategories: {
        select: { category: { select: { nameEn: true, nameBn: true, slug: true } } },
      },
      productTags: {
        select: { tags: { select: { name_en: true, name_bn: true, slug: true } } },
      },
    },
  });

  for (const demo of DEMO_TRUST_BADGES) {
    let badge = await prisma.trustBadge.findUnique({ where: { slug: demo.slug } });
    let created = false;
    if (!badge) {
      badge = await prisma.trustBadge.create({
        data: {
          slug: demo.slug,
          nameEn: demo.nameEn,
          nameBn: demo.nameBn,
          descriptionEn: demo.descriptionEn,
          descriptionBn: demo.descriptionBn,
          iconType: demo.iconType,
          iconKey: demo.iconKey,
          color: demo.color,
          active: demo.active,
          showOnHome: demo.showOnHome,
          sortOrder: demo.sortOrder,
        },
      });
      created = true;
    }

    const existing = await prisma.productTrustBadge.findMany({
      where: { badgeId: badge.id },
      select: { productId: true },
    });
    const have = new Set(existing.map((e) => e.productId));
    let matched = candidates.filter((p) => matchesPatterns(p, demo.patterns) && !have.has(p.id)).slice(0, 8);
    if (matched.length === 0) {
      matched = candidates.filter((p) => !have.has(p.id)).slice(0, 8);
    }
    if (matched.length) {
      await prisma.productTrustBadge.createMany({
        data: matched.map((p, i) => ({
          productId: p.id,
          badgeId: badge!.id,
          sortOrder: have.size + i,
        })),
        skipDuplicates: true,
      });
    }
    const linked = have.size + matched.length;
    summary.push({ slug: demo.slug, badgeId: badge.id, linked, created });
    // eslint-disable-next-line no-console
    console.log(`[seed-trust-badges] ${demo.slug}: created=${created} linked≈${linked}`);
  }

  return { ok: true, summary };
}
