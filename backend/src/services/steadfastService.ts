import axios, { AxiosInstance } from 'axios';

const STEADFAST_BASE = 'https://portal.packzy.com/api/v1';
const POLICE_STATIONS_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours (rarely changes per Steadfast docs)

function isConfiguredValue(v?: string): boolean {
  const s = String(v || '').trim();
  return Boolean(s) && !/^(your_|placeholder|changeme|example|xxx)/i.test(s);
}

export function isSteadfastConfigured(): boolean {
  return isConfiguredValue(process.env.STEADFAST_API_KEY) && isConfiguredValue(process.env.STEADFAST_SECRET_KEY);
}

/**
 * Per Steadfast API guide:
 * - Base URL: https://portal.packzy.com/api/v1
 * - Headers: Api-Key, Secret-Key, Content-Type: application/json
 * - Never retry 401 in a loop (10 failed auth attempts in 5 min triggers 60-min 429 lockout).
 */
function getClient(): AxiosInstance {
  const apiKey = process.env.STEADFAST_API_KEY?.trim();
  const secretKey = process.env.STEADFAST_SECRET_KEY?.trim();
  if (!apiKey || !secretKey) {
    throw new Error('Steadfast credentials are not configured');
  }

  return axios.create({
    baseURL: (process.env.STEADFAST_BASE_URL || STEADFAST_BASE).replace(/\/$/, ''),
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
      'Api-Key': apiKey,
      'Secret-Key': secretKey,
    },
  });
}

/** Sanitize strings per Steadfast guide: strips { } ; < > $ and truncates cleanly */
export function sanitizeSteadfastText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[{};<>$]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** Invoice must contain only letters, digits, hyphens, underscores (max 100 chars) */
export function sanitizeSteadfastInvoice(raw: unknown): string {
  const clean = String(raw ?? '')
    .replace(/[^A-Za-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  return clean || `BB-${Date.now()}`;
}

/** Steadfast requires 11 digits starting with 01 */
export function normalizeSteadfastPhone(raw: unknown): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) digits = digits.slice(2);
  else if (digits.startsWith('880') && digits.length === 14) digits = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith('1')) digits = `0${digits}`;
  return digits.slice(0, 11);
}

// ─── 1. Service Check ────────────────────────────────────────────────────────

export async function ping(): Promise<{ status: number; message: string; time?: string; service?: string; version?: string }> {
  const baseURL = (process.env.STEADFAST_BASE_URL || STEADFAST_BASE).replace(/\/$/, '');
  const { data } = await axios.get(`${baseURL}/ping`, { timeout: 10000 });
  return data;
}

// ─── 2–4. Booking Parcels ────────────────────────────────────────────────────

export interface SteadfastOrderInput {
  invoice: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_address: string;
  cod_amount: number;
  note?: string;
  alternative_phone?: string;
  recipient_email?: string;
  item_description?: string;
  total_lot?: number;
  delivery_type?: 0 | 1; // 0 = home delivery (default), 1 = point delivery
  exchange?: boolean;
}

export interface SteadfastOrderResult {
  success: boolean;
  consignment_id?: string;
  tracking_code?: string;
  tracking_link?: string;
  invoice?: string;
  status?: string;
  delivery_fee?: number;
  service_alert?: any;
  code?: string;
  retryable?: boolean;
  message?: string;
  raw?: any;
}

function buildOrderPayload(input: SteadfastOrderInput) {
  const payload: Record<string, any> = {
    invoice: sanitizeSteadfastInvoice(input.invoice),
    recipient_name: sanitizeSteadfastText(input.recipient_name, 100),
    recipient_phone: normalizeSteadfastPhone(input.recipient_phone),
    recipient_address: sanitizeSteadfastText(input.recipient_address, 490),
    cod_amount: Math.min(1_000_000, Math.max(0, Math.round(Number(input.cod_amount) || 0))),
  };
  if (input.note) payload.note = sanitizeSteadfastText(input.note, 480);
  if (input.alternative_phone) {
    const alt = normalizeSteadfastPhone(input.alternative_phone);
    if (/^01\d{9}$/.test(alt)) payload.alternative_phone = alt;
  }
  if (input.recipient_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.recipient_email.trim())) {
    payload.recipient_email = input.recipient_email.trim();
  }
  if (input.item_description) payload.item_description = sanitizeSteadfastText(input.item_description, 255);
  if (input.total_lot && Number(input.total_lot) >= 1) payload.total_lot = Math.floor(Number(input.total_lot));
  if (input.delivery_type === 0 || input.delivery_type === 1) payload.delivery_type = input.delivery_type;
  if (typeof input.exchange === 'boolean') payload.exchange = input.exchange;
  return payload;
}

