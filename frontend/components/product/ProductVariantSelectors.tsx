'use client';

import type { ProductImage, ProductVariant } from '@/types';
import {
  isOptionValueAvailable,
  type OptionSelection,
  type StoreOption,
} from '@/lib/variants';
import { getMediaUrl } from '@/lib/mediaUrl';
import { cn } from '@/lib/utils';

interface Props {
  options: StoreOption[];
  variants: ProductVariant[];
  images?: ProductImage[];
  selection: OptionSelection;
  onSelect: (optionId: string, valueId: string | null) => void;
  onReset: () => void;
  resetLabel?: string;
}

function thumbFor(assetIds: string[], images: ProductImage[]): string {
  for (const id of assetIds) {
    const img = images.find((item) => String(item.id) === id || item.url === id);
    if (img?.url && img.mediaType !== 'video') return getMediaUrl(img.url);
  }
  return '';
}

export default function ProductVariantSelectors({
  options,
  variants,
  images = [],
  selection,
  onSelect,
  onReset,
  resetLabel = 'Reset',
}: Props) {
  const visible = options.filter((opt) => opt.values.length > 0);
  if (!visible.length) return null;

  const anySelected = visible.some((opt) => selection[opt.id]);

  return (
    <div className="space-y-4">
      {visible.map((opt) => (
        <div key={opt.id}>
          <p className="mb-2 text-sm font-medium text-foreground">{opt.name || opt.nameEn}</p>
          {opt.kind === 'color' ? (
            <div className="flex flex-wrap gap-3">
              {opt.values.map((value) => {
                const selected = selection[opt.id] === value.id;
                const available = isOptionValueAvailable(variants, options, selection, opt.id, value.id);
                const hex = value.hex || '#d4d4d8';
                return (
                  <button
                    key={value.id}
                    type="button"
                    disabled={!available}
                    aria-pressed={selected}
                    title={available ? value.label : `${value.label} — unavailable`}
                    onClick={() => {
                      if (!available) return;
                      onSelect(opt.id, selected ? null : value.id);
                    }}
                    className={cn(
                      'flex w-14 flex-col items-center gap-1 disabled:cursor-not-allowed',
                      !available && 'opacity-40',
                    )}
                  >
                    <span
                      className={cn(
                        'h-10 w-10 rounded-full border-2 border-white transition',
                        selected && 'scale-110',
                        !available && 'grayscale',
                      )}
                      style={{
                        backgroundColor: hex,
                        boxShadow: selected
                          ? `0 0 0 2px #0B6BF5, 0 0 16px 4px ${hex}`
                          : `0 0 10px 2px ${hex}`,
                      }}
                    />
                    <span className="max-w-[3.5rem] truncate text-[11px] font-medium text-foreground">
                      {value.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {opt.values.map((value) => {
                const selected = selection[opt.id] === value.id;
                const available = isOptionValueAvailable(variants, options, selection, opt.id, value.id);
                const thumb = opt.kind === 'image' ? thumbFor(value.assetIds, images) : '';
                return (
                  <button
                    key={value.id}
                    type="button"
                    disabled={!available}
                    aria-pressed={selected}
                    title={available ? value.label : `${value.label} — unavailable`}
                    onClick={() => {
                      if (!available) return;
                      onSelect(opt.id, selected ? null : value.id);
                    }}
                    className={cn(
                      'inline-flex min-h-[40px] items-center gap-2 rounded-full border bg-white px-3.5 py-1.5 text-sm font-medium text-neutral-900 shadow-sm transition',
                      selected ? 'border-primary ring-2 ring-primary/35' : 'border-neutral-200 hover:border-neutral-400',
                      !available && 'cursor-not-allowed line-through opacity-40',
                    )}
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt="" className="h-6 w-6 rounded-full object-cover" />
                    ) : null}
                    {value.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}

      {anySelected && (
        <button
          type="button"
          onClick={onReset}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {resetLabel}
        </button>
      )}
    </div>
  );
}
