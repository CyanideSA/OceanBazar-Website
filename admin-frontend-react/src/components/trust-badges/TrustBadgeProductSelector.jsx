import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";

export default function TrustBadgeProductSelector({ selected, onChange, disabled }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await adminApi.products({ search: q, limit: 8 });
        const list = Array.isArray(data?.products) ? data.products : Array.isArray(data) ? data : [];
        if (!cancelled) setResults(list);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const chosen = Array.isArray(selected) ? selected : [];
  const chosenIds = new Set(chosen.map((p) => p.id));

  const addProduct = (product) => {
    if (!product?.id || chosenIds.has(product.id)) return;
    onChange?.([...chosen, { id: product.id, titleEn: product.titleEn, sku: product.sku, status: product.status }]);
    setQuery("");
    setResults([]);
  };

  const removeProduct = (id) => {
    onChange?.(chosen.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-crm-text-dim uppercase">Linked products</p>
      <input
        className="crm-input w-full"
        placeholder="Search products by name, SKU, or id"
        value={query}
        disabled={disabled}
        onChange={(e) => setQuery(e.target.value)}
      />
      {searching ? <p className="text-2xs text-crm-text-muted">Searching…</p> : null}
      {results.length > 0 ? (
        <ul className="rounded-xl border border-crm-border divide-y divide-crm-border overflow-hidden">
          {results.map((product) => (
            <li key={product.id} className="flex items-center gap-2 px-3 py-2 bg-crm-bg">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-crm-text-bright truncate">{product.titleEn || product.id}</p>
                <p className="text-2xs text-crm-text-dim">{product.sku || product.id}</p>
              </div>
              <button
                type="button"
                className="crm-btn text-2xs px-2 py-1"
                disabled={disabled || chosenIds.has(product.id)}
                onClick={() => addProduct(product)}
              >
                {chosenIds.has(product.id) ? "Added" : "Add"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {chosen.length === 0 ? (
        <p className="text-xs text-crm-text-muted">No products linked yet. Homepage only shows this badge after at least one active product is linked.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((product) => (
            <li key={product.id} className="inline-flex items-center gap-1 rounded-full border border-crm-border bg-crm-bg-alt px-2.5 py-1 text-xs text-crm-text-bright">
              <span className="truncate max-w-[180px]">{product.titleEn || product.id}</span>
              <button
                type="button"
                className="text-crm-text-dim hover:text-crm-danger"
                disabled={disabled}
                onClick={() => removeProduct(product.id)}
                aria-label="Remove product"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