export async function createOrder(input: SteadfastOrderInput): Promise<SteadfastOrderResult> {
  try {
    const client = getClient();
    const { data } = await client.post('/create_order', buildOrderPayload(input));

    return {
      success: data.status === 200 || data.status === 'success',
      consignment_id: data.consignment?.consignment_id != null ? String(data.consignment.consignment_id) : undefined,
      tracking_code: data.consignment?.tracking_code,
      tracking_link: data.consignment?.tracking_link,
      invoice: data.consignment?.invoice,
      status: data.consignment?.status,
      delivery_fee: data.consignment?.delivery_fee != null ? Number(data.consignment.delivery_fee) : undefined,
      service_alert: data.service_alert,
      message: data.message,
      raw: data,
    };
  } catch (err: any) {
    const errData = err.response?.data;
    const fieldErrors = errData?.errors
      ? Object.entries(errData.errors)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
          .join('; ')
      : '';
    console.error('[steadfast] createOrder error:', errData || err.message);
    return {
      success: false,
      code: errData?.code,
      retryable: Boolean(errData?.retryable),
      message: errData?.message || fieldErrors || err.message,
      raw: errData,
    };
  }
}

export async function bulkCreateOrders(orders: SteadfastOrderInput[]): Promise<{
  success: boolean;
  results?: any[];
  message?: string;
}> {
  try {
    const client = getClient();
    const { data } = await client.post('/create_order/bulk-order', {
      data: orders.slice(0, 500).map(buildOrderPayload),
    });
    return {
      success: data.status === 200 || data.status === 'success',
      results: data.data || data.consignments,
      message: data.message,
    };
  } catch (err: any) {
    console.error('[steadfast] bulkCreateOrders error:', err.response?.data || err.message);
    return { success: false, message: err.response?.data?.message || err.message };
  }
}

export async function bulkCreateOrdersExtended(orders: SteadfastOrderInput[]): Promise<{
  success: boolean;
  results?: any[];
  message?: string;
}> {
  try {
    const client = getClient();
    const { data } = await client.post('/create_order/bulk-order/extended', {
      data: orders.slice(0, 500).map(buildOrderPayload),
    });
    return {
      success: data.status === 200 || data.status === 'success',
      results: data.data || [],
      message: data.message,
    };
  } catch (err: any) {
    console.error('[steadfast] bulkCreateOrdersExtended error:', err.response?.data || err.message);
    return { success: false, message: err.response?.data?.message || err.message };
  }
}

// ─── 5–9. Checking Status & Tracking Timeline ────────────────────────────────

export async function getStatusByCid(consignmentId: string): Promise<string | any> {
  const client = getClient();
  const { data } = await client.get(`/status_by_cid/${encodeURIComponent(consignmentId)}`);
  return data.delivery_status || data;
}

export async function getStatusWithReturnStatusByCid(consignmentId: string): Promise<string | any> {
  const client = getClient();
  const { data } = await client.get(`/status_with_return_status_by_cid/${encodeURIComponent(consignmentId)}`);
  return data.delivery_status || data;
}

export async function getStatusByInvoice(invoice: string): Promise<string | any> {
  const client = getClient();
  const { data } = await client.get(`/status_by_invoice/${encodeURIComponent(invoice)}`);
  return data.delivery_status || data;
}

export async function getStatusByTrackingCode(trackingCode: string): Promise<string | any> {
  const client = getClient();
  const { data } = await client.get(`/status_by_trackingcode/${encodeURIComponent(trackingCode)}`);
  return data.delivery_status || data;
}

