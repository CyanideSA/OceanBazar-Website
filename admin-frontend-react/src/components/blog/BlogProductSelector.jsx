import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Package, Search, X } from "lucide-react";
import { adminApi } from "../../lib/api";

function getProductThumb(product) {
  if (product?.imageUrl) return product.imageUrl;
  if (product?.primaryImage) return product.primaryImage;
  const assets = Array.isArray(product?.productAssets) ? product.productAssets : Array.isArray(product?.images) ? product.images : [];
  const img = assets.find((a) => a?.isPrimary && a?.assetType !== "video") || assets.find((a) => a?.assetType !== "video") || assets[0];
  return img?.url || null;
}

function getProductPrice(product) {
  if (product?.price != null) return Number(product.price);
  if (product?.retailPrice != null) return Number(product.retailPrice);
  const pricing = Array.isArray(product?.pricing) ? product.pricing : [];
  const retail = pricing.find((p) => p.customerType === "retail") || pricing[0];
  return retail?.price != null ? Number(retail.price) : null;
}

export default function BlogProductSelector({ selected = [], onChange, disabled = false }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await adminApi.products({
          ...(query.trim() ? { search: query.trim() } : {}),
          limit: 12,
        });
        const list = Array.isArray(res?.products) ? res.products : Array.isArray(res) ? res : [];
        if (!cancelled) setResults(list);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query.trim() ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const chosen = Array.isArray(selected) ? selected : [];
  const chosenIds = new Set(chosen.map((p) => p.id));

  const toggleProduct = (product) => {
    if (disabled || !product?.id) return;
    if (chosenIds.has(product.id)) {
      onChange?.(chosen.filter((p) => p.id !== product.id));
    } else {
      onChange?.([
        ...chosen,
        {
          id: product.id,
          titleEn: product.titleEn || product.title || product.id,
          titleBn: product.titleBn || "",
          sku: product.sku || "",
          price: getProductPrice(product),
          imageUrl: getProductThumb(product),
        },
      ]);
    }
  };

  const moveSelected = (idx, dir) => {
    const next = [...chosen];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange?.(next);
  };

  return (
    <div className="space-y-3">
      {/* Selected products tray */}
      {chosen.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B004B]">
            Connected Products ({chosen.length})
          </p>
          <div className="space-y-1.5">
            {chosen.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-[#E2D6BF] bg-[#FAF8F4] p-1.5"
              >
                <div className="h-10 w-10 rounded-md overflow-hidden bg-white border border-slate-200 shrink-0 flex items-center justify-center">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.titleEn} className="h-full w-full object-cover" />
                  ) : (
                    <Package className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 truncate">{item.titleEn || item.id}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {item.sku ? `${item.sku} · ` : ""}
                    {item.price != null ? `৳${Number(item.price).toLocaleString()}` : item.id}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={disabled || idx === 0}
                    onClick={() => moveSelected(idx, -1)}
                    className="p-1 rounded hover:bg-white disabled:opacity-30"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || idx === chosen.length - 1}
                    onClick={() => moveSelected(idx, 1)}
                    className="p-1 rounded hover:bg-white disabled:opacity-30"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange?.(chosen.filter((p) => p.id !== item.id))}
                    className="p-1 rounded text-red-600 hover:bg-red-50"
                    title="Unlink product"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & visual thumbnail grid */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={disabled}
          placeholder="Search products to connect…"
          className="crm-input w-full pl-8 text-xs"
        />
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 py-2 text-center">Loading products…</p>
      ) : results.length === 0 ? (
        <p className="text-xs text-slate-400 py-2 text-center">No matching products found.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
          {results.map((product) => {
            const isSelected = chosenIds.has(product.id);
            const thumb = getProductThumb(product);
            const price = getProductPrice(product);
            return (
              <button
                key={product.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleProduct(product)}
                className={`group text-left rounded-lg border p-1.5 transition-all ${
                  isSelected
                    ? "border-[#830283] bg-[#F5EEF7] ring-1 ring-[#830283]"
                    : "border-crm-border bg-white hover:border-[#C9A86A]"
                }`}
              >
                <div className="relative aspect-[4/3] w-full rounded-md overflow-hidden bg-[#FAF8F4] mb-1.5 flex items-center justify-center">
                  {thumb ? (
                    <img src={thumb} alt={product.titleEn} className="h-full w-full object-cover" />
                  ) : (
                    <Package className="w-5 h-5 text-slate-300" />
                  )}
                  {isSelected && (
                    <span className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4B004B] text-white shadow">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-slate-800 line-clamp-2 leading-snug">
                  {product.titleEn || product.id}
                </p>
                {price != null && (
                  <p className="text-[10px] font-bold text-[#4B004B] mt-0.5">৳{price.toLocaleString()}</p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
