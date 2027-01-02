import crypto from 'crypto';
import axios from 'axios';
import { getGrowthOpsConfig } from '../growthOpsConfigService';

const GRAPH = 'https://graph.facebook.com/v21.0';

function envPixelId(): string {
  return (
    process.env.META_PIXEL_ID?.trim() ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ||
    ''
  );
}

function envAccessToken(): string {
  return (
    process.env.META_CAPI_ACCESS_TOKEN?.trim() ||
    process.env.META_PAGE_ACCESS_TOKEN?.trim() ||
    ''
  );
}

async function resolveCapiCredentials(): Promise<{ pid: string; token: string }> {
  let pid = envPixelId();
  let token = envAccessToken();
  if (!pid || !token) {
    try {
      const cfg = await getGrowthOpsConfig();
      if (!pid && cfg.pixels?.metaPixelId) pid = cfg.pixels.metaPixelId.trim();
      if (!token && cfg.pixels?.metaCapiToken) token = cfg.pixels.metaCapiToken.trim();
    } catch {
      /* non-fatal */
    }
  }
  return { pid, token };
}

export function isMetaCapiConfigured(): boolean {
  return Boolean(envPixelId() && envAccessToken());
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

function normalizePhoneBd(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('0')) return `880${digits.slice(1)}`;
  if (digits.length === 10) return `880${digits}`;
  return digits;
}

export type MetaCapiUserData = {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
};

export type MetaCapiContent = {
  id: string;
  quantity?: number;
  item_price?: number;
};

export async function sendMetaCapiEvent(opts: {
  eventName: 'Purchase' | 'AddToCart' | 'InitiateCheckout' | 'ViewContent' | 'Search' | 'PageView';
  eventId?: string;
  eventSourceUrl?: string;
  value?: number;
  currency?: string;
  contentIds?: string[];
  contents?: MetaCapiContent[];
  numItems?: number;
  searchString?: string;
  orderId?: string;
  customData?: Record<string, unknown>;
  userData?: MetaCapiUserData;
}): Promise<{ ok: boolean; error?: string }> {
  const { pid, token } = await resolveCapiCredentials();
  if (!pid || !token) return { ok: false, error: 'not_configured' };

  const user_data: Record<string, unknown> = {};
  if (opts.userData?.email) user_data.em = [sha256(opts.userData.email)];
  const phone = normalizePhoneBd(opts.userData?.phone);
  if (phone) user_data.ph = [sha256(phone)];
  if (opts.userData?.firstName) user_data.fn = [sha256(opts.userData.firstName)];
  if (opts.userData?.lastName) user_data.ln = [sha256(opts.userData.lastName)];
  // Meta website CAPI often rejects events without IP + UA (Invalid parameter).
  user_data.client_user_agent =
    opts.userData?.userAgent?.trim() || 'BloomingBuy-Server/1.0 (Conversions API)';
  if (opts.userData?.clientIp?.trim()) {
    user_data.client_ip_address = opts.userData.clientIp.trim();
  } else if (process.env.META_CAPI_FALLBACK_IP?.trim()) {
    user_data.client_ip_address = process.env.META_CAPI_FALLBACK_IP.trim();
  }
  if (opts.userData?.fbp) user_data.fbp = opts.userData.fbp;
  if (opts.userData?.fbc) user_data.fbc = opts.userData.fbc;

  const custom_data: Record<string, unknown> = {
    currency: opts.currency || 'BDT',
  };
  if (opts.value != null) custom_data.value = Number(opts.value);
  if (opts.contentIds?.length) custom_data.content_ids = opts.contentIds;
  if (opts.contents?.length) custom_data.contents = opts.contents;
  if (opts.numItems != null) custom_data.num_items = opts.numItems;
  if (opts.searchString) custom_data.search_string = opts.searchString;
  if (opts.orderId) custom_data.order_id = opts.orderId;
  if (opts.customData) {
    for (const [k, v] of Object.entries(opts.customData)) {
      if (v != null && v !== '') custom_data[k] = v;
    }
  }
  custom_data.content_type = 'product';

  const event: Record<string, unknown> = {
    event_name: opts.eventName,
    event_time: Math.floor(Date.now() / 1000),
    action_source: 'website',
    user_data,
    custom_data,
  };
  if (opts.eventId) event.event_id = opts.eventId;
  if (opts.eventSourceUrl) event.event_source_url = opts.eventSourceUrl;

  try {
    await axios.post(
      `${GRAPH}/${pid}/events`,
      { data: [event] },
      { params: { access_token: token }, timeout: 15_000 },
    );
    return { ok: true };
  } catch (err: any) {
    const msg = err?.response?.data?.error?.message || err?.message || 'capi_failed';
    console.error('[meta-capi]', msg);
    return { ok: false, error: msg };
  }
}

export async function sendMetaCapiPurchase(opts: {
  orderId: string;
  value: number;
  contents: MetaCapiContent[];
  eventSourceUrl?: string;
  userData?: MetaCapiUserData;
  customData?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string }> {
  return sendMetaCapiEvent({
    eventName: 'Purchase',
    eventId: opts.orderId,
    orderId: opts.orderId,
    value: opts.value,
    contentIds: opts.contents.map((c) => c.id),
    contents: opts.contents,
    numItems: opts.contents.reduce((n, c) => n + Number(c.quantity ?? 1), 0),
    eventSourceUrl: opts.eventSourceUrl || process.env.CLIENT_URL || 'https://bloomingbuy.shop',
    userData: opts.userData,
    customData: opts.customData,
  });
}