export async function getTrackingsByInvoice(invoice: string): Promise<
  Array<{ consignment_id: number; tracking_type: number; text: string; created_at: string }>
> {
  const client = getClient();
  const { data } = await client.get(`/trackings_by_invoice/${encodeURIComponent(invoice)}`);
  return Array.isArray(data?.tracking) ? data.tracking : [];
}

// ─── 10–12. Parcels by State & Stats ─────────────────────────────────────────

export async function getParcelStates(): Promise<any> {
  const client = getClient();
  const { data } = await client.get('/parcel_states');
  return data.states || data;
}

export async function getParcelStateList(
  state: 'in_review' | 'delivery_processing' | 'cod_processing' | 'return_requests',
  params?: { sort?: 'asc' | 'desc'; per_page?: number; page?: number },
): Promise<any> {
  const client = getClient();
  const { data } = await client.get(`/parcel_states/${state}`, { params });
  return data;
}

export async function getStats(params?: { from?: string; to?: string }): Promise<any> {
  const client = getClient();
  const { data } = await client.get('/stats', { params });
  return data;
}

// ─── 13. Pickups ─────────────────────────────────────────────────────────────

export async function createPickupRequest(params: {
  address_id: number;
  police_station_id: number;
  address: string;
  contact_number: string;
  note?: string;
  estim_qty?: number;
}): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const client = getClient();
    const { data } = await client.post('/create_pickup_request', {
      ...params,
      address: sanitizeSteadfastText(params.address, 255),
      contact_number: normalizeSteadfastPhone(params.contact_number),
      ...(params.note ? { note: sanitizeSteadfastText(params.note, 500) } : {}),
    });
    return { success: true, data: data.data || data, message: data.message };
  } catch (err: any) {
    return { success: false, message: err.response?.data?.message || err.message };
  }
}

// ─── 14–16. Returns ──────────────────────────────────────────────────────────

export async function createReturnRequest(params: {
  consignment_id?: string | number;
  invoice?: string;
  tracking_code?: string;
  reason?: string;
}): Promise<{ success: boolean; message?: string; raw?: any }> {
  try {
    const client = getClient();
    const body: Record<string, any> = {};
    if (params.consignment_id) body.consignment_id = Number(params.consignment_id) || params.consignment_id;
    else if (params.invoice) body.invoice = params.invoice;
    else if (params.tracking_code) body.tracking_code = params.tracking_code;
    if (params.reason) body.reason = sanitizeSteadfastText(params.reason, 500);
    const { data } = await client.post('/create_return_request', body);
    return { success: true, message: data.message || 'Return request created', raw: data };
  } catch (err: any) {
    return { success: false, message: err.response?.data?.message || err.message };
  }
}

export async function getReturnRequests(page = 1): Promise<any[]> {
  const client = getClient();
  const { data } = await client.get('/get_return_requests', { params: { page } });
  return Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
}

export async function getReturnRequest(id: string | number): Promise<any> {
  const client = getClient();
  const { data } = await client.get(`/get_return_request/${encodeURIComponent(String(id))}`);
  return data.data || data;
}

// ─── 17–19. Balance & Payments ───────────────────────────────────────────────

export async function getBalance(): Promise<{ current_balance: number; raw?: any }> {
  const client = getClient();
  const { data } = await client.get('/get_balance');
  return { current_balance: Number(data.current_balance || 0), raw: data };
}

export async function getPayments(params?: { sort?: 'asc' | 'desc'; page?: number }): Promise<any[]> {
  const client = getClient();
  const { data } = await client.get('/payments', { params });
  return Array.isArray(data?.payments) ? data.payments : Array.isArray(data?.data) ? data.data : [];
}

export async function getPayment(id: string | number): Promise<any> {
  const numericId = String(id).replace(/\D/g, '') || String(id);
  const client = getClient();
  const { data } = await client.get(`/payments/${encodeURIComponent(numericId)}`);
  return data.data || data;
}

// ─── 20–21. Police Stations (Live Geo Coverage) & Fraud Score ────────────────

export interface SteadfastPoliceStation {
  id: number;
  name: string;
  district_id: number;
  search_tags?: string | null;
}

