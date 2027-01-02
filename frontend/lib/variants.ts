import type { ProductImage, ProductVariant } from '@/types';

/** Blooming Buy logo blue / orange for non-color option chips */
export const OB_OPTION_BLUE = '#0B6BF5';
export const OB_OPTION_ORANGE = '#F97316';

export type OptionKind = 'color' | 'text' | 'image';

export interface StoreOptionValue {
  id: string;
  valueEn: string;
  valueBn?: string | null;
  label: string;
  hex: string | null;
  assetIds: string[];
  sortOrder: number;
}

export interface StoreOption {
  id: string;
  nameEn: string;
  nameBn?: string | null;
  name: string;
  kind: OptionKind;
  sortOrder: number;
  values: StoreOptionValue[];
}

export type OptionSelection = Record<string, string | null>;

const COLOR_NAMES = ['color', 'colour', 'কালার', 'shade', 'শতাদ'];
const SIZE_NAMES = ['size', 'সাইজ'];
const STYLE_NAMES = ['style', 'স্টাইল', 'finish', 'type', 'option'];

export function slugColorKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '-');
}

function findAttrKey(attrs: Record<string, string>, names: string[]): string | null {
  const keys = Object.keys(attrs).filter((k) => !k.startsWith('_'));
  for (const n of names) {
    if (!n) continue;
    const hit = keys.find((k) => k.toLowerCase() === n.toLowerCase());
    if (hit) return hit;
  }
  return null;
}

export function getVariantAxes(attrs: Record<string, string>) {
  const colorKey = findAttrKey(attrs, COLOR_NAMES);
  const sizeKey = findAttrKey(attrs, SIZE_NAMES);
  const styleKey = findAttrKey(attrs, STYLE_NAMES);
  return {
    color: colorKey ? attrs[colorKey] : null,
    size: sizeKey ? attrs[sizeKey] : null,
    style: styleKey ? attrs[styleKey] : null,
    hex: attrs._hex || attrs._colorHex || null,
    mediaUrl: attrs._mediaUrl || null,
  };
}

/** @deprecated prefer getVariantAxes */
export function getColorAndSize(attrs: Record<string, string>) {
  const { color, size } = getVariantAxes(attrs);
  return { color, size };
}

export function idList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v)).filter(Boolean);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.map((v) => String(v)).filter(Boolean);
    } catch {
      return [raw];
    }
  }
  return [];
}

function asKind(raw: unknown): OptionKind {
  const k = String(raw || 'text').toLowerCase();
  if (k === 'color' || k === 'image') return k;
  return 'text';
}

function loc(locale: string, en?: string | null, bn?: string | null, fallback = ''): string {
  if (locale === 'bn') return (bn || en || fallback).trim();
  return (en || bn || fallback).trim();
}

function normalizeApiOptions(raw: unknown, locale: string): StoreOption[] {
  if (!Array.isArray(raw)) return [];
  const options: StoreOption[] = [];
  raw.forEach((opt, i) => {
    if (!opt || typeof opt !== 'object') return;
    const o = opt as Record<string, unknown>;
    const valuesRaw = Array.isArray(o.values) ? o.values : [];
    const values: StoreOptionValue[] = [];
    valuesRaw.forEach((val, j) => {
      if (!val || typeof val !== 'object') return;
      const v = val as Record<string, unknown>;
      const valueEn = String(v.valueEn ?? v.value_en ?? '').trim();
      const valueBnRaw = v.valueBn ?? v.value_bn;
      const valueBn = valueBnRaw != null && String(valueBnRaw).trim() ? String(valueBnRaw) : null;
      const label = loc(locale, valueEn, valueBn, valueEn);
      if (!label) return;
      values.push({
        id: String(v.id ?? `ov_${i}_${j}`),
        valueEn: valueEn || label,
        valueBn,
        label,
        hex: v.hex != null && String(v.hex).trim() ? String(v.hex) : null,
        assetIds: idList(v.assetIds ?? v.asset_ids),
        sortOrder: Number(v.sortOrder ?? v.sort_order ?? j),
      });
    });
    values.sort((a, b) => a.sortOrder - b.sortOrder);
    const nameEn = String(o.nameEn ?? o.name_en ?? o.name ?? '').trim();
    const nameBnRaw = o.nameBn ?? o.name_bn;
    const nameBn = nameBnRaw != null && String(nameBnRaw).trim() ? String(nameBnRaw) : null;
    if (!nameEn || !values.length) return;
    options.push({
      id: String(o.id ?? `po_${i}`),
      nameEn,
      nameBn,
      name: loc(locale, nameEn, nameBn, nameEn),
      kind: asKind(o.kind),
      sortOrder: Number(o.sortOrder ?? o.sort_order ?? i),
      values,
    });
  });
  return options.sort((a, b) => a.sortOrder - b.sortOrder);
}

