import TrustBadgeIconPicker from "./TrustBadgeIconPicker";

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const COLORS = ["#0f766e", "#1d4ed8", "#047857", "#b45309", "#be123c", "#6d28d9"];

export default function TrustBadgeForm({ value, onChange, disabled }) {
  const set = (patch) => onChange?.({ ...value, ...patch });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Name (EN)
          <input
            className="crm-input w-full mt-1"
            value={value.nameEn || ""}
            disabled={disabled}
            onChange={(e) => {
              const nameEn = e.target.value;
              const patch = { nameEn };
              if (!value.slugLocked) patch.slug = slugify(nameEn);
              set(patch);
            }}
          />
        </label>
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Name (BN)
          <input
            className="crm-input w-full mt-1"
            value={value.nameBn || ""}
            disabled={disabled}
            onChange={(e) => set({ nameBn: e.target.value })}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Description (EN)
          <textarea
            className="crm-input w-full mt-1 min-h-[72px]"
            value={value.descriptionEn || ""}
            disabled={disabled}
            onChange={(e) => set({ descriptionEn: e.target.value })}
          />
        </label>
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Description (BN)
          <textarea
            className="crm-input w-full mt-1 min-h-[72px]"
            value={value.descriptionBn || ""}
            disabled={disabled}
            onChange={(e) => set({ descriptionBn: e.target.value })}
          />
        </label>
      </div>

      <label className="text-xs font-bold text-crm-text-dim uppercase block">
        Slug
        <input
          className="crm-input w-full mt-1 font-mono text-xs"
          value={value.slug || ""}
          disabled={disabled}
          onChange={(e) => set({ slug: slugify(e.target.value), slugLocked: true })}
        />
      </label>

      <div className="space-y-1.5">
        <p className="text-xs font-bold text-crm-text-dim uppercase">Icon</p>
        <TrustBadgeIconPicker
          value={value.iconKey || "shield"}
          disabled={disabled}
          onChange={(iconKey) => set({ iconKey, iconType: "lucide" })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Color
          <div className="mt-1 flex items-center gap-2">
            <input
              type="color"
              className="h-9 w-10 rounded border border-crm-border bg-white"
              value={/^#([0-9a-f]{6})$/i.test(value.color || "") ? value.color : "#0f766e"}
              disabled={disabled}
              onChange={(e) => set({ color: e.target.value })}
            />
            <div className="flex flex-wrap gap-1">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  disabled={disabled}
                  aria-label={color}
                  onClick={() => set({ color })}
                  className="h-6 w-6 rounded-full border border-black/10"
                  style={{ backgroundColor: color, outline: value.color === color ? "2px solid #111" : undefined }}
                />
              ))}
            </div>
          </div>
        </label>
        <label className="text-xs font-bold text-crm-text-dim uppercase block">
          Sort order
          <input
            type="number"
            className="crm-input w-full mt-1"
            value={value.sortOrder ?? ""}
            disabled={disabled}
            onChange={(e) => set({ sortOrder: e.target.value })}
          />
        </label>
      </div>

      <label className="text-xs font-bold text-crm-text-dim uppercase block">
        Custom icon URL
        <input
          className="crm-input w-full mt-1"
          placeholder="Optional image URL"
          value={value.iconUrl || ""}
          disabled={disabled}
          onChange={(e) => set({ iconUrl: e.target.value, iconType: e.target.value.trim() ? "image" : "lucide" })}
        />
      </label>

      <div className="flex flex-wrap gap-4 pt-1">
        <label className="text-xs text-crm-text-bright flex items-center gap-2">
          <input
            type="checkbox"
            checked={value.active !== false}
            disabled={disabled}
            onChange={(e) => set({ active: e.target.checked })}
          />
          Active
        </label>
        <label className="text-xs text-crm-text-bright flex items-center gap-2">
          <input
            type="checkbox"
            checked={value.showOnHome !== false}
            disabled={disabled}
            onChange={(e) => set({ showOnHome: e.target.checked })}
          />
          Show on homepage
        </label>
      </div>
    </div>
  );
}
