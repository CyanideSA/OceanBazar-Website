import * as pathaoService from './pathaoService';

const DEFAULT_ITEM_WEIGHT_KG = 0.5;
const MIN_WEIGHT_KG = 0.5;
const WEIGHT_PER_ITEM_KG = 0.25;
const GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface PathaoCity {
  city_id: number;
  city_name: string;
}

export interface PathaoZone {
  zone_id: number;
  zone_name: string;
}

export interface PathaoArea {
  area_id: number;
  area_name: string;
  home_delivery_available?: boolean;
  pickup_available?: boolean;
}

let citiesCache: { at: number; items: PathaoCity[] } | null = null;
const zonesCache = new Map<number, { at: number; items: PathaoZone[] }>();
const areasCache = new Map<number, { at: number; items: PathaoArea[] }>();
let cachedStoreId: { at: number; id: number } | null = null;

/**
 * Rough parcel weight estimate from cart line count.
 * Pathao requires a positive weight; we keep a 0.5kg floor.
 */
export function estimateCartWeightKg(itemCount: number): number {
  const n = Number.isFinite(itemCount) ? Math.max(1, Math.floor(itemCount)) : 1;
  return Math.max(MIN_WEIGHT_KG, Number((n * WEIGHT_PER_ITEM_KG).toFixed(2)));
}

export async function getCachedPathaoCities(): Promise<PathaoCity[]> {
  if (citiesCache && Date.now() - citiesCache.at < GEO_CACHE_TTL_MS && citiesCache.items.length > 0) {
    return citiesCache.items;
  }
  const raw = await pathaoService.getCities();
  const items: PathaoCity[] = (Array.isArray(raw) ? raw : [])
    .map((c: any) => ({
      city_id: Number(c.city_id ?? c.id),
      city_name: String(c.city_name ?? c.name ?? '').trim(),
    }))
    .filter((c) => Number.isFinite(c.city_id) && c.city_id > 0 && c.city_name.length > 0);
  if (items.length > 0) {
    citiesCache = { at: Date.now(), items };
  }
  return items;
}

export async function getCachedPathaoZones(cityId: number): Promise<PathaoZone[]> {
  const cid = Number(cityId);
  if (!Number.isFinite(cid) || cid <= 0) return [];
  const hit = zonesCache.get(cid);
  if (hit && Date.now() - hit.at < GEO_CACHE_TTL_MS && hit.items.length > 0) {
    return hit.items;
  }
  const raw = await pathaoService.getZones(cid);
  const items: PathaoZone[] = (Array.isArray(raw) ? raw : [])
    .map((z: any) => ({
      zone_id: Number(z.zone_id ?? z.id),
      zone_name: String(z.zone_name ?? z.name ?? '').trim(),
    }))
    .filter((z) => Number.isFinite(z.zone_id) && z.zone_id > 0 && z.zone_name.length > 0);
  if (items.length > 0) {
    zonesCache.set(cid, { at: Date.now(), items });
  }
  return items;
}

export async function getCachedPathaoAreas(zoneId: number): Promise<PathaoArea[]> {
  const zid = Number(zoneId);
  if (!Number.isFinite(zid) || zid <= 0) return [];
  const hit = areasCache.get(zid);
  if (hit && Date.now() - hit.at < GEO_CACHE_TTL_MS && hit.items.length > 0) {
    return hit.items;
  }
  const raw = await pathaoService.getAreas(zid);
  const items: PathaoArea[] = (Array.isArray(raw) ? raw : [])
    .map((a: any) => ({
      area_id: Number(a.area_id ?? a.id),
      area_name: String(a.area_name ?? a.name ?? '').trim(),
      home_delivery_available: a.home_delivery_available,
      pickup_available: a.pickup_available,
    }))
    .filter((a) => Number.isFinite(a.area_id) && a.area_id > 0 && a.area_name.length > 0);
  if (items.length > 0) {
    areasCache.set(zid, { at: Date.now(), items });
  }
  return items;
}