function axisOf(key: string): { id: string; nameEn: string; kind: OptionKind } | null {
  const lower = key.toLowerCase();
  if (COLOR_NAMES.some((n) => n.toLowerCase() === lower)) return { id: 'color', nameEn: 'Color', kind: 'color' };
  if (SIZE_NAMES.some((n) => n.toLowerCase() === lower)) return { id: 'size', nameEn: 'Size', kind: 'text' };
  if (STYLE_NAMES.some((n) => n.toLowerCase() === lower)) return { id: 'style', nameEn: 'Style', kind: 'text' };
  return null;
}

/** Legacy products stored Color/Size/Style (and any other keys) on variant.attributes. */
function legacyOptionsFromVariants(variants: ProductVariant[], locale: string): StoreOption[] {
  type Bucket = { id: string; nameEn: string; kind: OptionKind; values: Map<string, StoreOptionValue> };
  const buckets: Bucket[] = [];
  const byId = new Map<string, Bucket>();

  const ensure = (id: string, nameEn: string, kind: OptionKind) => {
    let bucket = byId.get(id);
    if (!bucket) {
      bucket = { id, nameEn, kind, values: new Map() };
      byId.set(id, bucket);
      buckets.push(bucket);
    }
    return bucket;
  };

  for (const variant of variants) {
    const attrs = variant.attributes || {};
    const axes = getVariantAxes(attrs);
    const seen = new Set<string>();
    for (const key of Object.keys(attrs)) {
      if (key.startsWith('_')) continue;
      const spec = axisOf(key);
      const bucketId = spec?.id ?? `attr:${key}`;
      if (seen.has(bucketId)) continue;
      seen.add(bucketId);
      const raw = String(attrs[key] ?? '').trim();
      if (!raw) continue;
      const bucket = ensure(bucketId, spec?.nameEn ?? key, spec?.kind ?? 'text');
      const id = bucket.kind === 'color' ? slugColorKey(raw) : raw;
      const prev = bucket.values.get(id);
      bucket.values.set(id, {
        id,
        valueEn: prev?.valueEn || raw,
        valueBn: null,
        label: prev?.label || raw,
        hex: bucket.kind === 'color' ? axes.hex || prev?.hex || null : null,
        assetIds: prev?.assetIds || [],
        sortOrder: prev?.sortOrder ?? bucket.values.size,
      });
    }
  }

  const rank = (id: string) => (id === 'color' ? 0 : id === 'size' ? 1 : id === 'style' ? 2 : 3);
  buckets.sort((a, b) => rank(a.id) - rank(b.id) || 0);

  return buckets
    .filter((b) => b.values.size > 0)
    .map((b, i) => ({
      id: b.id,
      nameEn: b.nameEn,
      nameBn: null,
      name: loc(locale, b.nameEn, null, b.nameEn),
      kind: b.kind,
      sortOrder: i,
      values: [...b.values.values()],
    }));
}

/** Prefer product.options. Fall back to attribute parsing when options were never saved. */
export function resolveProductOptions(
  product: { options?: unknown; variants?: ProductVariant[] } | null | undefined,
  locale = 'en',
): StoreOption[] {
  const fromApi = normalizeApiOptions(product?.options, locale);
  if (fromApi.length) return fromApi;
  return legacyOptionsFromVariants(product?.variants ?? [], locale);
}

export function emptySelection(options: StoreOption[]): OptionSelection {
  const sel: OptionSelection = {};
  for (const opt of options) sel[opt.id] = null;
  return sel;
}

function variantUsesOptionIds(variant: ProductVariant, options: StoreOption[]): boolean {
  const ids = idList(variant.optionValueIds);
  if (!ids.length) return false;
  const known = new Set(options.flatMap((o) => o.values.map((v) => v.id)));
  return ids.some((id) => known.has(id));
}

