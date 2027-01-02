import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { getSeo, buildFaqJsonLd } from '../services/seoService';
import { getPublicSeoVerificationConfig } from '../services/growthOpsConfigService';

/**
 * Public, read-only SEO metadata, sitemap extras, verification tokens,
 * and free Google Merchant Center XML feed for the storefront.
 */
const router = Router();

const SITE_URL = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripHtml(html?: string | null): string {
  if (!html) return '';
  return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function toHttpsImg(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return `${SITE_URL}/brand/og-image.png`;
  if (/^http:\/\/res\.cloudinary\.com\//i.test(raw)) return raw.replace(/^http:\/\//i, 'https://');
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${SITE_URL}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

/** GET /api/seo/verification — GSC, Bing msvalidate.01 & IndexNow key */
router.get('/verification', async (_req: Request, res: Response) => {
  try {
    const data = await getPublicSeoVerificationConfig();
    res.set('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data);
  } catch {
    res.json({ google: '', bing: '', indexNowKey: '', indexNowEnabled: false });
  }
});

/** GET /api/seo/sitemap-extras — published Landing Pages & Ads Pages for sitemap.xml and llms-full.txt */
router.get('/sitemap-extras', async (_req: Request, res: Response) => {
  try {
    const [landingPages, adsPages] = await Promise.all([
      prisma.landingPage
        .findMany({
          where: { status: 'published' },
          select: { slug: true, titleEn: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
          take: 200,
        })
        .catch(() => []),
      prisma.adsPage
        .findMany({
          where: { active: true },
          select: { slug: true, titleEn: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
          take: 200,
        })
        .catch(() => []),
    ]);
    res.set('Cache-Control', 'public, max-age=300, s-maxage=600');
    res.json({ landingPages, adsPages });
  } catch {
    res.json({ landingPages: [], adsPages: [] });
  }
});

/**
 * GET /api/seo/google-merchant.xml
 * 100% Free Google Merchant Center RSS 2.0 XML Product Feed (Free Listings + Google AI Overviews).
 */
router.get('/google-merchant.xml', async (_req: Request, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      where: { status: { in: ['active', 'published'] } },
      include: {
        productAssets: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 6 },
        pricing: true,
        brandRelation: { select: { nameEn: true } },
        productCategories: {
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
          take: 1,
          include: { category: { select: { nameEn: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 1000,
    });

    const itemsXml = products
      .map((p: any) => {
        const link = `${SITE_URL}/en/product/${encodeURIComponent(p.id)}`;
        const title = String(p.titleEn || p.titleBn || 'Blooming Buy Product').trim().slice(0, 150);
        const desc = stripHtml(p.seoDescription || p.descriptionEn || title).slice(0, 5000) || title;
        const images = (p.productAssets || [])
          .filter((a: any) => (a.assetType || 'image') === 'image' && a.url)
          .map((a: any) => toHttpsImg(a.url));
        const primaryImg = images[0] || `${SITE_URL}/brand/og-image.png`;
        const extraImgs = images.slice(1, 5);
        const retailRow =
          (p.pricing || []).find((pr: any) => pr.customerType === 'retail') || (p.pricing || [])[0];
        const retail = Number(retailRow?.price ?? 0);
        const compareAt = Number(retailRow?.compareAt ?? 0);
        const stock = Number(p.stock ?? 1);
        const availability = stock > 0 ? 'in_stock' : 'out_of_stock';
        const brand = p.brandRelation?.nameEn || p.brand || 'Blooming Buy';
        const cat = p.productCategories?.[0]?.category?.nameEn || 'Health & Beauty';
        if (retail <= 0) return '';
        const priceLine =
          compareAt > retail && retail > 0
            ? `      <g:price>${compareAt.toFixed(2)} BDT</g:price>\n      <g:sale_price>${retail.toFixed(2)} BDT</g:sale_price>`
            : `      <g:price>${Math.max(retail, 1).toFixed(2)} BDT</g:price>`;

        return [
          '    <item>',
          `      <g:id>${escapeXml(p.id)}</g:id>`,
          `      <g:title>${escapeXml(title)}</g:title>`,
          `      <g:description>${escapeXml(desc)}</g:description>`,
          `      <g:link>${escapeXml(link)}</g:link>`,
          `      <g:image_link>${escapeXml(primaryImg)}</g:image_link>`,
          ...extraImgs.map((u: string) => `      <g:additional_image_link>${escapeXml(u)}</g:additional_image_link>`),
          `      <g:availability>${availability}</g:availability>`,
          priceLine,
          `      <g:condition>new</g:condition>`,
          `      <g:brand>${escapeXml(brand)}</g:brand>`,
          `      <g:product_type>${escapeXml(cat)}</g:product_type>`,
          p.sku ? `      <g:mpn>${escapeXml(p.sku)}</g:mpn>` : '',
          `      <g:identifier_exists>no</g:identifier_exists>`,
          `      <g:shipping>`,
          `        <g:country>BD</g:country>`,
          `        <g:service>Steadfast Nationwide COD</g:service>`,
          `        <g:price>${retail >= 1500 ? '0.00' : '70.00'} BDT</g:price>`,
          `      </g:shipping>`,
          '    </item>',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Blooming Buy Bangladesh — Product Feed</title>
    <link>${escapeXml(SITE_URL)}</link>
    <description>Curated authentic skincare, press-on nails, ornaments, hair care &amp; essentials in Bangladesh (BDT).</description>
${itemsXml}
  </channel>
</rss>`;

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=1800, s-maxage=3600');
    res.send(xml);
  } catch (err: any) {
    res.status(500).set('Content-Type', 'text/plain').send(`Feed generation failed: ${err?.message || 'unknown error'}`);
  }
});

router.get('/:entityType/:entityId', async (req: Request, res: Response) => {
  const locale = (req.query.locale as string) || 'en';
  const meta = await getSeo(String(req.params.entityType), String(req.params.entityId), locale);
  if (!meta) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const faqJsonLd = Array.isArray(meta.faq) ? buildFaqJsonLd(meta.faq as { question: string; answer: string }[]) : null;
  res.set('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400');
  res.json({
    metaTitle: meta.metaTitle,
    metaDescription: meta.metaDescription,
    keywords: meta.keywords,
    canonicalUrl: meta.canonicalUrl,
    ogTitle: meta.ogTitle,
    ogDescription: meta.ogDescription,
    ogImage: meta.ogImage,
    schemaJson: meta.schemaJson,
    faq: meta.faq,
    faqJsonLd,
    contentBlocks: meta.contentBlocks,
    seoScore: meta.seoScore,
  });
});

export default router;
