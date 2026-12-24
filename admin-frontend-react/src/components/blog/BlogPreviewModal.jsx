import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Monitor, Smartphone, X, Package } from "lucide-react";

export default function BlogPreviewModal({ open, onClose, post, lang = "en" }) {
  const [viewport, setViewport] = useState("desktop");

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !post) return null;

  const title = lang === "bn" ? post.titleBn || post.titleEn : post.titleEn || post.titleBn;
  const html = lang === "bn" ? post.contentHtmlBn || post.contentHtmlEn : post.contentHtmlEn || post.contentHtmlBn;
  const excerpt = lang === "bn" ? post.excerptBn || post.excerptEn : post.excerptEn || post.excerptBn;

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex h-screen w-screen flex-col bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Storefront Live Preview"
    >
      <div className="flex shrink-0 items-center justify-between bg-[#4B004B] px-5 py-3 text-white shadow-md">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold">Storefront Live Preview ({lang.toUpperCase()})</span>
          <div className="inline-flex rounded-lg bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ${
                viewport === "desktop" ? "bg-white text-[#4B004B]" : "text-white/80 hover:text-white"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" /> Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ${
                viewport === "mobile" ? "bg-white text-[#4B004B]" : "text-white/80 hover:text-white"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile (390px)
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          aria-label="Close preview"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Proper block scroll container (no flex stretch!) so long posts always scroll cleanly */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#FAF8F4] p-4 sm:p-8">
        <div
          className={`mx-auto mb-10 rounded-2xl border border-[#E8DEC8] bg-white shadow-xl transition-all ${
            viewport === "mobile" ? "w-[390px] max-w-full" : "w-full max-w-4xl"
          }`}
        >
          <article className="space-y-6 p-5 sm:p-10">
            <header className="space-y-3 border-b border-[#E8DEC8] pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#9A742A]">
                <span>Blooming Blog</span>
                {post.isPinned && (
                  <span className="rounded-full bg-[#F2E4C6] px-2.5 py-0.5 text-[#4B004B]">Pinned</span>
                )}
              </div>
              <h1 className="text-2xl font-bold leading-tight text-[#4B004B] sm:text-4xl">
                {title || "Untitled Post"}
              </h1>
              {excerpt && <p className="text-sm text-slate-600 sm:text-base">{excerpt}</p>}
            </header>

            {post.coverImageUrl && post.showCoverInPost !== false && (
              <div className="flex justify-center rounded-2xl border border-[#E8DEC8] bg-[#FAF8F4] p-2 sm:p-3">
                <img
                  src={post.coverImageUrl}
                  alt={title || "Blog cover"}
                  className="mx-auto block h-auto max-h-[78vh] w-auto max-w-full rounded-xl object-contain"
                />
              </div>
            )}

            <div
              className="bb-prose"
              dangerouslySetInnerHTML={{ __html: html || "<p><em>Start writing to preview content…</em></p>" }}
            />

            {Array.isArray(post.products) && post.products.length > 0 && (
              <div className="space-y-3 border-t border-[#E8DEC8] pt-6">
                <h3 className="text-base font-bold text-[#4B004B]">Shop Products Mentioned in This Post</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {post.products.map((p) => (
                    <div key={p.id} className="flex items-center gap-2.5 rounded-xl border border-[#E8DEC8] bg-[#FAF8F4] p-2.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.titleEn} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#4B004B]">{p.titleEn}</p>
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

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
