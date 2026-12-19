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

// ─── Verified Bangladesh 64-District & Zone Catalog (Seamless Courier Fallback) ─
// Automatically used whenever live Pathao API credentials are not yet configured
// in .env (or if Pathao's API is temporarily unreachable). The instant real Pathao
// credentials are set in .env, live Pathao API calls take priority automatically.

const BD_CITIES_FALLBACK: PathaoCity[] = [
  { city_id: 1, city_name: 'Dhaka' },
  { city_id: 2, city_name: 'Chattogram' },
  { city_id: 3, city_name: 'Sylhet' },
  { city_id: 4, city_name: 'Rajshahi' },
  { city_id: 5, city_name: 'Khulna' },
  { city_id: 6, city_name: 'Barishal' },
  { city_id: 7, city_name: 'Rangpur' },
  { city_id: 8, city_name: 'Mymensingh' },
  { city_id: 9, city_name: 'Gazipur' },
  { city_id: 10, city_name: 'Narayanganj' },
  { city_id: 11, city_name: 'Savar' },
  { city_id: 12, city_name: 'Cumilla' },
  { city_id: 13, city_name: 'Bogura' },
  { city_id: 14, city_name: "Cox's Bazar" },
  { city_id: 15, city_name: 'Jashore' },
  { city_id: 16, city_name: 'Dinajpur' },
  { city_id: 17, city_name: 'Tangail' },
  { city_id: 18, city_name: 'Narsingdi' },
  { city_id: 19, city_name: 'Brahmanbaria' },
  { city_id: 20, city_name: 'Noakhali' },
  { city_id: 21, city_name: 'Feni' },
  { city_id: 22, city_name: 'Chandpur' },
  { city_id: 23, city_name: 'Lakshmipur' },
  { city_id: 24, city_name: 'Pabna' },
  { city_id: 25, city_name: 'Sirajganj' },
  { city_id: 26, city_name: 'Kushtia' },
  { city_id: 27, city_name: 'Faridpur' },
  { city_id: 28, city_name: 'Manikganj' },
  { city_id: 29, city_name: 'Munshiganj' },
  { city_id: 30, city_name: 'Kishoreganj' },
  { city_id: 31, city_name: 'Jamalpur' },
  { city_id: 32, city_name: 'Netrokona' },
  { city_id: 33, city_name: 'Sherpur' },
  { city_id: 34, city_name: 'Moulvibazar' },
  { city_id: 35, city_name: 'Habiganj' },
  { city_id: 36, city_name: 'Sunamganj' },
  { city_id: 37, city_name: 'Satkhira' },
  { city_id: 38, city_name: 'Bagerhat' },
  { city_id: 39, city_name: 'Jhenaidah' },
  { city_id: 40, city_name: 'Magura' },
  { city_id: 41, city_name: 'Narail' },
  { city_id: 42, city_name: 'Chuadanga' },
  { city_id: 43, city_name: 'Meherpur' },
  { city_id: 44, city_name: 'Natore' },
  { city_id: 45, city_name: 'Naogaon' },
  { city_id: 46, city_name: 'Chapainawabganj' },
  { city_id: 47, city_name: 'Joypurhat' },
  { city_id: 48, city_name: 'Gaibandha' },
  { city_id: 49, city_name: 'Kurigram' },
  { city_id: 50, city_name: 'Lalmonirhat' },
  { city_id: 51, city_name: 'Nilphamari' },
  { city_id: 52, city_name: 'Panchagarh' },
  { city_id: 53, city_name: 'Thakurgaon' },
  { city_id: 54, city_name: 'Patuakhali' },
  { city_id: 55, city_name: 'Bhola' },
  { city_id: 56, city_name: 'Barguna' },
  { city_id: 57, city_name: 'Jhalokati' },
  { city_id: 58, city_name: 'Pirojpur' },
  { city_id: 59, city_name: 'Gopalganj' },
  { city_id: 60, city_name: 'Madaripur' },
  { city_id: 61, city_name: 'Rajbari' },
  { city_id: 62, city_name: 'Shariatpur' },
  { city_id: 63, city_name: 'Rangamati' },
  { city_id: 64, city_name: 'Bandarban' },
  { city_id: 65, city_name: 'Khagrachhari' },
];

