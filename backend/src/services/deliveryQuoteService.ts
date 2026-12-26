import * as pathaoService from './pathaoService';
import * as steadfastService from './steadfastService';

const DEFAULT_ITEM_WEIGHT_KG = 0.5;
const MIN_WEIGHT_KG = 0.5;
const WEIGHT_PER_ITEM_KG = 0.25;
const GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface PathaoCity {
  city_id: number;
  city_name: string;
  search_tags?: string | null;
  provider?: 'steadfast' | 'pathao' | 'fallback';
}

export interface PathaoZone {
  zone_id: number;
  zone_name: string;
  district_id?: number;
  search_tags?: string | null;
  provider?: 'steadfast' | 'pathao' | 'fallback';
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

// ─── Steadfast Official Bangladesh Zone Tariffs (env-overridable) ────────────
// Official Steadfast Bangladesh rates (up to 1kg + extra kg):
//   - Dhaka City (id=1): ৳70 (override via STEADFAST_RATE_DHAKA_METRO)
//   - Dhaka Sub-Urban (id=18, Gazipur=14, Narayanganj=13): ৳100 (override via STEADFAST_RATE_DHAKA_SUBURBAN)
//   - Outside Dhaka (all other 61 districts): ৳130 (override via STEADFAST_RATE_OUTSIDE_DHAKA)
//   - Extra kg rate: ৳20/kg (override via STEADFAST_EXTRA_KG_RATE)

function getSteadfastRates() {
  return {
    dhakaMetro: Number(process.env.STEADFAST_RATE_DHAKA_METRO) || 70,
    dhakaSubUrban: Number(process.env.STEADFAST_RATE_DHAKA_SUBURBAN) || 100,
    outsideDhaka: Number(process.env.STEADFAST_RATE_OUTSIDE_DHAKA) || 130,
    extraKg: Number(process.env.STEADFAST_EXTRA_KG_RATE) || 20,
  };
}

// ─── Fallback Bangladesh 64-District Catalog (used ONLY if Steadfast & Pathao APIs unreachable) ─

const BD_CITIES_FALLBACK: PathaoCity[] = [
  { city_id: 1, city_name: 'Dhaka City', search_tags: 'Dhaka, ঢাকা' },
  { city_id: 18, city_name: 'Dhaka Sub-Urban', search_tags: 'Savar, Ashulia, Keraniganj, Dhamrai, Dohar, সাভার, আশুলিয়া' },
  { city_id: 14, city_name: 'Gazipur', search_tags: 'Gazipur, Tongi, গাজীপুর, টঙ্গী' },
  { city_id: 13, city_name: 'Narayanganj', search_tags: 'Narayanganj, Fatullah, নারায়ণগঞ্জ' },
  { city_id: 2, city_name: 'Chattogram', search_tags: 'Chittagong, Ctg, চট্টগ্রাম' },
  { city_id: 3, city_name: 'Sylhet', search_tags: 'Sylhet, সিলেট' },
  { city_id: 4, city_name: 'Rajshahi', search_tags: 'Rajshahi, রাজশাহী' },
  { city_id: 5, city_name: 'Khulna', search_tags: 'Khulna, খুলনা' },
  { city_id: 7, city_name: 'Barishal', search_tags: 'Barisal, বরিশাল' },
  { city_id: 8, city_name: 'Rangpur', search_tags: 'Rangpur, রংপুর' },
  { city_id: 9, city_name: 'Mymensingh', search_tags: 'Mymensingh, ময়মনসিংহ' },
  { city_id: 12, city_name: 'Cumilla', search_tags: 'Comilla, কুমিল্লা' },
];

const FALLBACK_DHAKA_ZONES: PathaoZone[] = [
  { zone_id: 101, zone_name: 'Dhanmondi' },
  { zone_id: 102, zone_name: 'Gulshan' },
  { zone_id: 103, zone_name: 'Banani' },
  { zone_id: 104, zone_name: 'Uttara' },
  { zone_id: 105, zone_name: 'Mirpur' },
  { zone_id: 106, zone_name: 'Mohammadpur' },
  { zone_id: 107, zone_name: 'Bashundhara R/A' },
  { zone_id: 108, zone_name: 'Motijheel' },
  { zone_id: 109, zone_name: 'Badda' },
  { zone_id: 110, zone_name: 'Rampura' },
  { zone_id: 111, zone_name: 'Tejgaon' },
  { zone_id: 112, zone_name: 'Khilgaon' },
  { zone_id: 113, zone_name: 'Wari' },
  { zone_id: 114, zone_name: 'Jatrabari' },
];

function isConfiguredValue(v?: string): boolean {
  const s = String(v || '').trim();
  if (!s) return false;
  return !/^(your_|placeholder|changeme|example|xxx|test_placeholder)/i.test(s);
}

export function isPathaoLiveConfigured(): boolean {
  return (
    isConfiguredValue(process.env.PATHAO_CLIENT_ID) &&
    isConfiguredValue(process.env.PATHAO_CLIENT_SECRET) &&
    isConfiguredValue(process.env.PATHAO_USERNAME) &&
    isConfiguredValue(process.env.PATHAO_PASSWORD)
  );
}

export function isSteadfastLiveConfigured(): boolean {
  return steadfastService.isSteadfastConfigured();
}

export function estimateCartWeightKg(itemCount: number): number {
  const n = Number.isFinite(itemCount) ? Math.max(1, Math.floor(itemCount)) : 1;
  return Math.max(MIN_WEIGHT_KG, Number((n * WEIGHT_PER_ITEM_KG).toFixed(2)));
}

// ─── Geographic Catalog (Live Steadfast /police_stations FIRST!) ─────────────

export async function getCachedPathaoCities(): Promise<PathaoCity[]> {
  if (isSteadfastLiveConfigured()) {
    try {
      const districts = await steadfastService.getPoliceStations();
      if (districts.length > 0) {
        return districts.map((d) => ({
          city_id: d.id,
          city_name: d.name,
          search_tags: d.search_tags || null,
          provider: 'steadfast' as const,
        }));
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Steadfast /police_stations failed:', err?.message || err);
    }
  }

  if (citiesCache && Date.now() - citiesCache.at < GEO_CACHE_TTL_MS && citiesCache.items.length > 0) {
    return citiesCache.items;
  }
  if (isPathaoLiveConfigured()) {
    try {
      const raw = await pathaoService.getCities();
      const items: PathaoCity[] = (Array.isArray(raw) ? raw : [])
        .map((c: any) => ({
          city_id: Number(c.city_id ?? c.id),
          city_name: String(c.city_name ?? c.name ?? '').trim(),
          provider: 'pathao' as const,
        }))
        .filter((c) => Number.isFinite(c.city_id) && c.city_id > 0 && c.city_name.length > 0);
      if (items.length > 0) {
        citiesCache = { at: Date.now(), items };
        return items;
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao cities failed:', err?.message || err);
    }
  }
  return BD_CITIES_FALLBACK.map((c) => ({ ...c, provider: 'fallback' as const }));
}

export async function getCachedPathaoZones(cityId: number): Promise<PathaoZone[]> {
  const cid = Number(cityId);
  if (!Number.isFinite(cid) || cid <= 0) return [];

  if (isSteadfastLiveConfigured()) {
    try {
      const districts = await steadfastService.getPoliceStations();
      const dist = districts.find((d) => d.id === cid);
      if (dist && dist.policestations.length > 0) {
        return dist.policestations.map((ps) => ({
          zone_id: ps.id,
          zone_name: ps.name,
          district_id: dist.id,
          search_tags: ps.search_tags || null,
          provider: 'steadfast' as const,
        }));
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Steadfast zones lookup failed:', err?.message || err);
    }
  }

  const hit = zonesCache.get(cid);
  if (hit && Date.now() - hit.at < GEO_CACHE_TTL_MS && hit.items.length > 0) {
    return hit.items;
  }
  if (isPathaoLiveConfigured()) {
    try {
      const raw = await pathaoService.getZones(cid);
      const items: PathaoZone[] = (Array.isArray(raw) ? raw : [])
        .map((z: any) => ({
          zone_id: Number(z.zone_id ?? z.id),
          zone_name: String(z.zone_name ?? z.name ?? '').trim(),
          provider: 'pathao' as const,
        }))
        .filter((z) => Number.isFinite(z.zone_id) && z.zone_id > 0 && z.zone_name.length > 0);
      if (items.length > 0) {
        zonesCache.set(cid, { at: Date.now(), items });
        return items;
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao zones failed:', err?.message || err);
    }
  }

  if (cid === 1) return FALLBACK_DHAKA_ZONES;
  const fallbackCity = BD_CITIES_FALLBACK.find((c) => c.city_id === cid);
  const name = fallbackCity?.city_name || `District ${cid}`;
  return [
    { zone_id: cid * 100 + 1, zone_name: `${name} Sadar` },
    { zone_id: cid * 100 + 2, zone_name: `${name} Upazila` },
  ];
}

export async function getCachedPathaoAreas(zoneId: number): Promise<PathaoArea[]> {
  // Steadfast's geographic hierarchy is District -> Police Station (Thana), so areas are optional
  if (isSteadfastLiveConfigured()) {
    return [];
  }
  const zid = Number(zoneId);
  if (!Number.isFinite(zid) || zid <= 0) return [];
  const hit = areasCache.get(zid);
  if (hit && Date.now() - hit.at < GEO_CACHE_TTL_MS && hit.items.length > 0) {
    return hit.items;
  }
  if (isPathaoLiveConfigured()) {
    try {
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
        return items;
      }
    } catch {
      /* ignore */
    }
  }
  return [];
}

// ─── Text Resolution (Matches EN + BN search_tags from Steadfast!) ───────────

function normText(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const CITY_ALIASES: Record<string, string> = {
  dhaka: 'dhaka city',
  'dhaka metro': 'dhaka city',
  daka: 'dhaka city',
  savar: 'dhaka sub urban',
  ashulia: 'dhaka sub urban',
  keraniganj: 'dhaka sub urban',
  dhamrai: 'dhaka sub urban',
  chittagong: 'chattogram',
  ctg: 'chattogram',
  comilla: 'cumilla',
  bogra: 'bogura',
  jessore: 'jashore',
  barisal: 'barishal',
  coxsbazar: 'cox s bazar',
  'coxs bazar': 'cox s bazar',
  narayangonj: 'narayanganj',
  mymenshingh: 'mymensingh',
};

function expandAlias(q: string): string {
  const n = normText(q);
  return CITY_ALIASES[n] || n;
}

function matchHaystack<T>(items: T[], query: string, getName: (x: T) => string, getTags?: (x: T) => string | null | undefined): T | null {
  const q = expandAlias(query);
  if (!q || items.length === 0) return null;
  const exact = items.find((i) => normText(getName(i)) === q);
  if (exact) return exact;
  const starts = items.find((i) => normText(getName(i)).startsWith(q) || q.startsWith(normText(getName(i))));
  if (starts) return starts;
  const tagMatch = items.find((i) => {
    const tags = normText(String(getTags?.(i) || ''));
    return tags && (tags.includes(q) || q.includes(tags));
  });
  if (tagMatch) return tagMatch;
  const contains = items.find((i) => normText(getName(i)).includes(q) || q.includes(normText(getName(i))));
  if (contains) return contains;
  const firstWord = q.split(' ')[0];
  if (firstWord && firstWord.length >= 3) {
    return items.find((i) => normText(getName(i)).includes(firstWord)) || null;
  }
  return null;
}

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

  // Check if the user typed a Dhaka Sub-Urban thana (e.g., Savar/Ashulia/Keraniganj) in district/area
  const subUrbanMatch = matchHaystack(
    cities.filter((c) => /sub[-\s]?urban/i.test(c.city_name)),
    String(districtText || areaText || ''),
    (c) => c.city_name,
    (c) => c.search_tags,
  );

  let city =
    matchHaystack(cities, String(cityText || ''), (c) => c.city_name, (c) => c.search_tags) ||
    matchHaystack(cities, String(districtText || ''), (c) => c.city_name, (c) => c.search_tags) ||
    subUrbanMatch;

  // If city is Dhaka City but district is clearly Savar / Ashulia / Dhamrai / Dohar / Keraniganj Model, switch to Dhaka Sub-Urban
  if (city?.city_id === 1 && /savar|ashulia|dhamrai|dohar|nawabganj|keraniganj|hemayetpur/i.test(String(districtText || ''))) {
    const subDist = cities.find((c) => c.city_id === 18 || /dhaka\s*sub/i.test(c.city_name));
    if (subDist) city = subDist;
  }

  if (!city) return null;

  const zones = await getCachedPathaoZones(city.city_id);
  if (!zones.length) return null;

  const zone =
    matchHaystack(zones, String(districtText || ''), (z) => z.zone_name, (z) => z.search_tags) ||
    matchHaystack(zones, String(areaText || ''), (z) => z.zone_name, (z) => z.search_tags) ||
    matchHaystack(zones, String(cityText || ''), (z) => z.zone_name, (z) => z.search_tags) ||
    zones[0];

  return {
    pathaoCityId: city.city_id,
    pathaoZoneId: zone.zone_id,
    pathaoCityName: city.city_name,
    pathaoZoneName: zone.zone_name,
  };
}

// ─── Steadfast Zone Classification & Delivery Charge Calculation ─────────────

export function classifySteadfastZone(input: {
  districtId: number;
  districtName?: string;
  policeStationName?: string;
}): 'dhaka_metro' | 'dhaka_suburban' | 'outside_dhaka' {
  const distName = normText(input.districtName || '');
  const psName = normText(input.policeStationName || '');

  // Steadfast live district IDs:
  //   1  = Dhaka City (Inside Dhaka Metro)
  //   18 = Dhaka Sub-Urban (Savar, Ashulia, Keraniganj, Dhamrai, Dohar, Hemayetpur, Nawabganj)
  //   14 = Gazipur, 13 = Narayanganj
  if (input.districtId === 18 || /dhaka\s*sub/i.test(distName)) return 'dhaka_suburban';
  if (input.districtId === 14 || input.districtId === 13 || /\b(gazipur|narayanganj|savar|ashulia|keraniganj|tongi)\b/i.test(distName)) {
    return 'dhaka_suburban';
  }
  if (input.districtId === 1 || distName === 'dhaka city' || distName === 'dhaka') {
    if (/\b(savar|ashulia|dhamrai|dohar|nawabganj|hemayetpur|south keraniganj)\b/i.test(psName)) {
      return 'dhaka_suburban';
    }
    return 'dhaka_metro';
  }
  return 'outside_dhaka';
}

export function quoteSteadfastDelivery(input: {
  districtId: number;
  districtName?: string;
  policeStationId?: number;
  policeStationName?: string;
  weightKg?: number;
}): {
  price: number;
  provider: 'steadfast';
  providerLabel: string;
  tariffSource: 'live_steadfast_api';
  zoneType: 'dhaka_metro' | 'dhaka_suburban' | 'outside_dhaka';
  estimatedDays: string;
  discount: number;
  weightKg: number;
} {
  const weight = Math.max(MIN_WEIGHT_KG, Number(input.weightKg) || DEFAULT_ITEM_WEIGHT_KG);
  const extraKg = Math.max(0, Math.ceil(weight - 1));
  const rates = getSteadfastRates();
  const zoneType = classifySteadfastZone({
    districtId: input.districtId,
    districtName: input.districtName,
    policeStationName: input.policeStationName,
  });

  if (zoneType === 'dhaka_metro') {
    return {
      price: rates.dhakaMetro + extraKg * rates.extraKg,
      provider: 'steadfast',
      providerLabel: 'Steadfast Courier (Dhaka City)',
      tariffSource: 'live_steadfast_api',
      zoneType,
      estimatedDays: '1–2 days',
      discount: 0,
      weightKg: weight,
    };
  }
  if (zoneType === 'dhaka_suburban') {
    return {
      price: rates.dhakaSubUrban + extraKg * rates.extraKg,
      provider: 'steadfast',
      providerLabel: 'Steadfast Courier (Dhaka Sub-Urban)',
      tariffSource: 'live_steadfast_api',
      zoneType,
      estimatedDays: '1–3 days',
      discount: 0,
      weightKg: weight,
    };
  }
  return {
    price: rates.outsideDhaka + extraKg * rates.extraKg,
    provider: 'steadfast',
    providerLabel: 'Steadfast Courier (Nationwide)',
    tariffSource: 'live_steadfast_api',
    zoneType,
    estimatedDays: '2–4 days',
    discount: 0,
    weightKg: weight,
  };
}

async function resolveDefaultStoreId(): Promise<number> {
  const envId = Number(process.env.PATHAO_STORE_ID);
  if (Number.isFinite(envId) && envId > 0) return envId;
  if (cachedStoreId && Date.now() - cachedStoreId.at < GEO_CACHE_TTL_MS) return cachedStoreId.id;
  if (isPathaoLiveConfigured()) {
    try {
      const stores = await pathaoService.getStores();
      const list = Array.isArray(stores?.data) ? stores.data : Array.isArray(stores) ? stores : [];
      const firstId = Number(list[0]?.store_id ?? list[0]?.id);
      if (Number.isFinite(firstId) && firstId > 0) {
        cachedStoreId = { at: Date.now(), id: firstId };
        return firstId;
      }
    } catch {
      /* fall back */
    }
  }
  return 1;
}

/**
 * Primary delivery quote function used by Checkout (Web + Mobile, Logged-In + Guest) and Order Placement.
 * Uses Live Steadfast Courier first whenever Steadfast API keys are configured;
 * falls back to Pathao live API or standard BD tariff if Steadfast is not configured.
 */
export async function quotePathaoDelivery(input: {
  pathaoCityId: number;
  pathaoZoneId: number;
  cityName?: string;
  zoneName?: string;
  itemWeightKg?: number;
  storeId?: number;
  itemType?: number;
  deliveryType?: number;
}): Promise<{
  price: number;
  provider: 'steadfast' | 'pathao';
  providerLabel: string;
  tariffSource: 'live_steadfast_api' | 'live_pathao_api' | 'bd_courier_tariff';
  zoneType?: 'dhaka_metro' | 'dhaka_suburban' | 'outside_dhaka';
  estimatedDays?: string;
  discount?: number;
  weightKg: number;
}> {
  const weight = Math.max(MIN_WEIGHT_KG, Number(input.itemWeightKg) || DEFAULT_ITEM_WEIGHT_KG);

  // 1. Live Steadfast Courier (Primary active courier for Blooming Buy!)
  if (isSteadfastLiveConfigured()) {
    let distName = input.cityName || '';
    let psName = input.zoneName || '';
    if (!distName || !psName) {
      try {
        const districts = await steadfastService.getPoliceStations();
        const dist = districts.find((d) => d.id === input.pathaoCityId);
        if (dist) {
          distName = distName || dist.name;
          const ps = dist.policestations.find((p) => p.id === input.pathaoZoneId);
          if (ps) psName = psName || ps.name;
        }
      } catch {
        /* use IDs directly */
      }
    }
    return quoteSteadfastDelivery({
      districtId: input.pathaoCityId,
      districtName: distName,
      policeStationId: input.pathaoZoneId,
      policeStationName: psName,
      weightKg: weight,
    });
  }

  // 2. Live Pathao API fallback (if Pathao is configured instead of Steadfast)
  if (isPathaoLiveConfigured()) {
    try {
      const storeId = input.storeId || (await resolveDefaultStoreId());
      const result = await pathaoService.calculatePrice({
        store_id: storeId,
        item_type: input.itemType || 2,
        delivery_type: input.deliveryType || 48,
        item_weight: weight,
        recipient_city: input.pathaoCityId,
        recipient_zone: input.pathaoZoneId,
      });
      const price = Number(result?.raw?.final_price ?? result?.price ?? 0);
      if (Number.isFinite(price) && price > 0) {
        return {
          price: Math.round(price),
          provider: 'pathao',
          providerLabel: 'Pathao Courier',
          tariffSource: 'live_pathao_api',
          estimatedDays: '1–3 days',
          discount: Number(result?.discount || 0),
          weightKg: weight,
        };
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao quote failed:', err?.message || err);
    }
  }

  // 3. Standard BD tariff fallback
  const fallback = quoteSteadfastDelivery({
    districtId: input.pathaoCityId,
    districtName: input.cityName,
    policeStationId: input.pathaoZoneId,
    policeStationName: input.zoneName,
    weightKg: weight,
  });
  return {
    ...fallback,
    tariffSource: 'bd_courier_tariff',
  };
}
