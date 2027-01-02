import { useMemo, useState } from "react";
import { FiPlus, FiTrash2, FiArrowUp, FiArrowDown } from "react-icons/fi";
import OptionMediaPicker from "./OptionMediaPicker";

export const OPTION_PRESETS = [
  { key: "color", nameEn: "Color", nameBn: "কালার", kind: "color" },
  { key: "size", nameEn: "Size", nameBn: "সাইজ", kind: "text" },
  { key: "design", nameEn: "Design", nameBn: "ডিজাইন", kind: "image" },
  { key: "style", nameEn: "Style", nameBn: "স্টাইল", kind: "text" },
  { key: "material", nameEn: "Material", nameBn: "ম্যাটেরিয়াল", kind: "text" },
  { key: "pack", nameEn: "Pack", nameBn: "প্যাক", kind: "text" },
  { key: "custom", nameEn: "", nameBn: "", kind: "text" },
];

const MAX_COMBOS = 250;

export function newLocalId(prefix) {
  const hex = Math.random().toString(16).slice(2, 10).toUpperCase();
  return `${prefix}${hex}`.slice(0, 32);
}

function blankValue() {
  return {
    id: newLocalId("ov_"),
    valueEn: "",
    valueBn: "",
    hex: "#0B6BF5",
    assetIds: [],
  };
}

