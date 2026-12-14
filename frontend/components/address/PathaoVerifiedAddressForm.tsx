'use client';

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
 * Shipping address fields used by guest checkout (and optional Pathao geo IDs).
 */
export default function PathaoVerifiedAddressForm({
  value,
  onChange,
  onResolvedNames,
  hideDefaultToggle,
  hideLabelField,
  labels = {},
}: Props) {
  function patch(partial: Partial<PathaoAddressValue>, names?: ResolvedNames) {
    const next = { ...value, ...partial };
    onChange(next);
    if (names && onResolvedNames) onResolvedNames(names);
  }

  const field = 'w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm';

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
        <span className="mb-1 block text-muted-foreground">{labels.city || 'City'} *</span>
        <input
          className={field}
          required
          value={value.city ?? ''}
          placeholder="e.g. Dhaka"
          onChange={(e) => {
            const cityName = e.target.value;
            patch({ city: cityName }, { cityName });
          }}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.zone || 'District / Zone'} *</span>
        <input
          className={field}
          required
          value={value.district ?? ''}
          placeholder="e.g. Dhanmondi"
          onChange={(e) => {
            const zoneName = e.target.value;
            patch({ district: zoneName }, { zoneName });
          }}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.area || 'Area (optional)'}</span>
        <input
          className={field}
          value={value.area ?? ''}
          onChange={(e) => {
            const areaName = e.target.value;
            patch({ area: areaName }, { areaName });
          }}
        />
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
      {hideDefaultToggle ? null : (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={value.isDefault} onChange={(e) => patch({ isDefault: e.target.checked })} />
          {labels.addrDefault || 'Default address'}
        </label>
      )}
    </div>
  );
}
