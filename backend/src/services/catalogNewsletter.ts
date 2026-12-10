/**
 * Account-start catalog newsletter.
 * - Welcome catalog is rebuilt whenever an active product is added/updated.
 * - Customers enter the list when they open/create an account (email required).
 * - Existing catalog subscribers get a new-arrival notice on each new active product.
 */
import { prisma } from '../lib/prisma';
import { v4 as uuidv4 } from 'uuid';
import { sendMail, emailWrapper } from './emailService';

const CATALOG_SUB_TEMPLATE = 'catalog_newsletter_subscriber';
const CATALOG_WELCOME_TEMPLATE = 'catalog_newsletter_welcome';
const CATALOG_NEW_PRODUCT_TEMPLATE = 'catalog_newsletter_new_product';
const STORE_URL = (process.env.PUBLIC_STORE_URL || process.env.FULL_SITE_ORIGIN || 'https://bloomingbuy.shop').replace(/\/$/, '');

type CatalogProduct = {
  id: string;
  titleEn: string;
  titleBn: string | null;
  brand: string | null;
  price: number | null;
  image: string | null;
  category: string | null;
};

async function ensureSubscriberTables() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS catalog_newsletter_subscribers (
      email       VARCHAR(255) PRIMARY KEY,
      user_id     VARCHAR(255),
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS catalog_newsletter_edition (
      id            INT PRIMARY KEY DEFAULT 1,
      version       INT NOT NULL DEFAULT 1,
      product_count INT NOT NULL DEFAULT 0,
      html_body     TEXT,
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await prisma.$executeRawUnsafe(`
    INSERT INTO catalog_newsletter_edition (id, version, product_count, html_body)
    VALUES (1, 1, 0, NULL)
    ON CONFLICT (id) DO NOTHING;
  `);
}

function money(n: number | null | undefined) {
  return `৳${Number(n || 0).toLocaleString('en-BD')}`;
}

async function loadCatalogProducts(limit = 24): Promise<CatalogProduct[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      title_en: string;
      title_bn: string | null;
      brand: string | null;
      price: number | null;
      image: string | null;
      category: string | null;
    }>
  >`
    SELECT
      p.id,
      p.title_en,
      p.title_bn,
      COALESCE(b.name_en, p.brand) AS brand,
      pp.price::float AS price,
      pa.url AS image,
      c.name_en AS category
    FROM products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN product_pricing pp ON pp.product_id = p.id AND pp.customer_type = 'retail'
    LEFT JOIN product_assets pa ON pa.product_id = p.id AND pa.is_primary = true AND pa.asset_type = 'image'
    LEFT JOIN product_category_map pcm ON pcm.product_id = p.id AND pcm.is_primary = true
    LEFT JOIN categories c ON c.id = pcm.category_id
    WHERE p.status = 'active'
    ORDER BY p.updated_at DESC NULLS LAST, p.created_at DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => ({
    id: r.id,
    titleEn: r.title_en,
    titleBn: r.title_bn,
    brand: r.brand,
    price: r.price,
    image: r.image,
    category: r.category,
  }));
}

function renderCatalogHtml(products: CatalogProduct[], opts?: { headline?: string; intro?: string }) {
  const cards = products
    .map((p) => {
      const href = `${STORE_URL}/en/product/${encodeURIComponent(p.id)}`;
      const img = p.image
        ? `<img src="${p.image}" alt="" width="120" height="120" style="width:120px;height:120px;object-fit:cover;border-radius:12px;display:block;background:#f8fafc;" />`
        : `<div style="width:120px;height:120px;border-radius:12px;background:#e2e8f0;"></div>`;
      return `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid #e5e7eb;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td width="132" valign="top">${img}</td>
                <td valign="top" style="padding-left:14px;">
                  <a href="${href}" style="color:#4c1d95;text-decoration:none;font-weight:700;font-size:15px;line-height:1.35;">${p.titleEn}</a>
                  <div style="color:#64748b;font-size:12px;margin-top:4px;">${[p.brand, p.category].filter(Boolean).join(' · ')}</div>
                  <div style="color:#1e7eb8;font-weight:800;font-size:15px;margin-top:8px;">${money(p.price)}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join('');

  return `
    <h2 style="margin:0 0 8px;color:#4c1d95;font-size:22px;">${opts?.headline || 'Blooming Buy Catalog'}</h2>
    <p style="margin:0 0 18px;color:#475569;font-size:14px;line-height:1.6;">
      ${opts?.intro || 'Authentic international brands for retail & wholesale across Bangladesh — curated for you.'}
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${cards}</table>
    <p style="margin:22px 0 0;">
      <a href="${STORE_URL}/en/products" style="display:inline-block;background:#1e7eb8;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px;">
        Browse full catalog
      </a>
    </p>
  `;
}

export async function rebuildCatalogEdition(): Promise<{ version: number; productCount: number; html: string }> {
  await ensureSubscriberTables();
  const products = await loadCatalogProducts(24);
  const html = renderCatalogHtml(products, {
    headline: 'Blooming Buy Product Catalog',
    intro: 'Your professional ecommerce catalogue of authentic products, categories, and featured arrivals.',
  });
  const rows = await prisma.$queryRaw<Array<{ version: number }>>`
    UPDATE catalog_newsletter_edition
    SET version = version + 1,
        product_count = ${products.length},
        html_body = ${html},
        updated_at = NOW()
    WHERE id = 1
    RETURNING version
  `;
  const version = Number(rows[0]?.version || 1);
  return { version, productCount: products.length, html };
}

