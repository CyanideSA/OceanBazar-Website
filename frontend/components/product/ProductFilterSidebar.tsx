'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useLocale } from 'next-intl';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import { ChevronDown, ChevronRight, Star, X, Tag, Layers, Sparkles, Coins } from 'lucide-react';

export interface FilterCategory {
  id: string;
  name: string;
  nameEn: string;
  nameBn: string;
  slug: string;
  icon: string | null;
  children?: FilterCategory[];
  parentId?: string | null;
}

export interface FilterBrand {
  id: string;
  name: string;
  nameEn: string;
  nameBn: string;
  slug: string;
  logoUrl: string | null;
  productCount: number;
}

export interface RatingBucket {
  minRating: number;
  count: number;
}

export interface FilterCollection {
  key: string;
  labelEn: string;
  labelBn: string;
}

export interface FiltersData {
  categories: FilterCategory[];
  brands: FilterBrand[];
  priceRange: { min: number; max: number };
  ratingBuckets: RatingBucket[];
  collections: FilterCollection[];
}

export interface ActiveFilters {
  category: string;
  brands: string[];
  minPrice: number | null;
  maxPrice: number | null;
  rating: number | null;
  collection: string;
}

interface Props {
  filters: FiltersData | null;
  active: ActiveFilters;
  onChange: (next: Partial<ActiveFilters>) => void;
}

function Stars({ count, size = 14 }: { count: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={i < count ? 'fill-amber-400 text-amber-400' : 'text-[#E3D5C1]'}
          size={size}
        />
      ))}
    </span>
  );
}

function SectionHeading({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.14em] text-[#4B004B]">
      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#FAF5FF] text-[#830283]">
        <Icon className="h-3.5 w-3.5" />
      </span>
      {title}
    </h3>
  );
}