function asAssetIds(raw) {
  if (Array.isArray(raw)) return raw.map((id) => (typeof id === "number" ? id : String(id)));
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function normalizeOptionDraft(rawOptions, rawVariants) {
  const options = (Array.isArray(rawOptions) ? rawOptions : []).map((opt, i) => ({
    id: opt.id || newLocalId("po_"),
    nameEn: opt.nameEn || opt.name_en || "",
    nameBn: opt.nameBn || opt.name_bn || "",
    kind: opt.kind === "color" || opt.kind === "image" ? opt.kind : "text",
    values: (Array.isArray(opt.values) ? opt.values : []).map((val) => ({
      id: val.id || newLocalId("ov_"),
      valueEn: val.valueEn || val.value_en || "",
      valueBn: val.valueBn || val.value_bn || "",
      hex: val.hex || "#0B6BF5",
      assetIds: asAssetIds(val.assetIds ?? val.asset_ids),
    })),
    sortOrder: opt.sortOrder ?? i,
  }));

  const variants = (Array.isArray(rawVariants) ? rawVariants : []).map((v, i) => ({
    id: v.id,
    sku: v.sku || "",
    nameEn: v.nameEn || v.name_en || v.name || "",
    nameBn: v.nameBn || v.name_bn || v.nameEn || v.name_en || "",
    attributes: v.attributes && typeof v.attributes === "object" && !Array.isArray(v.attributes) ? v.attributes : {},
    priceOverride: v.priceOverride != null && v.priceOverride !== "" ? String(v.priceOverride) : "",
    compareAtPrice: v.compareAtPrice != null && v.compareAtPrice !== "" ? String(v.compareAtPrice) : "",
    optionValueIds: asAssetIds(v.optionValueIds ?? v.option_value_ids).map(String),
    assetIds: asAssetIds(v.assetIds ?? v.asset_ids),
    stock: v.stock ?? 0,
    weight: v.weight != null ? v.weight : null,
    isActive: v.isActive !== false && v.is_active !== false,
    sortOrder: v.sortOrder ?? i,
  }));

  return { options, variants };
}

function mapAssetId(id, urlToId) {
  if (id == null || id === "") return null;
  if (urlToId && urlToId[id] != null) return urlToId[id];
  const text = String(id);
  if (urlToId && urlToId[text] != null) return urlToId[text];
  if (text.includes("http") || text.includes("/")) return text;
  const n = Number(text);
  if (Number.isFinite(n) && text.trim() !== "") return n;
  return text;
}

export function toOptionsPayload(options, urlToId) {
  return (options || [])
    .map((opt, i) => {
      const values = (opt.values || [])
        .filter((v) => String(v.valueEn || "").trim())
        .map((v, j) => ({
          id: v.id,
          valueEn: String(v.valueEn).trim(),
          valueBn: v.valueBn ? String(v.valueBn).trim() : null,
          hex: opt.kind === "color" && v.hex ? String(v.hex) : null,
          assetIds: (v.assetIds || []).map((id) => mapAssetId(id, urlToId)).filter((id) => id != null),
          sortOrder: j,
        }));
      return {
        id: opt.id,
        nameEn: String(opt.nameEn || "").trim(),
        nameBn: opt.nameBn ? String(opt.nameBn).trim() : null,
        kind: opt.kind || "text",
        sortOrder: i,
        values,
      };
    })
    .filter((opt) => opt.nameEn && opt.values.length);
}

export function toVariantsPayload(variants, urlToId) {
  return (variants || []).map((v, i) => {
    const id = typeof v.id === "string" && /^[A-Za-z0-9]{8}$/.test(v.id) ? v.id : undefined;
    return {
      ...(id ? { id } : {}),
      sku: v.sku ? String(v.sku) : null,
      nameEn: v.nameEn || "",
      nameBn: v.nameBn || v.nameEn || "",
      attributes: v.attributes || {},
      priceOverride: v.priceOverride === "" || v.priceOverride == null ? null : Number(v.priceOverride),
      compareAtPrice: v.compareAtPrice === "" || v.compareAtPrice == null ? null : Number(v.compareAtPrice),
      optionValueIds: v.optionValueIds || [],
      assetIds: (v.assetIds || []).map((assetId) => mapAssetId(assetId, urlToId)).filter((assetId) => assetId != null),
      stock: Number(v.stock) || 0,
      weight: v.weight != null && v.weight !== "" ? Number(v.weight) : null,
      isActive: v.isActive !== false,
      sortOrder: i,
    };
  });
}

function filledGroups(options) {
  return (options || [])
    .map((opt) => ({
      ...opt,
      values: (opt.values || []).filter((v) => String(v.valueEn || "").trim()),
    }))
    .filter((opt) => String(opt.nameEn || "").trim() && opt.values.length);
}

function buildCombos(options) {
  const groups = filledGroups(options);
  if (!groups.length) return { combos: [], error: null };
  let combos = [[]];
  for (const group of groups) {
    const next = [];
    for (const row of combos) {
      for (const value of group.values) next.push([...row, { option: group, value }]);
    }
    combos = next;
    if (combos.length > MAX_COMBOS) {
      return { combos: [], error: `Too many combinations (max ${MAX_COMBOS}). Remove some values.` };
    }
  }
  return { combos, error: null };
}

function rowKey(variant) {
  const ids = variant.optionValueIds || [];
  if (ids.length) return ids.join("|");
  return variant.id || variant.nameEn || "";
}

function slugBit(value) {
  return String(value || "").trim().replace(/\s+/g, "").slice(0, 24);
}

export default function OptionsVariantsEditor({
  assets = [],
  options = [],
  variants = [],
  onChange,
  basePrice = "",
  baseCompareAt = "",
  baseSku = "",
  baseStock = "",
}) {
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [bulk, setBulk] = useState({ price: "", compareAt: "", stock: "", sku: "", active: "" });

  const emit = (nextOptions, nextVariants) => {
    onChange?.({ options: nextOptions, variants: nextVariants });
  };

  const comboInfo = useMemo(() => buildCombos(options), [options]);
  const stale = useMemo(() => {
    if (!comboInfo.combos.length && !variants.length) return false;
    const expected = new Set(comboInfo.combos.map((row) => row.map((cell) => cell.value.id).join("|")));
    const current = new Set(variants.map((v) => (v.optionValueIds || []).join("|")));
    if (expected.size !== current.size) return true;
    for (const key of expected) if (!current.has(key)) return true;
    return false;
  }, [comboInfo.combos, variants]);

  const updateOption = (id, patch) => {
    emit(options.map((opt) => (opt.id === id ? { ...opt, ...patch } : opt)), variants);
  };

  const updateValue = (optionId, valueId, patch) => {
    emit(
      options.map((opt) => (
        opt.id !== optionId
          ? opt
          : { ...opt, values: opt.values.map((val) => (val.id === valueId ? { ...val, ...patch } : val)) }
      )),
      variants,
    );
  };

  const addOption = (preset) => {
    emit(
      [
        ...options,
        {
          id: newLocalId("po_"),
          nameEn: preset.nameEn,
          nameBn: preset.nameBn,
          kind: preset.kind,
          values: [blankValue()],
        },
      ],
      variants,
    );
  };

  const moveOption = (index, dir) => {
    const next = [...options];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(j, 0, row);
    emit(next, variants);
  };

  const removeOption = (id) => {
    emit(options.filter((opt) => opt.id !== id), variants);
  };

  const addValue = (optionId) => {
    emit(
      options.map((opt) => (opt.id === optionId ? { ...opt, values: [...opt.values, blankValue()] } : opt)),
      variants,
    );
  };

  const moveValue = (optionId, index, dir) => {
    emit(
      options.map((opt) => {
        if (opt.id !== optionId) return opt;
        const values = [...opt.values];
        const j = index + dir;
        if (j < 0 || j >= values.length) return opt;
        const [row] = values.splice(index, 1);
        values.splice(j, 0, row);
        return { ...opt, values };
      }),
      variants,
    );
  };

  const removeValue = (optionId, valueId) => {
    emit(
      options.map((opt) => (
        opt.id === optionId ? { ...opt, values: opt.values.filter((val) => val.id !== valueId) } : opt
      )),
      variants,
    );
  };

  const generate = () => {
    const { combos, error } = buildCombos(options);
    if (error) {
      setNotice(error);
      return;
    }
    if (!combos.length) {
      setNotice("Add an option name and at least one value, then generate.");
      return;
    }
    const prev = new Map(variants.map((v) => [rowKey(v), v]));
    const skuBase = String(baseSku || "SKU").trim() || "SKU";
    const nextVariants = combos.map((combo, i) => {
      const ids = combo.map((cell) => cell.value.id);
      const key = ids.join("|");
      const existing = prev.get(key);
      const nameEn = combo.map((cell) => cell.value.valueEn).join(" / ");
      const nameBn = combo.map((cell) => cell.value.valueBn || cell.value.valueEn).join(" / ");
      const attributes = {};
      const assetIds = [];
      for (const cell of combo) {
        attributes[cell.option.nameEn] = cell.value.valueEn;
        if (cell.option.kind === "color" && cell.value.hex) attributes._hex = cell.value.hex;
        for (const assetId of cell.value.assetIds || []) {
          if (!assetIds.some((id) => String(id) === String(assetId))) assetIds.push(assetId);
        }
      }
      const suffix = combo.map((cell) => slugBit(cell.value.valueEn)).filter(Boolean).join("-");
      if (existing) {
        return {
          ...existing,
          optionValueIds: ids,
          nameEn,
          nameBn,
          attributes,
          assetIds: existing.assetIds?.length ? existing.assetIds : assetIds,
          sortOrder: i,
        };
      }
      return {
        sku: `${skuBase}-${suffix || i + 1}`.slice(0, 100),
        nameEn,
        nameBn,
        attributes,
        priceOverride: basePrice === 0 ? "0" : (basePrice ?? ""),
        compareAtPrice: baseCompareAt === 0 ? "0" : (baseCompareAt ?? ""),
        optionValueIds: ids,
        assetIds,
        stock: baseStock === 0 ? 0 : (baseStock === "" || baseStock == null ? 0 : baseStock),
        isActive: true,
        sortOrder: i,
      };
    });
    setSelected(new Set());
    emit(options, nextVariants);
    setNotice(`Generated ${nextVariants.length} variant${nextVariants.length === 1 ? "" : "s"}.`);
  };

  const updateVariant = (key, patch) => {
    emit(options, variants.map((v) => (rowKey(v) === key ? { ...v, ...patch } : v)));
  };

  const removeVariant = (key) => {
    emit(options, variants.filter((v) => rowKey(v) !== key));
  };

  const toggleSelected = (key) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const applyBulk = (mode) => {
    const keys = mode === "all" ? variants.map(rowKey) : [...selected];
    if (!keys.length) {
      setNotice(mode === "selected" ? "Select at least one variant." : "Generate variants first.");
      return;
    }
    let n = 0;
    const next = variants.map((v) => {
      if (!keys.includes(rowKey(v))) return v;
      const patch = { ...v };
      if (bulk.price !== "") patch.priceOverride = bulk.price;
      if (bulk.compareAt !== "") patch.compareAtPrice = bulk.compareAt;
      if (bulk.stock !== "") patch.stock = bulk.stock;
      if (bulk.sku !== "") {
        n += 1;
        patch.sku = keys.length > 1 ? `${bulk.sku}-${n}` : bulk.sku;
      }
      if (bulk.active === "yes") patch.isActive = true;
      if (bulk.active === "no") patch.isActive = false;
      return patch;
    });
    emit(options, next);
    setNotice(`Updated ${keys.length} variant${keys.length === 1 ? "" : "s"}.`);
  };

  const takenNames = new Set(options.map((opt) => String(opt.nameEn || "").trim().toLowerCase()).filter(Boolean));
  const allKeys = variants.map(rowKey);
  const allSelected = allKeys.length > 0 && allKeys.every((key) => selected.has(key));

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs font-bold text-crm-text-dim uppercase tracking-wider">Option groups</p>
        <div className="flex flex-wrap gap-2">
          {OPTION_PRESETS.map((preset) => {
            const used = preset.key !== "custom" && takenNames.has(preset.nameEn.toLowerCase());
            return (
              <button
                key={preset.key}
                type="button"
                disabled={used}
                onClick={() => addOption(preset)}
                className="inline-flex items-center gap-1 rounded-full border border-crm-border px-3 py-1 text-xs font-semibold text-crm-text hover:border-crm-primary hover:text-crm-primary disabled:opacity-40"
              >
                <FiPlus size={12} />
                {preset.nameEn || "Custom"}
              </button>
            );
          })}
        </div>
      </div>

      {options.length === 0 && (
        <p className="text-xs text-crm-text-muted">
          Add Color, Size, Design, Style, Material, Pack, or a custom group. Each value can be English and Bangla.
        </p>
      )}

      {options.map((opt, optIndex) => (
        <div key={opt.id} className="space-y-3 rounded-xl border border-crm-border bg-crm-bg-alt/40 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[140px] flex-1 space-y-1">
              <span className="text-[10px] font-bold uppercase text-crm-text-dim">Name (EN)</span>
              <input
                className="crm-input"
                value={opt.nameEn}
                onChange={(e) => updateOption(opt.id, { nameEn: e.target.value })}
                placeholder="Color"
              />
            </label>
            <label className="min-w-[140px] flex-1 space-y-1">
              <span className="text-[10px] font-bold uppercase text-crm-text-dim">Name (BN)</span>
              <input
                className="crm-input"
                value={opt.nameBn}
                onChange={(e) => updateOption(opt.id, { nameBn: e.target.value })}
                placeholder="কালার"
              />
            </label>
            <label className="w-36 space-y-1">
              <span className="text-[10px] font-bold uppercase text-crm-text-dim">Kind</span>
              <select
                className="crm-input"
                value={opt.kind}
                onChange={(e) => updateOption(opt.id, { kind: e.target.value })}
              >
                <option value="color">Color</option>
                <option value="text">Text</option>
                <option value="image">Image</option>
              </select>
            </label>
            <div className="flex gap-1 pb-0.5">
              <button type="button" className="rounded border border-crm-border p-2 text-crm-text-dim hover:text-crm-text" onClick={() => moveOption(optIndex, -1)} title="Move up">
                <FiArrowUp size={14} />
              </button>
              <button type="button" className="rounded border border-crm-border p-2 text-crm-text-dim hover:text-crm-text" onClick={() => moveOption(optIndex, 1)} title="Move down">
                <FiArrowDown size={14} />
              </button>
              <button type="button" className="rounded border border-crm-border p-2 text-crm-danger" onClick={() => removeOption(opt.id)} title="Remove option">
                <FiTrash2 size={14} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {opt.values.map((val, valIndex) => (
              <div key={val.id} className="rounded-lg border border-crm-border bg-crm-bg-card p-2 space-y-2">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[120px] flex-1 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-crm-text-dim">Value (EN)</span>
                    <input
                      className="crm-input"
                      value={val.valueEn}
                      onChange={(e) => updateValue(opt.id, val.id, { valueEn: e.target.value })}
                      placeholder={opt.kind === "color" ? "Red" : "Value"}
                    />
                  </label>
                  <label className="min-w-[120px] flex-1 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-crm-text-dim">Value (BN)</span>
                    <input
                      className="crm-input"
                      value={val.valueBn}
                      onChange={(e) => updateValue(opt.id, val.id, { valueBn: e.target.value })}
                      placeholder="লাল"
                    />
                  </label>
                  {opt.kind === "color" && (
                    <label className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-crm-text-dim">Hex</span>
                      <span className="flex items-center gap-1">
                        <input
                          type="color"
                          value={/^#[0-9A-Fa-f]{6}$/.test(val.hex || "") ? val.hex : "#0B6BF5"}
                          onChange={(e) => updateValue(opt.id, val.id, { hex: e.target.value })}
                          className="h-9 w-9 cursor-pointer rounded border border-crm-border bg-transparent"
                        />
                        <input
                          className="crm-input w-24 font-mono"
                          value={val.hex || ""}
                          onChange={(e) => updateValue(opt.id, val.id, { hex: e.target.value })}
                          placeholder="#0B6BF5"
                        />
                      </span>
                    </label>
                  )}
                  <div className="flex gap-1 pb-0.5">
                    <button type="button" className="rounded border border-crm-border p-2 text-crm-text-dim" onClick={() => moveValue(opt.id, valIndex, -1)}>
                      <FiArrowUp size={12} />
                    </button>
                    <button type="button" className="rounded border border-crm-border p-2 text-crm-text-dim" onClick={() => moveValue(opt.id, valIndex, 1)}>
                      <FiArrowDown size={12} />
                    </button>
                    <button type="button" className="rounded border border-crm-border p-2 text-crm-danger" onClick={() => removeValue(opt.id, val.id)}>
                      <FiTrash2 size={12} />
                    </button>
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase text-crm-text-dim">Photos for this value</p>
                  <OptionMediaPicker
                    assets={assets}
                    value={val.assetIds || []}
                    onChange={(assetIds) => updateValue(opt.id, val.id, { assetIds })}
                  />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addValue(opt.id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-crm-primary"
            >
              <FiPlus size={12} /> Add value
            </button>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={generate}
          className="rounded-lg bg-crm-primary px-3 py-2 text-xs font-bold text-white"
        >
          Generate variant matrix
        </button>
        <span className="text-xs text-crm-text-muted">
          {comboInfo.error || (comboInfo.combos.length ? `${comboInfo.combos.length} combination${comboInfo.combos.length === 1 ? "" : "s"}` : "No combinations yet")}
          {stale && comboInfo.combos.length ? " · matrix is out of date" : ""}
        </span>
      </div>
      {notice && <p className="text-xs text-crm-primary">{notice}</p>}

      {variants.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            <input className="crm-input" placeholder="Price" value={bulk.price} onChange={(e) => setBulk((b) => ({ ...b, price: e.target.value }))} />
            <input className="crm-input" placeholder="Compare-at" value={bulk.compareAt} onChange={(e) => setBulk((b) => ({ ...b, compareAt: e.target.value }))} />
            <input className="crm-input" placeholder="Stock" value={bulk.stock} onChange={(e) => setBulk((b) => ({ ...b, stock: e.target.value }))} />
            <input className="crm-input" placeholder="SKU prefix" value={bulk.sku} onChange={(e) => setBulk((b) => ({ ...b, sku: e.target.value }))} />
            <select className="crm-input" value={bulk.active} onChange={(e) => setBulk((b) => ({ ...b, active: e.target.value }))}>
              <option value="">Active unchanged</option>
              <option value="yes">Set active</option>
              <option value="no">Set inactive</option>
            </select>
            <div className="flex gap-1">
              <button type="button" onClick={() => applyBulk("selected")} className="flex-1 rounded-lg border border-crm-border px-2 text-[11px] font-bold">
                Selected
              </button>
              <button type="button" onClick={() => applyBulk("all")} className="flex-1 rounded-lg border border-crm-primary px-2 text-[11px] font-bold text-crm-primary">
                All
              </button>
            </div>
          </div>
          <p className="text-[11px] text-crm-text-muted">Blank bulk fields are left unchanged. A SKU prefix becomes prefix-1, prefix-2 when applied to more than one row.</p>

          <div className="overflow-x-auto rounded-xl border border-crm-border">
            <table className="w-full min-w-[860px] text-xs">
              <thead className="bg-crm-bg-alt text-left text-[10px] uppercase tracking-wider text-crm-text-dim">
                <tr>
                  <th className="p-2">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => {
                        setSelected(allSelected ? new Set() : new Set(allKeys));
                      }}
                    />
                  </th>
                  <th className="p-2">Variant</th>
                  <th className="p-2">Price</th>
                  <th className="p-2">Compare-at</th>
                  <th className="p-2">Stock</th>
                  <th className="p-2">SKU</th>
                  <th className="p-2">Active</th>
                  <th className="p-2">Photos</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {variants.map((variant) => {
                  const key = rowKey(variant);
                  return (
                    <tr key={key} className="border-t border-crm-border align-top">
                      <td className="p-2">
                        <input type="checkbox" checked={selected.has(key)} onChange={() => toggleSelected(key)} />
                      </td>
                      <td className="p-2 font-medium text-crm-text-bright">{variant.nameEn || "—"}</td>
                      <td className="p-2">
                        <input className="crm-input w-24" type="number" min="0" step="0.01" value={variant.priceOverride} onChange={(e) => updateVariant(key, { priceOverride: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <input className="crm-input w-24" type="number" min="0" step="0.01" value={variant.compareAtPrice} onChange={(e) => updateVariant(key, { compareAtPrice: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <input className="crm-input w-20" type="number" min="0" value={variant.stock} onChange={(e) => updateVariant(key, { stock: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <input className="crm-input w-36" value={variant.sku} onChange={(e) => updateVariant(key, { sku: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <input type="checkbox" checked={variant.isActive !== false} onChange={(e) => updateVariant(key, { isActive: e.target.checked })} />
                      </td>
                      <td className="p-2 min-w-[180px]">
                        <OptionMediaPicker
                          assets={assets}
                          value={variant.assetIds || []}
                          onChange={(assetIds) => updateVariant(key, { assetIds })}
                          emptyLabel="No product photos yet."
                        />
                      </td>
                      <td className="p-2">
                        <button type="button" className="text-crm-danger" onClick={() => removeVariant(key)} title="Remove variant">
                          <FiTrash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
