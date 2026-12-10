import { prisma } from '../lib/prisma';
import { generateEntityId } from '../utils/hexId';
import { isGoogleMerchantConfigured } from './googleMerchantService';
import { backfillAdsCatalogs, countFlashLabeledProducts } from './adsCatalogSyncService';
import {
  createAdCampaignScaffold,
  getMetaInsights,
  isMetaConfigured,
  listMetaGraphAds,
  listMetaGraphCampaigns,
  setMetaObjectStatus,
} from './meta/metaClient';
import { isMetaCapiConfigured } from './meta/metaCapiService';
import { ensureOrderAdsAttributionSchema } from '../lib/orderAdsAttribution';

const prismaAny = prisma as any;

let adsSchemaReady = false;

async function ensureAdsCampaignSchema(): Promise<void> {
  if (adsSchemaReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS ads_campaigns (
      id CHAR(8) PRIMARY KEY,
      platform VARCHAR(20) NOT NULL,
      name TEXT NOT NULL,
      template VARCHAR(40),
      objective VARCHAR(80),
      budget NUMERIC(12,2),
      status VARCHAR(30) DEFAULT 'paused',
      external_campaign_id TEXT,
      external_adset_id TEXT,
      landing_url TEXT,
      flash_sale_id TEXT,
      campaign_code TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS ads_ad_units (
      id CHAR(8) PRIMARY KEY,
      campaign_id CHAR(8) NOT NULL,
      platform VARCHAR(20),
      name TEXT,
      status VARCHAR(30) DEFAULT 'paused',
      external_ad_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  adsSchemaReady = true;
}

function storeBase(): string {
  return (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
}

async function metaContext(): Promise<{
  adAccountId: string | null;
  pageToken: string | undefined;
  pageId: string | null;
  catalogId: string | null;
}> {
  const account = await prismaAny.meta_accounts.findFirst({
    where: { status: 'connected' },
    orderBy: { updated_at: 'desc' },
  });
  return {
    adAccountId: account?.ad_account_id || process.env.META_AD_ACCOUNT_ID || null,
    pageToken: account?.page_access_token || process.env.META_PAGE_ACCESS_TOKEN || undefined,
    pageId: account?.page_id || process.env.META_PAGE_ID || null,
    catalogId: account?.catalog_id || process.env.META_CATALOG_ID || null,
  };
}

function googleAdsConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_ADS_DEVELOPER_TOKEN &&
      process.env.GOOGLE_ADS_CUSTOMER_ID &&
      (process.env.GOOGLE_ADS_REFRESH_TOKEN || process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
  );
}

export async function adsOverview() {
  await ensureAdsCampaignSchema();
  await ensureOrderAdsAttributionSchema();
  const ctx = await metaContext();

  const [localCount, activeCount, flashCount, attrRows, eventRows, paid] = await Promise.all([
    prisma.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM ads_campaigns`,
    prisma.$queryRaw<Array<{ c: bigint }>>`SELECT COUNT(*)::bigint AS c FROM ads_campaigns WHERE LOWER(status) IN ('active','created','enabled')`,
    countFlashLabeledProducts(),
    prisma.$queryRaw<Array<{ orders: bigint; revenue: number }>>`
      SELECT COUNT(DISTINCT o.id)::bigint AS orders, COALESCE(SUM(o.total), 0)::float AS revenue
      FROM order_ads_attribution a
      JOIN orders o ON o.id = a.order_id
      WHERE o.created_at >= NOW() - INTERVAL '30 days'
    `.catch(() => [{ orders: 0n, revenue: 0 }]),
    prisma.analyticsEvent.groupBy({
      by: ['eventType'],
      _count: { _all: true },
    }).catch(() => [] as Array<{ eventType: string; _count: { _all: number } }>),
    prisma.order.aggregate({
      _sum: { total: true },
      _count: { _all: true },
      _avg: { total: true },
      where: {
        createdAt: { gte: new Date(Date.now() - 30 * 86400000) },
        paymentStatus: { in: ['paid', 'under_verification', 'pending_verification'] },
      },
    }).catch(() => ({ _sum: { total: 0 }, _count: { _all: 0 }, _avg: { total: 0 } })),
  ]);

  const eventCounts: Record<string, number> = {};
  for (const row of eventRows as Array<{ eventType: string; _count: { _all: number } }>) {
    eventCounts[row.eventType] = row._count._all;
  }

  let metaInsights: Record<string, unknown> | null = null;
  if (ctx.adAccountId && ctx.pageToken) {
    const r = await getMetaInsights({
      objectId: `act_${String(ctx.adAccountId).replace(/^act_/, '')}`,
      pageToken: ctx.pageToken,
    });
    if (r.ok) metaInsights = r.row || null;
  }

  const attributedRevenue = Number(attrRows?.[0]?.revenue || 0);
  const attributedOrders = Number(attrRows?.[0]?.orders || 0);
  const spend = Number((metaInsights as { spend?: string } | null)?.spend || 0);
  const revenue = Number(paid._sum.total || 0);

  return {
    window: '30d',
    counts: {
      campaigns: Number(localCount?.[0]?.c || 0),
      activeCampaigns: Number(activeCount?.[0]?.c || 0),
      flashCatalogProducts: flashCount,
      attributedOrders,
    },
    revenue,
    attributedRevenue,
    spend,
    roas: spend > 0 ? attributedRevenue / spend : null,
    cpa: attributedOrders > 0 && spend > 0 ? spend / attributedOrders : null,
    aov: Number(paid._avg.total || 0),
    orders: paid._count._all,
    eventCounts,
    platform: {
      metaConfigured: isMetaConfigured(),
      metaCapi: isMetaCapiConfigured(),
      googleMerchant: isGoogleMerchantConfigured(),
      googleAds: googleAdsConfigured(),
      gtmId: Boolean(process.env.NEXT_PUBLIC_GTM_ID || 'GTM-WVRDDZ8N'),
      ga4: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || process.env.GA4_MEASUREMENT_ID),
      pixel: Boolean(process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID),
    },
    metaInsights,
  };
}

export async function listAdsCampaigns(filter?: { platform?: string; status?: string }) {
  await ensureAdsCampaignSchema();
  const ctx = await metaContext();
  const locals = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT * FROM ads_campaigns ORDER BY created_at DESC LIMIT 100
  `;
  const legacy = await prismaAny.meta_ad_campaigns.findMany({
    orderBy: { created_at: 'desc' },
    take: 50,
  }).catch(() => []);

  let live: Array<Record<string, unknown>> = [];
  if (ctx.adAccountId && ctx.pageToken) {
    const r = await listMetaGraphCampaigns({ adAccountId: ctx.adAccountId, pageToken: ctx.pageToken });
    if (r.ok) live = r.campaigns || [];
  }

  const byExternal = new Map<string, Record<string, unknown>>();
  for (const row of locals) {
    if (row.external_campaign_id) byExternal.set(String(row.external_campaign_id), row);
  }

  const merged = [
    ...locals.map((row) => ({
      id: row.id,
      platform: row.platform,
      name: row.name,
      template: row.template,
      objective: row.objective,
      budget: row.budget != null ? Number(row.budget) : null,
      status: row.status,
      externalId: row.external_campaign_id,
      flashSaleId: row.flash_sale_id,
      campaignCode: row.campaign_code,
      landingUrl: row.landing_url,
      source: 'local',
    })),
    ...legacy
      .filter((c: { external_campaign_id?: string }) => !byExternal.has(String(c.external_campaign_id || '')))
      .map((c: Record<string, unknown>) => ({
        id: c.id,
        platform: 'meta',
        name: c.name,
        template: null,
        objective: c.objective,
        budget: c.budget != null ? Number(c.budget) : null,
        status: c.status,
        externalId: c.external_campaign_id,
        source: 'meta_legacy',
      })),
    ...live
      .filter((c) => !byExternal.has(String(c.id)))
      .map((c) => ({
        id: String(c.id),
        platform: 'meta',
        name: c.name,
        template: null,
        objective: c.objective,
        budget: c.daily_budget ? Number(c.daily_budget) / 100 : null,
        status: String(c.effective_status || c.status || '').toLowerCase(),
        externalId: c.id,
        source: 'meta_live',
      })),
  ];

  return merged.filter((row) => {
    if (filter?.platform && String(row.platform) !== filter.platform) return false;
    if (filter?.status && String(row.status).toLowerCase() !== filter.status.toLowerCase()) return false;
    return true;
  });
}

export async function createAdsCampaign(input: {
  name?: string;
  platform?: string;
  template?: string;
  budget?: number;
  flashSaleId?: string;
  landingUrl?: string;
  createdBy?: string;
}) {
  await ensureAdsCampaignSchema();
  const platform = (input.platform || 'meta').toLowerCase();
  const template = input.template || 'always_on';
  const name =
    input.name ||
    (template === 'flash_sale'
      ? 'BloomingBuy Flash collection'
      : template === 'retargeting'
        ? 'BloomingBuy retargeting'
        : 'BloomingBuy catalog');
  const landing =
    input.landingUrl ||
    (template === 'flash_sale' && input.flashSaleId
      ? `${storeBase()}/en/flash-deals?sale=${encodeURIComponent(input.flashSaleId)}&utm_source=${platform}&utm_medium=paid&utm_campaign=flash_${input.flashSaleId}`
      : `${storeBase()}/en/products?utm_source=${platform}&utm_medium=paid&utm_campaign=${template}`);
  const campaignCode =
    template === 'flash_sale' && input.flashSaleId
      ? `flash_${input.flashSaleId}`
      : template;
  const objective =
    template === 'retargeting' ? 'OUTCOME_SALES' : template === 'flash_sale' ? 'OUTCOME_SALES' : 'OUTCOME_SALES';

  let externalId: string | null = null;
  let adsetId: string | null = null;
  let status = 'paused';
  let platformError: string | undefined;

  if (platform === 'meta') {
    const ctx = await metaContext();
    if (ctx.adAccountId) {
      const r = await createAdCampaignScaffold({
        adAccountId: ctx.adAccountId,
        name,
        objective,
        budget: input.budget,
        pageId: ctx.pageId || undefined,
        pageToken: ctx.pageToken,
      });
      if (r.ok) {
        externalId = r.campaignId || null;
        adsetId = r.adSetId || null;
        status = 'paused';
      } else {
        platformError = r.error;
        status = 'draft';
      }
    } else {
      status = 'draft';
      platformError = 'meta_ad_account_missing';
    }
  } else if (platform === 'google') {
    status = 'draft';
    platformError = googleAdsConfigured()
      ? 'google_ads_mutate_not_linked'
      : 'google_ads_api_not_connected';
  }

  const id = generateEntityId();
  await prisma.$executeRaw`
    INSERT INTO ads_campaigns (
      id, platform, name, template, objective, budget, status,
      external_campaign_id, external_adset_id, landing_url, flash_sale_id, campaign_code, created_by
    ) VALUES (
      ${id}, ${platform}, ${name}, ${template}, ${objective},
      ${input.budget != null ? Number(input.budget) : null}, ${status},
      ${externalId}, ${adsetId}, ${landing}, ${input.flashSaleId ?? null},
      ${campaignCode}, ${input.createdBy ?? null}
    )
  `;

  return {
    campaign: {
      id,
      platform,
      name,
      template,
      objective,
      budget: input.budget ?? null,
      status,
      externalId,
      landingUrl: landing,
      flashSaleId: input.flashSaleId || null,
      campaignCode,
    },
    platformError,
  };
}

async function loadLocalCampaign(id: string) {
  await ensureAdsCampaignSchema();
  const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT * FROM ads_campaigns WHERE id = ${id} LIMIT 1
  `;
  return rows[0] || null;
}

export async function patchAdsCampaign(
  id: string,
  input: { name?: string; budget?: number; status?: string },
) {
  const row = await loadLocalCampaign(id);
  const ctx = await metaContext();
  const nextStatus = input.status ? String(input.status).toLowerCase() : undefined;
  const graphStatus =
    nextStatus === 'active' || nextStatus === 'enabled' ? 'ACTIVE' :
    nextStatus === 'deleted' ? 'DELETED' :
    nextStatus === 'archived' ? 'ARCHIVED' : 'PAUSED';

  const externalId = row?.external_campaign_id ? String(row.external_campaign_id) : (/^\d+$/.test(id) ? id : null);
  if (externalId && ctx.pageToken && nextStatus) {
    await setMetaObjectStatus({ objectId: externalId, status: graphStatus, pageToken: ctx.pageToken });
  }

  if (row) {
    await prisma.$executeRaw`
      UPDATE ads_campaigns SET
        name = COALESCE(${input.name ?? null}, name),
        budget = COALESCE(${input.budget != null ? Number(input.budget) : null}, budget),
        status = COALESCE(${nextStatus ?? null}, status),
        updated_at = NOW()
      WHERE id = ${id}
    `;
  }
  return { ok: true, id, status: nextStatus || row?.status };
}

export async function deleteAdsCampaign(id: string) {
  const row = await loadLocalCampaign(id);
  const ctx = await metaContext();
  const externalId = row?.external_campaign_id ? String(row.external_campaign_id) : (/^\d+$/.test(id) ? id : null);
  if (externalId && ctx.pageToken) {
    await setMetaObjectStatus({ objectId: externalId, status: 'DELETED', pageToken: ctx.pageToken });
  }
  if (row) {
    await prisma.$executeRaw`DELETE FROM ads_ad_units WHERE campaign_id = ${id}`;
    await prisma.$executeRaw`UPDATE ads_campaigns SET status = 'deleted', updated_at = NOW() WHERE id = ${id}`;
  }
  return { ok: true };
}

export async function listCampaignAds(campaignId: string) {
  await ensureAdsCampaignSchema();
  const ctx = await metaContext();
  const row = await loadLocalCampaign(campaignId);
  const externalId = row?.external_campaign_id ? String(row.external_campaign_id) : campaignId;
  let live: Array<Record<string, unknown>> = [];
  if (externalId && ctx.pageToken) {
    const r = await listMetaGraphAds({ campaignId: externalId, pageToken: ctx.pageToken });
    if (r.ok) live = r.ads || [];
  }
  const locals = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT * FROM ads_ad_units WHERE campaign_id = ${campaignId} ORDER BY created_at DESC
  `.catch(() => [] as Array<Record<string, unknown>>);

  const ads = [
    ...locals.map((a) => ({
      id: a.id,
      name: a.name,
      status: a.status,
      externalId: a.external_ad_id,
      source: 'local',
    })),
    ...live.map((a) => ({
      id: String(a.id),
      name: a.name,
      status: String(a.effective_status || a.status || '').toLowerCase(),
      externalId: a.id,
      source: 'meta_live',
    })),
  ];
  return { count: ads.length, ads };
}

export async function patchAdUnit(adId: string, status: string) {
  const ctx = await metaContext();
  const graphStatus =
    status === 'active' || status === 'enabled' ? 'ACTIVE' :
    status === 'deleted' ? 'DELETED' : 'PAUSED';
  if (ctx.pageToken) {
    await setMetaObjectStatus({ objectId: adId, status: graphStatus, pageToken: ctx.pageToken });
  }
  await prisma.$executeRaw`
    UPDATE ads_ad_units SET status = ${status} WHERE id = ${adId} OR external_ad_id = ${adId}
  `.catch(() => undefined);
  return { ok: true, id: adId, status };
}

export async function deleteAdUnit(adId: string) {
  const ctx = await metaContext();
  if (ctx.pageToken) {
    await setMetaObjectStatus({ objectId: adId, status: 'DELETED', pageToken: ctx.pageToken });
  }
  await prisma.$executeRaw`
    UPDATE ads_ad_units SET status = 'deleted' WHERE id = ${adId} OR external_ad_id = ${adId}
  `.catch(() => undefined);
  return { ok: true };
}

async function firstPartyForCode(code?: string | null) {
  await ensureOrderAdsAttributionSchema();
  if (!code) return { orders: 0, revenue: 0 };
  const rows = await prisma.$queryRaw<Array<{ orders: bigint; revenue: number }>>`
    SELECT COUNT(DISTINCT o.id)::bigint AS orders, COALESCE(SUM(o.total), 0)::float AS revenue
    FROM order_ads_attribution a
    JOIN orders o ON o.id = a.order_id
    WHERE a.utm_campaign = ${code} OR a.promotion_id = ${code} OR a.utm_content = ${code}
  `;
  return { orders: Number(rows?.[0]?.orders || 0), revenue: Number(rows?.[0]?.revenue || 0) };
}

export async function campaignReport(campaignId: string, datePreset?: string) {
  const row = await loadLocalCampaign(campaignId);
  const ctx = await metaContext();
  const externalId = row?.external_campaign_id ? String(row.external_campaign_id) : campaignId;
  let insights: Record<string, unknown> | null = null;
  if (ctx.pageToken && externalId) {
    const r = await getMetaInsights({ objectId: externalId, pageToken: ctx.pageToken, datePreset });
    if (r.ok) insights = r.row || null;
  }
  const firstParty = await firstPartyForCode(
    (row?.campaign_code as string) || (row?.flash_sale_id as string) || null,
  );
  const spend = Number((insights as { spend?: string } | null)?.spend || 0);
  return {
    campaign: row || { id: campaignId, externalId },
    insights,
    firstParty,
    roas: spend > 0 && firstParty.revenue > 0 ? firstParty.revenue / spend : null,
    googleAds: googleAdsConfigured()
      ? { connected: true, note: 'Use Google Ads UI until Ads API mutate is credentialed.' }
      : { connected: false, note: 'Connect Google Ads API credentials to pull spend here.' },
  };
}

export async function adReport(adId: string, datePreset?: string) {
  const ctx = await metaContext();
  let insights: Record<string, unknown> | null = null;
  if (ctx.pageToken) {
    const r = await getMetaInsights({ objectId: adId, pageToken: ctx.pageToken, datePreset });
    if (r.ok) insights = r.row || null;
  }
  return { adId, insights };
}

export async function catalogHealth() {
  const flash = await countFlashLabeledProducts();
  const total = await prisma.product.count({ where: { status: 'active' } });
  return {
    activeProducts: total,
    flashLabeled: flash,
    regular: Math.max(0, total - flash),
    metaConfigured: isMetaConfigured(),
    googleConfigured: isGoogleMerchantConfigured(),
  };
}

export async function runCatalogSync() {
  return backfillAdsCatalogs();
}

export async function trackingHealth() {
  const events = await prisma.analyticsEvent.groupBy({
    by: ['eventType'],
    _count: { _all: true },
  }).catch(() => [] as Array<{ eventType: string; _count: { _all: number } }>);
  const counts: Record<string, number> = {};
  for (const row of events as Array<{ eventType: string; _count: { _all: number } }>) {
    counts[row.eventType] = row._count._all;
  }
  return {
    gtm: {
      idSet: Boolean(process.env.NEXT_PUBLIC_GTM_ID || 'GTM-WVRDDZ8N'),
      id: process.env.NEXT_PUBLIC_GTM_ID || 'GTM-WVRDDZ8N',
      phase: 'B_snippet_live',
      note: 'Keep hard-coded gtag/Pixel until a test Purchase is unique in GA4 and Meta. Then remove loaders (Phase E).',
    },
    ga4: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || process.env.GA4_MEASUREMENT_ID || null,
    pixel: process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || null,
    capi: isMetaCapiConfigured(),
    googleMerchant: isGoogleMerchantConfigured(),
    googleAds: googleAdsConfigured(),
    eventCounts: counts,
  };
}