export function variantMatchesSelection(
  variant: ProductVariant,
  options: StoreOption[],
  selection: OptionSelection,
  partial = true,
): boolean {
  if (!partial && options.some((o) => o.values.length > 0 && !selection[o.id])) return false;
  const selected = options.filter((o) => selection[o.id]);
  if (!selected.length) return partial;

  if (variantUsesOptionIds(variant, options)) {
    const ids = new Set(idList(variant.optionValueIds));
    return selected.every((opt) => ids.has(String(selection[opt.id])));
  }

  const attrs = variant.attributes || {};
  return selected.every((opt) => {
    const sel = String(selection[opt.id]);
    const value = opt.values.find((v) => v.id === sel);
    if (opt.id === 'color') {
      const color = getVariantAxes(attrs).color;
      return color != null && slugColorKey(color) === sel;
    }
    if (opt.id === 'size') return getVariantAxes(attrs).size === sel;
    if (opt.id === 'style') return getVariantAxes(attrs).style === sel;
    const key = findAttrKey(attrs, [opt.nameEn, opt.name, opt.id]);
    if (!key) return false;
    const raw = attrs[key];
    if (raw === sel || raw === value?.valueEn || raw === value?.label) return true;
    return slugColorKey(raw) === slugColorKey(value?.valueEn || value?.label || sel);
  });
}

/** A combo is unavailable when no active variant covers the other picks plus this value. */
export function isOptionValueAvailable(
  variants: ProductVariant[],
  options: StoreOption[],
  selection: OptionSelection,
  optionId: string,
  valueId: string,
): boolean {
  if (!variants.length) return true;
  const trial: OptionSelection = { ...selection, [optionId]: valueId };
  return variants.some((v) => variantMatchesSelection(v, options, trial, true));
}

export function pickVariantBySelection(
  variants: ProductVariant[],
  options: StoreOption[],
  selection: OptionSelection,
): ProductVariant | null {
  if (!variants.length) return null;
  if (!options.length) return variants.length === 1 ? variants[0] : null;
  if (options.some((o) => o.values.length > 0 && !selection[o.id])) return null;
  return variants.find((v) => variantMatchesSelection(v, options, selection, false)) ?? null;
}

export function uniqueVariantOptions(variants: ProductVariant[]) {
  const colors = new Map<string, { slug: string; label: string; hex: string | null }>();
  const sizes = new Map<string, string>();
  const styles = new Map<string, string>();
  for (const v of variants) {
    const { color, size, style, hex } = getVariantAxes(v.attributes || {});
    if (color) {
      const slug = slugColorKey(color);
      const prev = colors.get(slug);
      colors.set(slug, { slug, label: color, hex: hex || prev?.hex || null });
    }
    if (size) sizes.set(size, size);
    if (style) styles.set(style, style);
  }
  return {
    colors: [...colors.values()],
    sizes: [...sizes.values()],
    styles: [...styles.values()],
  };
}

export function pickVariant(
  variants: ProductVariant[],
  selectedColorSlug: string | null,
  selectedSize: string | null,
  selectedStyle: string | null = null
): ProductVariant | null {
  if (!variants.length) return null;
  if (variants.length === 1) return variants[0];

  const opts = uniqueVariantOptions(variants);
  if (opts.colors.length && !selectedColorSlug) return null;
  if (opts.sizes.length && !selectedSize) return null;
  if (opts.styles.length && !selectedStyle) return null;

  const match = variants.find((v) => {
    const { color, size, style } = getVariantAxes(v.attributes || {});
    const cSlug = color ? slugColorKey(color) : null;
    const colorOk = !opts.colors.length || (cSlug != null && cSlug === selectedColorSlug);
    const sizeOk = !opts.sizes.length || (size != null && size === selectedSize);
    const styleOk = !opts.styles.length || (style != null && style === selectedStyle);
    return colorOk && sizeOk && styleOk;
  });
  return match ?? null;
}

export function filterImagesByOptionKey(
  images: ProductImage[],
  optionSlug: string | null
): ProductImage[] {
  if (!optionSlug) return images;
  const keyed = images.filter((i) => i.colorKey && slugColorKey(i.colorKey) === optionSlug);
  if (keyed.length) return keyed;
  return images.filter((i) => !i.colorKey);
}