async function getCatalogEditionHtml(): Promise<{ version: number; html: string; productCount: number }> {
  await ensureSubscriberTables();
  const rows = await prisma.$queryRaw<Array<{ version: number; html_body: string | null; product_count: number }>>`
    SELECT version, html_body, product_count FROM catalog_newsletter_edition WHERE id = 1 LIMIT 1
  `;
  if (!rows[0]?.html_body) {
    const rebuilt = await rebuildCatalogEdition();
    return { version: rebuilt.version, html: rebuilt.html, productCount: rebuilt.productCount };
  }
  return {
    version: Number(rows[0].version || 1),
    html: String(rows[0].html_body),
    productCount: Number(rows[0].product_count || 0),
  };
}

export async function enrollAccountForCatalogNewsletter(opts: {
  email?: string | null;
  userId?: string | null;
  name?: string | null;
}): Promise<{ enrolled: boolean; emailed: boolean }> {
  const email = String(opts.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { enrolled: false, emailed: false };
  }
  await ensureSubscriberTables();
  const existing = await prisma.$queryRaw<Array<{ email: string }>>`
    SELECT email FROM catalog_newsletter_subscribers WHERE email = ${email} LIMIT 1
  `;
  const isNew = existing.length === 0;
  await prisma.$executeRaw`
    INSERT INTO catalog_newsletter_subscribers (email, user_id, created_at, updated_at)
    VALUES (${email}, ${opts.userId || null}, NOW(), NOW())
    ON CONFLICT (email) DO UPDATE
      SET user_id = COALESCE(EXCLUDED.user_id, catalog_newsletter_subscribers.user_id),
          updated_at = NOW()
  `;
  try {
    await prisma.$executeRaw`
      INSERT INTO email_logs (id, to_address, subject, template, status, created_at)
      VALUES (${uuidv4()}, ${email}, 'Catalog newsletter enrolled', ${CATALOG_SUB_TEMPLATE}, 'success', NOW())
    `;
  } catch { /* non-fatal */ }

  if (!isNew) return { enrolled: true, emailed: false };

  const edition = await getCatalogEditionHtml();
  const greeting = opts.name ? `Hi ${opts.name},` : 'Welcome to Blooming Buy,';
  const body = `
    <p style="color:#334155;font-size:15px;line-height:1.6;margin:0 0 16px;">
      ${greeting} your account is open — here is the latest Blooming Buy catalogue (edition v${edition.version}).
      You’ll also get a short alert whenever we add a new authentic product.
    </p>
    ${edition.html}
  `;
  try {
    await sendMail(
      email,
      `Blooming Buy Catalog · ${edition.productCount} products`,
      emailWrapper(body),
      CATALOG_WELCOME_TEMPLATE,
    );
    return { enrolled: true, emailed: true };
  } catch {
    return { enrolled: true, emailed: false };
  }
}

export async function onActiveProductPublished(product: {
  id: string;
  titleEn?: string | null;
  titleBn?: string | null;
  brand?: string | null;
  status?: string | null;
}): Promise<void> {
  if (String(product.status || '').toLowerCase() !== 'active') return;
  await ensureSubscriberTables();
  const edition = await rebuildCatalogEdition();

  let image: string | null = null;
  let price: number | null = null;
  try {
    const media = await prisma.$queryRaw<Array<{ url: string | null; price: number | null }>>`
      SELECT pa.url, pp.price::float AS price
      FROM products p
      LEFT JOIN product_assets pa ON pa.product_id = p.id AND pa.is_primary = true AND pa.asset_type = 'image'
      LEFT JOIN product_pricing pp ON pp.product_id = p.id AND pp.customer_type = 'retail'
      WHERE p.id = ${product.id}
      LIMIT 1
    `;
    image = media[0]?.url || null;
    price = media[0]?.price ?? null;
  } catch { /* ignore */ }

  const href = `${STORE_URL}/en/product/${encodeURIComponent(product.id)}`;
  const title = product.titleEn || product.titleBn || 'New arrival';
  const card = `
    <h2 style="margin:0 0 8px;color:#4c1d95;">New on Blooming Buy</h2>
    <p style="margin:0 0 14px;color:#475569;font-size:14px;line-height:1.6;">
      A new authentic product just joined the catalogue. Your welcome catalog edition is now <strong>v${edition.version}</strong>.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 16px;">
      <tr>
        <td width="120" valign="top">
          ${
            image
              ? `<img src="${image}" alt="" width="110" height="110" style="border-radius:12px;object-fit:cover;display:block;" />`
              : ''
          }
        </td>
        <td valign="top" style="padding-left:14px;">
          <a href="${href}" style="color:#4c1d95;font-weight:700;text-decoration:none;font-size:16px;">${title}</a>
          <div style="color:#64748b;font-size:12px;margin-top:4px;">${product.brand || ''}</div>
          <div style="color:#1e7eb8;font-weight:800;margin-top:8px;">${money(price)}</div>
        </td>
      </tr>
    </table>
    <a href="${href}" style="display:inline-block;background:#f05a22;color:#fff;text-decoration:none;font-weight:700;padding:11px 16px;border-radius:10px;">View product</a>
  `;

  const subs = await prisma.$queryRaw<Array<{ email: string }>>`
    SELECT email FROM catalog_newsletter_subscribers ORDER BY updated_at DESC LIMIT 500
  `;
  for (const sub of subs) {
    sendMail(
      sub.email,
      `New arrival · ${title}`,
      emailWrapper(card),
      CATALOG_NEW_PRODUCT_TEMPLATE,
    ).catch(() => {});
  }
}
