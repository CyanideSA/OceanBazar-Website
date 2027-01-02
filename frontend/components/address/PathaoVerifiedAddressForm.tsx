'use client';

import { useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { CheckCircle2, Loader2, MapPin, Navigation, Hash, Tag } from 'lucide-react';
import { deliveryApi } from '@/lib/api';

export type PathaoAddressValue = {
  label: string;
  line1: string;
  line2: string;
  city?: string;
  district?: string;
  area?: string;
  postalCode: string;
  isDefault: boolean;
  pathaoCityId: number | null;
  pathaoZoneId: number | null;
  pathaoAreaId: number | null;
};

type ResolvedNames = {
  cityName?: string;
  zoneName?: string;
  areaName?: string;
};

type Props = {
  value: PathaoAddressValue;
  onChange: (value: PathaoAddressValue) => void;
  onResolvedNames?: (names: ResolvedNames) => void;
  hideDefaultToggle?: boolean;
  hideLabelField?: boolean;
  labels?: Partial<Record<string, string>>;
};

/**
 * High-Conversion Steadfast Courier Verified Address Form (shared by Guest & Logged-in Checkout).
 * Fields: Full Address, District, City (Thana), Optional Postal Code.
 * Every input includes a clear 1-line helper description with a Bangladesh example.
 */
export default function PathaoVerifiedAddressForm({
  value,
  onChange,
  onResolvedNames,
  hideDefaultToggle,
  hideLabelField,
}: Props) {
  const locale = useLocale();
  const isBn = locale === 'bn';

  const [cities, setCities] = useState<Array<{ city_id: number; city_name: string; search_tags?: string | null; provider?: string }>>([]);
  const [zones, setZones] = useState<Array<{ zone_id: number; zone_name: string; search_tags?: string | null; provider?: string }>>([]);
  const [courierProvider, setCourierProvider] = useState<'steadfast' | 'pathao'>('steadfast');
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingZones, setLoadingZones] = useState(false);

  function patch(partial: Partial<PathaoAddressValue>, names?: ResolvedNames) {
    const next = { ...value, ...partial };
    onChange(next);
    if (names && onResolvedNames) onResolvedNames(names);
  }

  useEffect(() => {
    let active = true;
    setLoadingCities(true);
    deliveryApi
      .pathaoCities()
      .then((r) => {
        if (!active) return;
        if (r.data?.provider === 'pathao') setCourierProvider('pathao');
        else setCourierProvider('steadfast');
        if (Array.isArray(r.data?.cities)) setCities(r.data.cities);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCities(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!value.pathaoCityId) {
      setZones([]);
      return;
    }
    let active = true;
    setLoadingZones(true);
    deliveryApi
      .pathaoZones(value.pathaoCityId)
      .then((r) => {
        if (active && Array.isArray(r.data?.zones)) setZones(r.data.zones);
      })
      .catch(() => {
        if (active) setZones([]);
      })
      .finally(() => {
        if (active) setLoadingZones(false);
      });
    return () => {
      active = false;
    };
  }, [value.pathaoCityId]);

  const field =
    'min-h-[50px] w-full rounded-xl border-2 border-[#E7DCC8] bg-white px-4 py-3 text-[15px] font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#4B004B] focus:outline-none focus:ring-2 focus:ring-[#4B004B]/15';
  const labelTitle = 'flex items-center gap-1.5 text-sm font-extrabold text-[#2D1F36] sm:text-[15px]';
  const helperLine = 'mb-1.5 mt-0.5 block text-xs leading-relaxed text-[#6E5A7A]';
  const isVerified = Boolean(value.pathaoCityId && value.pathaoZoneId);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {hideLabelField ? null : (
        <label className="block sm:col-span-2">
          <span className={labelTitle}>
            <Tag className="h-4 w-4 text-[#830283]" />
            {isBn ? 'ঠিকানার নাম' : 'Address Label'}
          </span>
          <span className={helperLine}>
            {isBn
              ? 'চেনার সুবিধার্থে একটি নাম দিন (যেমন: বাসা, অফিস, হোস্টেল)'
              : 'Short name to recognize this address (e.g. Home, Office)'}
          </span>
          <input
            className={field}
            value={value.label}
            placeholder={isBn ? 'যেমন: বাসা বা অফিস' : 'e.g. Home, Office'}
            onChange={(e) => patch({ label: e.target.value })}
          />
        </label>
      )}

      {/* Full Address (replaced Address Line 1 & removed Address Line 2) */}
      <label className="block sm:col-span-2">
        <span className={labelTitle}>
          <MapPin className="h-4 w-4 text-[#830283]" />
          {isBn ? 'সম্পূর্ণ ঠিকানা' : 'Full Address'}
          <span className="text-rose-600">*</span>
        </span>
        <span className={helperLine}>
          {isBn
            ? 'বাসা, রোড, ফ্ল্যাট/ব্লক ও কাছের পরিচিত জায়গা লিখুন (যেমন: বাসা ১৪, রোড ৭, সেক্টর ৪, উত্তরা)'
            : 'House, road, flat/block & nearby landmark (e.g. House 14, Road 7, Sector 4, Uttara)'}
        </span>
        <input
          className={field}
          required
          value={value.line1}
          placeholder={isBn ? 'যেমন: বাসা ১৪, রোড ৭, সেক্টর ৪, উত্তরা' : 'e.g. House 14, Road 7, Sector 4, Uttara'}
          onChange={(e) => patch({ line1: e.target.value, line2: '' })}
          autoComplete="street-address"
        />
      </label>

      {/* District (Steadfast Coverage Level 1) */}
      <label className="block">
        <span className={labelTitle}>
          <Navigation className="h-4 w-4 text-[#830283]" />
          {isBn ? 'জেলা (District)' : 'District'}
          <span className="text-rose-600">*</span>
          {loadingCities && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4B004B]" />}
        </span>
        <span className={helperLine}>
          {isBn
            ? 'আপনার ডেলিভারি জেলা বাছুন (যেমন: Dhaka, Chattogram, Sylhet)'
            : 'Select your delivery district (e.g. Dhaka, Chattogram, Sylhet)'}
        </span>
        {cities.length > 0 ? (
          <select
            className={field}
            required
            value={value.pathaoCityId ?? ''}
            onChange={(e) => {
              const cid = Number(e.target.value) || null;
              const match = cities.find((c) => c.city_id === cid);
              const cityName = match?.city_name || '';
              patch(
                {
                  pathaoCityId: cid,
                  pathaoZoneId: null,
                  pathaoAreaId: null,
                  city: cityName,
                  district: '',
                  area: '',
                },
                { cityName, zoneName: '', areaName: '' },
              );
            }}
          >
            <option value="">{isBn ? '— জেলা নির্বাচন করুন —' : '— Select District —'}</option>
            {cities.map((c) => (
              <option key={c.city_id} value={c.city_id}>
                {c.city_name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={field}
            required
            value={value.city ?? ''}
            placeholder={isBn ? 'যেমন: Dhaka' : 'e.g. Dhaka'}
            onChange={(e) => patch({ city: e.target.value, pathaoCityId: null }, { cityName: e.target.value })}
          />
        )}
      </label>

      {/* City / Thana (Steadfast Coverage Level 2) */}
      <label className="block">
        <span className={labelTitle}>
          <MapPin className="h-4 w-4 text-[#830283]" />
          {isBn ? 'শহর / থানা (City)' : 'City / Thana'}
          <span className="text-rose-600">*</span>
          {loadingZones && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4B004B]" />}
        </span>
        <span className={helperLine}>
          {isBn
            ? 'আপনার শহর, থানা বা উপজেলা বাছুন (যেমন: Dhanmondi, Uttara, Mirpur)'
            : 'Select your city, thana or upazila (e.g. Dhanmondi, Uttara, Mirpur)'}
        </span>
        {zones.length > 0 ? (
          <select
            className={field}
            required
            value={value.pathaoZoneId ?? ''}
            onChange={(e) => {
              const zid = Number(e.target.value) || null;
              const match = zones.find((z) => z.zone_id === zid);
              const zoneName = match?.zone_name || '';
              patch(
                {
                  pathaoZoneId: zid,
                  pathaoAreaId: null,
                  district: zoneName,
                  area: '',
                },
                { cityName: value.city, zoneName, areaName: '' },
              );
            }}
          >
            <option value="">{isBn ? '— শহর / থানা নির্বাচন করুন —' : '— Select City / Thana —'}</option>
            {zones.map((z) => (
              <option key={z.zone_id} value={z.zone_id}>
                {z.zone_name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={field}
            required
            value={value.district ?? ''}
            placeholder={isBn ? 'যেমন: Dhanmondi, Uttara' : 'e.g. Dhanmondi, Uttara'}
            onChange={(e) => patch({ district: e.target.value, pathaoZoneId: null }, { zoneName: e.target.value })}
          />
        )}
      </label>

      {/* Optional Postal Code (Area removed) */}
      <label className="block sm:col-span-2">
        <span className={labelTitle}>
          <Hash className="h-4 w-4 text-[#830283]" />
          {isBn ? 'পোস্টাল কোড' : 'Postal Code'}
          <span className="rounded-full bg-[#F5EEDF] px-2 py-0.5 text-[11px] font-bold text-[#7C5A1E]">
            {isBn ? 'ঐচ্ছিক' : 'Optional'}
          </span>
        </span>
        <span className={helperLine}>
          {isBn
            ? 'জানা থাকলে ৪ সংখ্যার পোস্ট কোড লিখুন — না দিলেও অর্ডার হবে (যেমন: ১২৩০)'
            : '4-digit area post code if you know it — optional (e.g. 1230)'}
        </span>
        <input
          className={field}
          value={value.postalCode}
          placeholder={isBn ? 'যেমন: 1230 (ঐচ্ছিক)' : 'e.g. 1230 (Optional)'}
          onChange={(e) => patch({ postalCode: e.target.value })}
          autoComplete="postal-code"
        />
      </label>

      {isVerified && (
        <div className="sm:col-span-2 flex items-center gap-2.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>
            {isBn
              ? `${courierProvider === 'steadfast' ? 'Steadfast কুরিয়ার' : 'কুরিয়ার'} ঠিকানা যাচাই সম্পন্ন (${value.city} · ${value.district}) — ডেলিভারি চার্জ অটো আপডেট হয়েছে!`
              : `${courierProvider === 'steadfast' ? 'Steadfast Courier' : 'Courier'} verified (${value.city} · ${value.district}) — delivery fee updated automatically!`}
          </span>
        </div>
      )}

      {hideDefaultToggle ? null : (
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFE3CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-bold text-[#2D1F36] sm:col-span-2">
          <input
            type="checkbox"
            checked={value.isDefault}
            onChange={(e) => patch({ isDefault: e.target.checked })}
            className="h-5 w-5 accent-[#4B004B]"
          />
          {isBn ? 'ডিফল্ট ডেলিভারি ঠিকানা হিসেবে সেভ করুন' : 'Save as my default delivery address'}
        </label>
      )}
    </div>
  );
}
