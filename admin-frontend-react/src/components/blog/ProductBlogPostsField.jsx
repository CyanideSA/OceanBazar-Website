import React, { useEffect, useState } from "react";
import { BookOpen, Check, Search } from "lucide-react";
import { adminApi } from "../../lib/api";

export default function ProductBlogPostsField({ value = [], onChange, disabled = false }) {
  const [posts, setPosts] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    adminApi
      .blogPosts({ limit: 50 })
      .then((res) => {
        if (!cancelled) setPosts(res?.posts || []);
      })
      .catch(() => {
        if (!cancelled) setPosts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = Array.isArray(value) ? value : [];
  const selectedSet = new Set(selected);

  const filtered = query.trim()
    ? posts.filter(
        (p) =>
          (p.titleEn || "").toLowerCase().includes(query.toLowerCase()) ||
          (p.titleBn || "").toLowerCase().includes(query.toLowerCase()) ||
          (p.slug || "").toLowerCase().includes(query.toLowerCase())
      )
    : posts;

  const toggle = (id) => {
    if (disabled) return;
    if (selectedSet.has(id)) {
      onChange?.(selected.filter((x) => x !== id));
    } else {
      onChange?.([...selected, id]);
    }
  };

  return (
    <div className="rounded-xl border border-crm-border bg-crm-bg p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#830283]" />
          <div>
            <p className="text-xs font-bold text-crm-text-bright">Linked Blooming Blog Posts</p>
            <p className="text-[11px] text-crm-text-dim">
              Connected posts show on this product’s storefront page and feature this product inside the article.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-crm-primary-dim px-2 py-0.5 text-[11px] font-bold text-crm-primary">
          {selected.length} linked
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-crm-text-muted">Loading blog posts…</p>
      ) : posts.length === 0 ? (
        <p className="text-xs text-crm-text-muted">
          No Blooming Blog posts created yet. Create posts in Blooming Blog from the left menu.
        </p>
      ) : (
        <>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={disabled}
              placeholder="Filter blog posts…"
              className="crm-input w-full pl-8 text-xs"
            />
          </div>
          <div className="max-h-44 overflow-y-auto divide-y divide-crm-border rounded-lg border border-crm-border bg-crm-bg-alt">
            {filtered.map((p) => {
              const isLinked = selectedSet.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggle(p.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors ${
                    isLinked ? "bg-[#F5EEF7]" : "hover:bg-crm-bg-hover"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {p.coverImageUrl ? (
                      <img src={p.coverImageUrl} alt="" className="h-8 w-11 rounded object-cover shrink-0 border border-crm-border" />
                    ) : (
                      <div className="h-8 w-11 rounded bg-[#FAF8F4] border border-crm-border flex items-center justify-center shrink-0">
                        <BookOpen className="w-3.5 h-3.5 text-[#9A742A]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-crm-text-bright truncate">{p.titleEn || p.titleBn}</p>
                      <p className="text-[10px] text-crm-text-dim capitalize">
                        {p.status} · /blog/{p.slug}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded border shrink-0 ${
                      isLinked ? "bg-[#4B004B] border-[#4B004B] text-white" : "border-slate-300"
                    }`}
                  >
                    {isLinked && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