function normText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function bestMatch<T>(items: T[], query: string, getName: (x: T) => string): T | null {
  const q = normText(query);
  if (!q || items.length === 0) return null;
  const exact = items.find((i) => normText(getName(i)) === q);
  if (exact) return exact;
  const starts = items.find((i) => normText(getName(i)).startsWith(q) || q.startsWith(normText(getName(i))));
  if (starts) return starts;
  const contains = items.find((i) => normText(getName(i)).includes(q) || q.includes(normText(getName(i))));
  if (contains) return contains;
  const firstWord = q.split(' ')[0];
  if (firstWord && firstWord.length >= 3) {
    return items.find((i) => normText(getName(i)).includes(firstWord)) || null;
  }
  return null;
}

/**
 * Resolves free-text city / district / area strings (e.g. "Dhaka", "Dhanmondi")
 * against Pathao's live city & zone catalog so even legacy saved addresses or typed addresses
 * get verified live courier pricing.
 */
export async function resolvePathaoGeoByText(
  cityText?: string | null,
  districtText?: string | null,
  areaText?: string | null,
): Promise<{
  pathaoCityId: number;
  pathaoZoneId: number;
  pathaoCityName: string;
  pathaoZoneName: string;
} | null> {
  const cities = await getCachedPathaoCities();
  if (!cities.length) return null;

  const city =
    bestMatch(cities, String(cityText || ''), (c) => c.city_name) ||
    bestMatch(cities, String(districtText || ''), (c) => c.city_name);
  if (!city) return null;

  const zones = await getCachedPathaoZones(city.city_id);
  if (!zones.length) return null;

  const zone =
    bestMatch(zones, String(districtText || ''), (z) => z.zone_name) ||
    bestMatch(zones, String(areaText || ''), (z) => z.zone_name) ||
    bestMatch(zones, String(cityText || ''), (z) => z.zone_name) ||
    zones[0];

  return {
    pathaoCityId: city.city_id,
    pathaoZoneId: zone.zone_id,
    pathaoCityName: city.city_name,
    pathaoZoneName: zone.zone_name,
  };
}

async function resolveDefaultStoreId(): Promise<number> {
  const envId = Number(process.env.PATHAO_STORE_ID);
  if (Number.isFinite(envId) && envId > 0) return envId;
  if (cachedStoreId && Date.now() - cachedStoreId.at < GEO_CACHE_TTL_MS) {
    return cachedStoreId.id;
  }
  try {
    const stores = await pathaoService.getStores();
    const list = Array.isArray(stores?.data) ? stores.data : Array.isArray(stores) ? stores : [];
    const firstId = Number(list[0]?.store_id ?? list[0]?.id);
    if (Number.isFinite(firstId) && firstId > 0) {
      cachedStoreId = { at: Date.now(), id: firstId };
      return firstId;
    }
  } catch { /* fall back to 1 */ }
  return 1;
}

export async function quotePathaoDelivery(input: {
  pathaoCityId: number;
  pathaoZoneId: number;
  itemWeightKg?: number;
  storeId?: number;
  itemType?: number;
  deliveryType?: number;
}): Promise<{
  price: number;
  provider: 'pathao';
  providerLabel: string;
  discount?: number;
  weightKg: number;
}> {
  const storeId = input.storeId || (await resolveDefaultStoreId());
  const weight = Math.max(MIN_WEIGHT_KG, Number(input.itemWeightKg) || DEFAULT_ITEM_WEIGHT_KG);
  const result = await pathaoService.calculatePrice({
    store_id: storeId,
    item_type: input.itemType || 2,
    delivery_type: input.deliveryType || 48,
    item_weight: weight,
    recipient_city: input.pathaoCityId,
    recipient_zone: input.pathaoZoneId,
  });
  const price = Number(result?.raw?.final_price ?? result?.price ?? 0);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error('Pathao returned an empty delivery price');
  }
  return {
    price: Math.round(price),
    provider: 'pathao',
    providerLabel: 'Pathao Courier',
    discount: Number(result?.discount || 0),
    weightKg: weight,
  };
}
