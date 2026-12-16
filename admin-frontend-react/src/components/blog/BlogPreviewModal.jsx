import React, { useState } from "react";
import { Monitor, Smartphone, X, Package } from "lucide-react";

export default function BlogPreviewModal({ open, onClose, post, lang = "en" }) {
  const [viewport, setViewport] = useState("desktop");
  if (!open || !post) return null;

  const title = lang === "bn" ? post.titleBn || post.titleEn : post.titleEn || post.titleBn;
  const html = lang === "bn" ? post.contentHtmlBn || post.contentHtmlEn : post.contentHtmlEn || post.contentHtmlBn;
  const excerpt = lang === "bn" ? post.excerptBn || post.excerptEn : post.excerptEn || post.excerptBn;

  return (
    <div className="fixed inset-0 z-[130] flex flex-col bg-black/60 backdrop-blur-sm">
      <div className="flex items-center justify-between px-5 py-3 bg-[#4B004B] text-white shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold">Storefront Live Preview ({lang.toUpperCase()})</span>
          <div className="inline-flex rounded-lg bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ${
                viewport === "desktop" ? "bg-white text-[#4B004B]" : "text-white/80 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ${
                viewport === "mobile" ? "bg-white text-[#4B004B]" : "text-white/80 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Mobile (390px)
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          aria-label="Close preview"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto bg-[#FAF8F4] p-4 sm:p-8 flex justify-center">
        <div
          className={`bg-white border border-[#E8DEC8] rounded-2xl shadow-xl overflow-hidden transition-all ${
            viewport === "mobile" ? "w-[390px] max-w-full" : "w-full max-w-4xl"
          }`}
        >
          <article className="p-5 sm:p-10 space-y-6">
            <header className="space-y-3 border-b border-[#E8DEC8] pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#9A742A] font-semibold">
                <span>Blooming Blog</span>
                {post.isPinned && (
                  <span className="rounded-full bg-[#F2E4C6] px-2.5 py-0.5 text-[#4B004B]">Pinned</span>
                )}
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold text-[#4B004B] leading-tight">
                {title || "Untitled Post"}
              </h1>
              {excerpt && <p className="text-sm sm:text-base text-slate-600">{excerpt}</p>}
            </header>

            {post.coverImageUrl && post.showCoverInPost !== false && (
              <div className="rounded-xl overflow-hidden border border-[#E8DEC8]">
                <img src={post.coverImageUrl} alt={title} className="w-full max-h-[420px] object-cover" />
              </div>
            )}

            <div
              className="bb-prose"
              dangerouslySetInnerHTML={{ __html: html || "<p><em>Start writing to preview content…</em></p>" }}
            />

            {Array.isArray(post.products) && post.products.length > 0 && (
              <div className="pt-6 border-t border-[#E8DEC8] space-y-3">
                <h3 className="text-base font-bold text-[#4B004B]">Shop Products Mentioned in This Post</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {post.products.map((p) => (
                    <div key={p.id} className="flex items-center gap-2.5 rounded-xl border border-[#E8DEC8] bg-[#FAF8F4] p-2.5">
                      <div className="h-12 w-12 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 flex items-center justify-center">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.titleEn} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#4B004B] truncate">{p.titleEn}</p>
                        {p.price != null && (
                          <p className="text-xs font-bold text-[#830283]">৳{Number(p.price).toLocaleString()}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