function DepartmentSection({
  categories,
  activeCategory,
  onSelect,
}: {
  categories: FilterCategory[];
  activeCategory: string;
  onSelect: (id: string) => void;
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const getName = (c: FilterCategory) => (isBn ? c.nameBn || c.nameEn : c.nameEn || c.nameBn);

  let activeParent: FilterCategory | null = null;
  let activeChild: FilterCategory | null = null;

  if (activeCategory) {
    for (const parent of categories) {
      if (parent.id === activeCategory) {
        activeParent = parent;
        break;
      }
      const child = parent.children?.find((c) => c.id === activeCategory);
      if (child) {
        activeParent = parent;
        activeChild = child;
        break;
      }
    }
  }

  if (activeParent) {
    return (
      <div>
        <SectionHeading icon={Layers} title={isBn ? 'ক্যাটাগরি' : 'Categories'} />

        <button
          type="button"
          onClick={() => onSelect('')}
          className="mb-2 inline-flex items-center gap-1 rounded-full border border-[#EAD4F5] bg-[#FAF5FF] px-3 py-1 text-xs font-extrabold text-[#830283] transition hover:bg-[#F3E8FF]"
        >
          <ChevronRight className="h-3 w-3 rotate-180" />
          {isBn ? 'সব ক্যাটাগরি' : 'All Categories'}
        </button>

        <p className="mb-1.5 rounded-xl bg-[#FFF7FB] px-2.5 py-1.5 text-xs font-black text-[#4B004B] border border-[#FBCFE8]">
          {getName(activeParent)}
        </p>

        {activeParent.children && activeParent.children.length > 0 && (
          <ul className="ml-2 space-y-1 border-l-2 border-[#EFE3CE] pl-2.5">
            {activeParent.children.map((child) => {
              const selected = activeChild?.id === child.id;
              return (
                <li key={child.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(child.id)}
                    className={`w-full rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                      selected
                        ? 'bg-[#4B004B] font-extrabold text-white shadow-sm'
                        : 'font-semibold text-[#5E4863] hover:bg-[#FAF5FF] hover:text-[#4B004B]'
                    }`}
                  >
                    {getName(child)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div>
      <SectionHeading icon={Layers} title={isBn ? 'ক্যাটাগরি' : 'Categories'} />
      <ul className="space-y-1">
        {categories.map((parent) => (
          <li key={parent.id}>
            <button
              type="button"
              onClick={() => onSelect(parent.id)}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-bold text-[#3F2C4C] transition hover:bg-[#FAF5FF] hover:text-[#4B004B]"
            >
              <span className="truncate">{getName(parent)}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#C9A86A]" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RatingSection({
  buckets,
  activeRating,
  onSelect,
}: {
  buckets: RatingBucket[];
  activeRating: number | null;
  onSelect: (rating: number | null) => void;
}) {
  const isBn = useLocale() === 'bn';
  return (
    <div>
      <SectionHeading icon={Star} title={isBn ? 'কাস্টমার রেটিং' : 'Customer Review'} />
      <div className="space-y-1.5">
        {buckets.map((b) => {
          const active = activeRating === b.minRating;
          return (
            <button
              type="button"
              key={b.minRating}
              onClick={() => onSelect(active ? null : b.minRating)}
              className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                active
                  ? 'border-[#830283] bg-[#FAF5FF] font-extrabold text-[#4B004B]'
                  : 'border-transparent text-[#5E4863] hover:bg-[#FAF8F4] hover:text-[#4B004B]'
              }`}
            >
              <Stars count={b.minRating} />
              <span className="text-xs font-semibold">{isBn ? 'ও তার বেশি' : '& Up'}</span>
              {active && <X className="ml-auto h-3.5 w-3.5 text-[#830283]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BrandsSection({
  brands,
  selectedBrands,
  onToggle,
}: {
  brands: FilterBrand[];
  selectedBrands: string[];
  onToggle: (brandId: string) => void;
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const [showAll, setShowAll] = useState(false);
  const INITIAL_SHOW = 7;
  const displayed = showAll ? brands : brands.slice(0, INITIAL_SHOW);

  const getName = (b: FilterBrand) => (isBn ? b.nameBn || b.nameEn : b.nameEn || b.nameBn);

  return (
    <div>
      <SectionHeading icon={Tag} title={isBn ? 'ব্র্যান্ড' : 'Brands'} />
      <div className="space-y-1.5">
        {displayed.map((b) => {
          const checked = selectedBrands.includes(b.id);
          return (
            <label
              key={b.id}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-1.5 transition ${
                checked
                  ? 'border-[#D9A74A] bg-[#FFFDF6] font-extrabold text-[#4B004B]'
                  : 'border-transparent text-[#5E4863] hover:bg-[#FAF5FF]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(b.id)}
                className="h-4 w-4 cursor-pointer rounded border-[#DFC79E] accent-[#830283]"
              />
              <span className="truncate text-xs font-semibold">{getName(b)}</span>
            </label>
          );
        })}
      </div>
      {brands.length > INITIAL_SHOW && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FAF5FF] px-3 py-1 text-xs font-extrabold text-[#830283] hover:bg-[#F3E8FF]"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAll ? 'rotate-180' : ''}`} />
          {showAll
            ? isBn ? 'কম দেখুন' : 'See less'
            : isBn ? `আরও দেখুন (${brands.length - INITIAL_SHOW})` : `See more (${brands.length - INITIAL_SHOW})`}
        </button>
      )}
    </div>
  );
}

function PriceSection({
  activeMin,
  activeMax,
  onChange,
}: {
  range: { min: number; max: number };
  activeMin: number | null;
  activeMax: number | null;
  onChange: (min: number | null, max: number | null) => void;
}) {
  const isBn = useLocale() === 'bn';
  const sliderMin = 0;
  const sliderMax = 10000;

  const [localMin, setLocalMin] = useState(activeMin ?? sliderMin);
  const [localMax, setLocalMax] = useState(activeMax ?? sliderMax);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setLocalMin(activeMin ?? sliderMin);
    setLocalMax(activeMax ?? sliderMax);
  }, [activeMin, activeMax]);

  const debouncedApply = useCallback(
    (min: number, max: number) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const newMin = min <= sliderMin ? null : min;
        const newMax = max >= sliderMax ? null : max;
        onChange(newMin, newMax);
      }, 450);
    },
    [onChange],
  );

  const handleMinChange = (val: number) => {
    const clamped = Math.max(sliderMin, Math.min(val, localMax));
    setLocalMin(clamped);
    debouncedApply(clamped, localMax);
  };

  const handleMaxChange = (val: number) => {
    const clamped = Math.min(sliderMax, Math.max(val, localMin));
    setLocalMax(clamped);
    debouncedApply(localMin, clamped);
  };

  const quickRanges = [
    { label: isBn ? '৳১,০০০-এর নিচে' : 'Under ৳1,000', min: null, max: 1000 },
    { label: isBn ? '৳১,০০০ – ৳৩,০০০' : '৳1,000 – ৳3,000', min: 1000, max: 3000 },
    { label: isBn ? '৳৩,০০০ – ৳৫,০০০' : '৳3,000 – ৳5,000', min: 3000, max: 5000 },
    { label: isBn ? '৳৫,০০০ – ৳৮,০০০' : '৳5,000 – ৳8,000', min: 5000, max: 8000 },
    { label: isBn ? '৳৮,০০০+' : '৳8,000 & above', min: 8000, max: null },
  ];

  const isActive = activeMin !== null || activeMax !== null;

  return (
    <div>
      <SectionHeading icon={Coins} title={isBn ? 'মূল্য পরিসীমা (৳)' : 'Price Range (৳)'} />

      <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#4B004B]">
        <span>৳{localMin.toLocaleString()}</span>
        <span className="text-[#9A8CA6]">—</span>
        <span>৳{localMax.toLocaleString()}{localMax >= sliderMax ? '+' : ''}</span>
      </div>

      {/* Dual range slider */}
      <div className="relative mb-3 h-8">
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          value={localMin}
          onChange={(e) => handleMinChange(Number(e.target.value))}
          className="pointer-events-auto absolute inset-0 z-10 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#830283] [&::-webkit-slider-thumb]:shadow-md"
        />
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          value={localMax}
          onChange={(e) => handleMaxChange(Number(e.target.value))}
          className="pointer-events-auto absolute inset-0 z-20 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#D9266E] [&::-webkit-slider-thumb]:shadow-md"
        />
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-[#EFE3CE]" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full"
          style={{
            background: 'linear-gradient(90deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
            left: `${((localMin - sliderMin) / (sliderMax - sliderMin)) * 100}%`,
            right: `${100 - ((localMax - sliderMin) / (sliderMax - sliderMin)) * 100}%`,
          }}
        />
      </div>

      {/* Editable price inputs */}
      <div className="mb-3 flex items-center gap-1.5 text-xs">
        <div className="flex flex-1 items-center rounded-xl border border-[#DFC79E] bg-[#FAF8F4] px-2 py-1.5">
          <span className="mr-0.5 font-bold text-[#830283]">৳</span>
          <input
            type="number"
            min={sliderMin}
            max={localMax}
            value={localMin}
            onChange={(e) => handleMinChange(Number(e.target.value))}
            onBlur={() => debouncedApply(localMin, localMax)}
            className="w-full bg-transparent text-xs font-bold text-[#1E1326] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        </div>
        <span className="font-bold text-[#9A8CA6]">–</span>
        <div className="flex flex-1 items-center rounded-xl border border-[#DFC79E] bg-[#FAF8F4] px-2 py-1.5">
          <span className="mr-0.5 font-bold text-[#830283]">৳</span>
          <input
            type="number"
            min={localMin}
            max={sliderMax}
            value={localMax}
            onChange={(e) => handleMaxChange(Number(e.target.value))}
            onBlur={() => debouncedApply(localMin, localMax)}
            className="w-full bg-transparent text-xs font-bold text-[#1E1326] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        </div>
        <button
          type="button"
          onClick={() => debouncedApply(localMin, localMax)}
          className="rounded-xl px-2.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
          style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 60%, #D9266E 100%)' }}
        >
          {isBn ? 'দেখুন' : 'Go'}
        </button>
      </div>

      {/* Quick range pill chips */}
      <div className="flex flex-wrap gap-1.5">
        {quickRanges.map((qr, i) => {
          const isSelected = activeMin === qr.min && activeMax === qr.max;
          return (
            <button
              type="button"
              key={i}
              onClick={() => {
                if (isSelected) onChange(null, null);
                else onChange(qr.min, qr.max);
              }}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                isSelected
                  ? 'border-[#830283] bg-[#4B004B] text-white shadow-sm'
                  : 'border-[#E5D3B3] bg-[#FFFDF8] text-[#5E4863] hover:border-[#830283] hover:bg-[#FAF5FF] hover:text-[#4B004B]'
              }`}
            >
              {qr.label}
            </button>
          );
        })}
      </div>

      {isActive && (
        <button
          type="button"
          onClick={() => onChange(null, null)}
          className="mt-2.5 text-xs font-extrabold text-[#D9266E] hover:underline"
        >
          {isBn ? 'মূল্য ফিল্টার মুছুন' : 'Clear price filter'}
        </button>
      )}
    </div>
  );
}

function DealsSection({
  collections,
  activeCollection,
  onSelect,
}: {
  collections: FilterCollection[];
  activeCollection: string;
  onSelect: (key: string) => void;
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';

  return (
    <div>
      <SectionHeading icon={Sparkles} title={isBn ? 'ডিল ও ডিসকাউন্ট' : 'Deals & Discounts'} />
      <div className="flex flex-wrap gap-1.5">
        {collections.map((col) => {
          const label = isBn ? col.labelBn : col.labelEn;
          const isActive = activeCollection === col.key;
          return (
            <button
              type="button"
              key={col.key}
              onClick={() => onSelect(isActive ? '' : col.key)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                isActive
                  ? 'border-[#F2E4C6] text-white shadow-sm'
                  : 'border-[#E5D3B3] bg-[#FFFDF8] text-[#5E4863] hover:border-[#830283] hover:bg-[#FAF5FF] hover:text-[#4B004B]'
              }`}
              style={
                isActive
                  ? { background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }
                  : undefined
              }
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ProductFilterSidebar({ filters, active, onChange }: Props) {
  const { settings } = useStorefrontSettings();
  const showProductReviews = Boolean(settings?.showProductReviews);
  if (!filters) return null;

  return (
    <nav className="space-y-5 divide-y divide-[#EFE3CE]">
      {filters.categories.length > 0 && (
        <DepartmentSection
          categories={filters.categories}
          activeCategory={active.category}
          onSelect={(id) => onChange({ category: id })}
        />
      )}

      {showProductReviews && filters.ratingBuckets.length > 0 && (
        <div className="pt-4">
          <RatingSection
            buckets={filters.ratingBuckets}
            activeRating={active.rating}
            onSelect={(r) => onChange({ rating: r })}
          />
        </div>
      )}

      {filters.brands.length > 0 && (
        <div className="pt-4">
          <BrandsSection
            brands={filters.brands}
            selectedBrands={active.brands}
            onToggle={(brandId) => {
              const next = active.brands.includes(brandId)
                ? active.brands.filter((b) => b !== brandId)
                : [...active.brands, brandId];
              onChange({ brands: next });
            }}
          />
        </div>
      )}

      <div className="pt-4">
        <PriceSection
          range={filters.priceRange}
          activeMin={active.minPrice}
          activeMax={active.maxPrice}
          onChange={(min, max) => onChange({ minPrice: min, maxPrice: max })}
        />
      </div>

      {filters.collections.length > 0 && (
        <div className="pt-4">
          <DealsSection
            collections={filters.collections}
            activeCollection={active.collection}
            onSelect={(key) => onChange({ collection: key })}
          />
        </div>
      )}
    </nav>
  );
}