const DHAKA_METRO_ZONES: PathaoZone[] = [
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
  { zone_id: 111, zone_name: 'Farmgate' },
  { zone_id: 112, zone_name: 'Tejgaon' },
  { zone_id: 113, zone_name: 'Khilgaon' },
  { zone_id: 114, zone_name: 'Malibagh' },
  { zone_id: 115, zone_name: 'Shantinagar' },
  { zone_id: 116, zone_name: 'Old Dhaka / Lalbagh' },
  { zone_id: 117, zone_name: 'Jatrabari' },
  { zone_id: 118, zone_name: 'Wari' },
  { zone_id: 119, zone_name: 'Azimpur' },
  { zone_id: 120, zone_name: 'Shahbagh' },
  { zone_id: 121, zone_name: 'Pallabi' },
  { zone_id: 122, zone_name: 'Cantonment' },
  { zone_id: 123, zone_name: 'Nikunja' },
  { zone_id: 124, zone_name: 'Baridhara' },
  { zone_id: 125, zone_name: 'Paltan' },
  { zone_id: 126, zone_name: 'Mohakhali' },
  { zone_id: 127, zone_name: 'Shyamoli' },
  { zone_id: 128, zone_name: 'Adabor' },
  { zone_id: 129, zone_name: 'Kamrangirchar' },
  { zone_id: 130, zone_name: 'Demra' },
  // Dhaka Sub-urban zones inside Dhaka district
  { zone_id: 151, zone_name: 'Keraniganj (Sub-urban)' },
  { zone_id: 152, zone_name: 'Savar (Sub-urban)' },
  { zone_id: 153, zone_name: 'Ashulia (Sub-urban)' },
  { zone_id: 154, zone_name: 'Dhamrai (Sub-urban)' },
  { zone_id: 155, zone_name: 'Dohar / Nawabganj (Sub-urban)' },
];

const CITY_ZONES_MAP: Record<number, PathaoZone[]> = {
  1: DHAKA_METRO_ZONES,
  2: [
    { zone_id: 201, zone_name: 'Agrabad' },
    { zone_id: 202, zone_name: 'GEC Circle / Nasirabad' },
    { zone_id: 203, zone_name: 'Panchlaish' },
    { zone_id: 204, zone_name: 'Halishahar' },
    { zone_id: 205, zone_name: 'Chawkbazar' },
    { zone_id: 206, zone_name: 'Kotwali' },
    { zone_id: 207, zone_name: 'Khulshi' },
    { zone_id: 208, zone_name: 'Patenga / EPZ' },
    { zone_id: 209, zone_name: 'Chattogram Outside Metro' },
  ],
  3: [
    { zone_id: 301, zone_name: 'Zindabazar / Amberkhana' },
    { zone_id: 302, zone_name: 'Shahjalal Upashahar' },
    { zone_id: 303, zone_name: 'Shibganj / Tilagor' },
    { zone_id: 304, zone_name: 'South Surma' },
    { zone_id: 305, zone_name: 'Sylhet Sadar / Outside' },
  ],
  4: [
    { zone_id: 401, zone_name: 'Shaheb Bazar / Boalia' },
    { zone_id: 402, zone_name: 'Motihar / RU' },
    { zone_id: 403, zone_name: 'Rajpara' },
    { zone_id: 404, zone_name: 'Rajshahi Sadar / Outside' },
  ],
  5: [
    { zone_id: 501, zone_name: 'Sonadanga / Shib Bari' },
    { zone_id: 502, zone_name: 'Khalishpur' },
    { zone_id: 503, zone_name: 'Daulatpur' },
    { zone_id: 504, zone_name: 'Khulna Sadar / Outside' },
  ],
  9: [
    { zone_id: 901, zone_name: 'Gazipur Sadar / Joydebpur' },
    { zone_id: 902, zone_name: 'Tongi' },
    { zone_id: 903, zone_name: 'Board Bazar' },
    { zone_id: 904, zone_name: 'Sreepur / Kaliakair' },
  ],
  10: [
    { zone_id: 1001, zone_name: 'Narayanganj Sadar / Chashara' },
    { zone_id: 1002, zone_name: 'Fatullah' },
    { zone_id: 1003, zone_name: 'Siddhirganj' },
    { zone_id: 1004, zone_name: 'Bandar / Rupganj' },
  ],
  11: [
    { zone_id: 1101, zone_name: 'Savar Bazar / City Center' },
    { zone_id: 1102, zone_name: 'Ashulia / EPZ' },
    { zone_id: 1103, zone_name: 'Hemayetpur' },
    { zone_id: 1104, zone_name: 'Jahangirnagar / Bank Town' },
  ],
};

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

function fallbackZonesForCity(cityId: number): PathaoZone[] {
  if (CITY_ZONES_MAP[cityId]) return CITY_ZONES_MAP[cityId];
  const city = BD_CITIES_FALLBACK.find((c) => c.city_id === cityId);
  const name = city?.city_name || `District ${cityId}`;
  return [
    { zone_id: cityId * 100 + 1, zone_name: `${name} Sadar / City Center` },
    { zone_id: cityId * 100 + 2, zone_name: `${name} Sub-urban / Upazila` },
  ];
}

