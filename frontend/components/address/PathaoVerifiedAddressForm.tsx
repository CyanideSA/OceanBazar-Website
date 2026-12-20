'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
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
 * Live Pathao Courier Verified Address Selector (used by both Guest & Logged-in Checkout).
 * Pulls real Bangladesh Cities -> Zones -> Areas from /api/delivery/pathao/* and falls back
 * gracefully to text inputs if courier geo lookup is temporarily unavailable.
 */
export default function PathaoVerifiedAddressForm({
  value,
  onChange,
  onResolvedNames,
  hideDefaultToggle,
  hideLabelField,
  labels = {},
}: Props) {
  const [cities, setCities] = useState<Array<{ city_id: number; city_name: string; search_tags?: string | null; provider?: string }>>([]);
  const [zones, setZones] = useState<Array<{ zone_id: number; zone_name: string; search_tags?: string | null; provider?: string }>>([]);
  const [areas, setAreas] = useState<Array<{ area_id: number; area_name: string }>>([]);
  const [courierProvider, setCourierProvider] = useState<'steadfast' | 'pathao'>('steadfast');
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingZones, setLoadingZones] = useState(false);
  const [loadingAreas, setLoadingAreas] = useState(false);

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
      setAreas([]);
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

  useEffect(() => {
    if (!value.pathaoZoneId) {
      setAreas([]);
      return;
    }
    let active = true;
    setLoadingAreas(true);
    deliveryApi
      .pathaoAreas(value.pathaoZoneId)
      .then((r) => {
        if (active && Array.isArray(r.data?.areas)) setAreas(r.data.areas);
      })
      .catch(() => {
        if (active) setAreas([]);
      })
      .finally(() => {
        if (active) setLoadingAreas(false);
      });
    return () => {
      active = false;
    };
  }, [value.pathaoZoneId]);

  const field = 'w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm';
  const isVerified = Boolean(value.pathaoCityId && value.pathaoZoneId);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {hideLabelField ? null : (
        <label className="sm:col-span-2 text-sm">
          <span className="mb-1 block text-muted-foreground">{labels.addrLabel || 'Label'}</span>
          <input className={field} value={value.label} onChange={(e) => patch({ label: e.target.value })} />
        </label>
      )}

      <label className="sm:col-span-2 text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.addrLine1 || 'Street address'} *</span>
        <input
          className={field}
          required
          value={value.line1}
          placeholder="House, Road, Block / Holding No."
          onChange={(e) => patch({ line1: e.target.value })}
          autoComplete="address-line1"
        />
      </label>

      <label className="sm:col-span-2 text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.addrLine2 || 'Apartment / landmark (optional)'}</span>
        <input
          className={field}
          value={value.line2}
          onChange={(e) => patch({ line2: e.target.value })}
          autoComplete="address-line2"
        />
      </label>

      <label className="text-sm">
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          {labels.city || 'District / City (Steadfast Coverage)'} *
          {loadingCities && <Loader2 className="h-3 w-3 animate-spin text-[#4B004B]" />}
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
            <option value="">Select District / City</option>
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
            placeholder="e.g. Dhaka City"
            onChange={(e) => patch({ city: e.target.value, pathaoCityId: null }, { cityName: e.target.value })}
          />
        )}
      </label>

      <label className="text-sm">
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          {labels.zone || 'Police Station / Thana'} *
          {loadingZones && <Loader2 className="h-3 w-3 animate-spin text-[#4B004B]" />}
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
            <option value="">Select Police Station / Thana</option>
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
            placeholder="e.g. Dhanmondi"
            onChange={(e) => patch({ district: e.target.value, pathaoZoneId: null }, { zoneName: e.target.value })}
          />
        )}
      </label>

      <label className="text-sm">
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          {labels.area || 'Area (optional)'}
          {loadingAreas && <Loader2 className="h-3 w-3 animate-spin text-[#4B004B]" />}
        </span>
        {areas.length > 0 ? (
          <select
            className={field}
            value={value.pathaoAreaId ?? ''}
            onChange={(e) => {
              const aid = Number(e.target.value) || null;
              const match = areas.find((a) => a.area_id === aid);
              const areaName = match?.area_name || '';
              patch(
                { pathaoAreaId: aid, area: areaName },
                { cityName: value.city, zoneName: value.district, areaName },
              );
            }}
          >
            <option value="">Select Area (optional)</option>
            {areas.map((a) => (
              <option key={a.area_id} value={a.area_id}>
                {a.area_name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={field}
            value={value.area ?? ''}
            onChange={(e) => patch({ area: e.target.value, pathaoAreaId: null }, { areaName: e.target.value })}
          />
        )}
      </label>

      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.addrPostal || 'Postal code'}</span>
        <input
          className={field}
          value={value.postalCode}
          onChange={(e) => patch({ postalCode: e.target.value })}
          autoComplete="postal-code"
        />
      </label>

      {isVerified && (
        <div className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            {courierProvider === 'steadfast' ? 'Steadfast Courier' : 'Courier'} address verified ({value.city} · {value.district}) — delivery fee calculated automatically.
          </span>
        </div>
      )}

      {hideDefaultToggle ? null : (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={value.isDefault} onChange={(e) => patch({ isDefault: e.target.checked })} />
          {labels.addrDefault || 'Default address'}
        </label>
      )}
    </div>
  );
}