/** @deprecated prefer filterImagesByOptionKey */
export function filterImagesByColor(images: ProductImage[], colorSlug: string | null): ProductImage[] {
  return filterImagesByOptionKey(images, colorSlug);
}

function orderImagesByAssetIds(images: ProductImage[], assetIds: string[]): ProductImage[] {
  if (!assetIds.length) return [];
  const byId = new Map(images.map((img) => [String(img.id), img]));
  const byUrl = new Map(images.map((img) => [img.url, img]));
  const ordered: ProductImage[] = [];
  const seen = new Set<string>();
  for (const id of assetIds) {
    const img = byId.get(id) || byUrl.get(id);
    if (!img || seen.has(String(img.id))) continue;
    seen.add(String(img.id));
    ordered.push(img);
  }
  return ordered;
}

/** Variant assetIds win. Otherwise concatenate assetIds from the values picked so far. */
export function imagesForSelection(
  images: ProductImage[],
  options: StoreOption[],
  selection: OptionSelection,
  variant: ProductVariant | null,
): ProductImage[] {
  if (!images.length) return [];
  let ids = idList(variant?.assetIds);
  if (!ids.length) {
    ids = [];
    for (const opt of options) {
      const sel = selection[opt.id];
      if (!sel) continue;
      const value = opt.values.find((v) => v.id === sel);
      if (value) ids.push(...value.assetIds);
    }
  }
  const byAssets = orderImagesByAssetIds(images, ids);
  if (byAssets.length) return byAssets;

  const colorOpt = options.find((o) => o.kind === 'color' || o.id === 'color');
  const sel = colorOpt ? selection[colorOpt.id] : null;
  if (sel) {
    const value = colorOpt?.values.find((v) => v.id === sel);
    const slug = slugColorKey(value?.valueEn || value?.label || sel);
    const byColor = filterImagesByOptionKey(images, slug);
    if (byColor.some((i) => i.colorKey)) return byColor;
  }
  return images;
}

/** True when the shopper must pick an option before add-to-cart. */
export function requiresVariantSelection(variants: ProductVariant[], _options?: StoreOption[]): boolean {
  return variants.length > 1;
}

/** Human-readable chosen options for cart / checkout / guest lines. */
export function formatVariantLabel(
  attrs: Record<string, string> | null | undefined,
  fallbackName?: string | null,
  options?: StoreOption[],
): string | null {
  const record = attrs || {};
  if (options?.length) {
    const parts: string[] = [];
    for (const opt of options) {
      const key = findAttrKey(record, [opt.nameEn, opt.name, opt.id]);
      const raw = key ? record[key] : '';
      if (raw) parts.push(`${opt.name || opt.nameEn}: ${raw}`);
    }
    if (parts.length) return parts.join(' · ');
  }
  const axes = getVariantAxes(record);
  const parts: string[] = [];
  if (axes.color) parts.push(`Color: ${axes.color}`);
  if (axes.size) parts.push(`Size: ${axes.size}`);
  if (axes.style) parts.push(`Style: ${axes.style}`);
  if (parts.length) return parts.join(' · ');
  const extras = Object.keys(record).filter((k) => !k.startsWith('_'));
  if (!options?.length && extras.length) {
    const known = new Set([...COLOR_NAMES, ...SIZE_NAMES, ...STYLE_NAMES].map((n) => n.toLowerCase()));
    const more = extras.filter((k) => !known.has(k.toLowerCase()) && record[k]);
    if (more.length) return more.map((k) => `${k}: ${record[k]}`).join(' · ');
  }
  const name = fallbackName?.trim();
  return name || null;
}

export function formatVariantChoice(
  variant: ProductVariant | null | undefined,
  options: StoreOption[],
  fallbackName?: string | null,
): string | null {
  if (!variant) return null;
  const ids = idList(variant.optionValueIds);
  if (options.length && ids.length) {
    const parts: string[] = [];
    for (const opt of options) {
      const value = opt.values.find((v) => ids.includes(v.id));
      if (!value) continue;
      parts.push(`${opt.name || opt.nameEn}: ${value.label || value.valueEn}`);
    }
    if (parts.length) return parts.join(' · ');
  }
  return formatVariantLabel(variant.attributes, variant.name || fallbackName, options);
}

export function brandOptionAccent(index: number): string {
  return index % 2 === 0 ? OB_OPTION_BLUE : OB_OPTION_ORANGE;
}