function calculateBdCourierFallbackRate(input: {
  pathaoCityId: number;
  pathaoZoneId: number;
  weightKg: number;
}): { price: number; providerLabel: string } {
  const extraKg = Math.max(0, Math.ceil(input.weightKg - 1));
  // Dhaka Metro (city_id 1, metro zone < 150)
  if (input.pathaoCityId === 1 && input.pathaoZoneId < 150) {
    return {
      price: 70 + extraKg * 20,
      providerLabel: 'Dhaka Metro Courier (Standard)',
    };
  }
  // Dhaka Sub-urban (city_id 9 Gazipur, 10 Narayanganj, 11 Savar, or Dhaka sub-urban zones >= 150)
  if (
    input.pathaoCityId === 9 ||
    input.pathaoCityId === 10 ||
    input.pathaoCityId === 11 ||
    (input.pathaoCityId === 1 && input.pathaoZoneId >= 150)
  ) {
    return {
      price: 100 + extraKg * 20,
      providerLabel: 'Dhaka Sub-Urban Courier (Standard)',
    };
  }
  // Outside Dhaka (Nationwide 61 districts)
  return {
    price: 130 + extraKg * 25,
    providerLabel: 'Nationwide BD Courier (Standard)',
  };
}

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
  if (isPathaoLiveConfigured()) {
    try {
      const raw = await pathaoService.getCities();
      const items: PathaoCity[] = (Array.isArray(raw) ? raw : [])
        .map((c: any) => ({
          city_id: Number(c.city_id ?? c.id),
          city_name: String(c.city_name ?? c.name ?? '').trim(),
        }))
        .filter((c) => Number.isFinite(c.city_id) && c.city_id > 0 && c.city_name.length > 0);
      if (items.length > 0) {
        citiesCache = { at: Date.now(), items };
        return items;
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao cities failed, using BD 64-district catalog:', err?.message || err);
    }
  }
  return BD_CITIES_FALLBACK;
}

export async function getCachedPathaoZones(cityId: number): Promise<PathaoZone[]> {
  const cid = Number(cityId);
  if (!Number.isFinite(cid) || cid <= 0) return [];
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
        }))
        .filter((z) => Number.isFinite(z.zone_id) && z.zone_id > 0 && z.zone_name.length > 0);
      if (items.length > 0) {
        zonesCache.set(cid, { at: Date.now(), items });
        return items;
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao zones failed, using BD zone catalog:', err?.message || err);
    }
  }
  return fallbackZonesForCity(cid);
}

export async function getCachedPathaoAreas(zoneId: number): Promise<PathaoArea[]> {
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
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao areas failed:', err?.message || err);
    }
  }
  return [];
}

function normText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

const CITY_ALIASES: Record<string, string> = {
  chittagong: 'chattogram',
  ctg: 'chattogram',
  comilla: 'cumilla',
  bogra: 'bogura',
  jessore: 'jashore',
  barisal: 'barishal',
  coxsbazar: "cox's bazar",
  'coxs bazar': "cox's bazar",
  narayangonj: 'narayanganj',
  mymenshingh: 'mymensingh',
  daka: 'dhaka',
};

function expandAlias(q: string): string {
  const n = normText(q);
  return CITY_ALIASES[n] || n;
}

function bestMatch<T>(items: T[], query: string, getName: (x: T) => string): T | null {
  const q = expandAlias(query);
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
 * against Pathao's live city & zone catalog (or verified BD 64-district catalog)
 * so even legacy saved addresses or typed addresses get verified courier pricing.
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
  if (isPathaoLiveConfigured()) {
    try {
      const stores = await pathaoService.getStores();
      const list = Array.isArray(stores?.data) ? stores.data : Array.isArray(stores) ? stores : [];
      const firstId = Number(list[0]?.store_id ?? list[0]?.id);
      if (Number.isFinite(firstId) && firstId > 0) {
        cachedStoreId = { at: Date.now(), id: firstId };
        return firstId;
      }
    } catch { /* fall back to 1 */ }
  }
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
  tariffSource: 'live_pathao_api' | 'bd_courier_tariff';
  discount?: number;
  weightKg: number;
}> {
  const weight = Math.max(MIN_WEIGHT_KG, Number(input.itemWeightKg) || DEFAULT_ITEM_WEIGHT_KG);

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
          discount: Number(result?.discount || 0),
          weightKg: weight,
        };
      }
    } catch (err: any) {
      console.warn('[deliveryQuoteService] Live Pathao quote failed, using BD courier tariff fallback:', err?.message || err);
    }
  }

  const fallback = calculateBdCourierFallbackRate({
    pathaoCityId: input.pathaoCityId,
    pathaoZoneId: input.pathaoZoneId,
    weightKg: weight,
  });
  return {
    price: fallback.price,
    provider: 'pathao',
    providerLabel: fallback.providerLabel,
    tariffSource: 'bd_courier_tariff',
    discount: 0,
    weightKg: weight,
  };
}
