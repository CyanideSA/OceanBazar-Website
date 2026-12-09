'use client';

export type PathaoAddressValue = {
  label: string;
  line1: string;
  line2: string;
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
 * Address fields used by guest checkout.
 * City, zone, and area are collected as names. Courier zone IDs stay empty
 * until a Pathao city list is wired to the public API.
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
        <span className="mb-1 block text-muted-foreground">{labels.addrLine1 || 'Address'}</span>
        <input className={field} value={value.line1} onChange={(e) => patch({ line1: e.target.value })} autoComplete="address-line1" />
      </label>
      <label className="sm:col-span-2 text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.addrLine2 || 'Area details'}</span>
        <input className={field} value={value.line2} onChange={(e) => patch({ line2: e.target.value })} autoComplete="address-line2" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.city || 'City'}</span>
        <input
          className={field}
          onChange={(e) => {
            const cityName = e.target.value;
            patch({}, { cityName, zoneName: '', areaName: '' });
          }}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.zone || 'Zone'}</span>
        <input className={field} onChange={(e) => patch({}, { zoneName: e.target.value })} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.area || 'Area'}</span>
        <input className={field} onChange={(e) => patch({}, { areaName: e.target.value })} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muted-foreground">{labels.addrPostal || 'Postal code'}</span>
        <input className={field} value={value.postalCode} onChange={(e) => patch({ postalCode: e.target.value })} autoComplete="postal-code" />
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