export interface SteadfastDistrict {
  id: number;
  name: string;
  search_tags?: string | null;
  policestations: SteadfastPoliceStation[];
}

let policeStationsCache: { at: number; districts: SteadfastDistrict[] } | null = null;

export async function getPoliceStations(forceRefresh = false): Promise<SteadfastDistrict[]> {
  if (!forceRefresh && policeStationsCache && Date.now() - policeStationsCache.at < POLICE_STATIONS_TTL_MS) {
    return policeStationsCache.districts;
  }
  const client = getClient();
  const { data } = await client.get('/police_stations');
  const rawList: any[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  const districts: SteadfastDistrict[] = rawList
    .map((d) => ({
      id: Number(d.id),
      name: String(d.name || '').trim(),
      search_tags: d.search_tags ? String(d.search_tags) : null,
      policestations: (Array.isArray(d.policestations) ? d.policestations : [])
        .filter((ps: any) => Number(ps.status ?? 1) === 1 && !/^test\b/i.test(String(ps.name || '').trim()))
        .map((ps: any) => ({
          id: Number(ps.id),
          name: String(ps.name || '').trim(),
          district_id: Number(ps.district_id ?? d.id),
          search_tags: ps.search_tags ? String(ps.search_tags) : null,
        }))
        .filter((ps: SteadfastPoliceStation) => Number.isFinite(ps.id) && ps.name.length > 0)
        .sort((a: SteadfastPoliceStation, b: SteadfastPoliceStation) => a.name.localeCompare(b.name)),
    }))
    .filter((d) => Number.isFinite(d.id) && d.name.length > 0 && d.policestations.length > 0)
    .sort((a, b) => {
      // Pin Dhaka City (1) and Dhaka Sub-Urban (18) to the top for fast Bangladesh checkout UX
      const rank = (id: number) => (id === 1 ? 0 : id === 18 ? 1 : id === 14 ? 2 : id === 13 ? 3 : 10);
      const ra = rank(a.id);
      const rb = rank(b.id);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  if (districts.length > 0) {
    policeStationsCache = { at: Date.now(), districts };
  }
  return districts;
}

export async function getFraudScore(phone: string): Promise<any> {
  const cleanPhone = normalizeSteadfastPhone(phone);
  const client = getClient();
  const { data } = await client.get(`/fraud_check/score/${encodeURIComponent(cleanPhone)}`);
  return data;
}

// ─── Complete Steadfast Status Mapper (All 12 Delivery + 6 Return Statuses) ─

export function mapSteadfastStatus(status: string): string {
  const normalized = String(status || '').toLowerCase().replace(/[\s-]+/g, '_');
  const map: Record<string, string> = {
    // Standard Steadfast delivery statuses
    in_review: 'pending',
    pending: 'pending',
    hold: 'on_hold',
    delivered_approval_pending: 'out_for_delivery',
    partial_delivered_approval_pending: 'out_for_delivery',
    cancelled_approval_pending: 'in_transit',
    unknown_approval_pending: 'in_transit',
    delivered: 'delivered',
    delivered_to_customer: 'delivered',
    partial_delivered: 'partial_delivery',
    cancelled: 'cancelled',
    exceptional: 'on_hold',
    unknown: 'in_transit',
    // Granular Steadfast return statuses (exact Steadfast spelling: proccessing)
    partial_delivered_return_proccessing: 'partial_delivery',
    partial_delivered_return_processing: 'partial_delivery',
    partial_delivered_return_rider_assigned: 'partial_delivery',
    partial_delivered_return_received: 'partial_delivery',
    cancelled_return_proccessing: 'returned',
    cancelled_return_processing: 'returned',
    cancelled_return_rider_assigned: 'returned',
    cancelled_return_received: 'returned',
    // Legacy/webhook aliases
    pickup_assigned: 'pending',
    pickup_re_schedule: 'pending',
    pickup_complete: 'picked_up',
    received_at_warehouse: 'in_transit',
    out_for_delivery: 'out_for_delivery',
    return: 'returned',
    return_to_merchant: 'returned',
  };
  return map[normalized] || 'in_transit';
}
