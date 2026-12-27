import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiImage, FiPlus, FiTrash2, FiUpload, FiArrowUp, FiArrowDown, FiLayers } from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "./ToastProvider";

const TRANSITION_OPTIONS = [
  { value: "slide", label: "Slide (Horizontal)" },
  { value: "fade", label: "Fade (Smooth Crossfade)" },
  { value: "zoom", label: "Zoom Fade (Ken Burns)" },
  { value: "flip", label: "3D Flip" },
  { value: "coverflow", label: "Coverflow Glide" },
];

function uid(prefix = "cb") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function parseGroups(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function flattenCategories(treeOrList) {
  const flat = [];
  const walk = (nodes, prefix = "") => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!node) continue;
      const name = node.nameEn || node.name_en || node.name || node.slug || node.id;
      const label = prefix ? `${prefix} → ${name}` : name;
      flat.push({
        id: String(node.id),
        name: String(name),
        label,
        slug: node.slug || "",
        parentId: node.parentId || node.parent_id || null,
      });
      if (Array.isArray(node.children) && node.children.length > 0) {
        walk(node.children, label);
      }
    }
  };
  walk(treeOrList);
  return flat;
}

function BannerSlideRow({ slide, idx, total, disabled, onChange, onMove, onRemove }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const isVid = file.type.startsWith("video/");
      const res = await adminApi.uploadMedia(file, "category-banners");
      const url = res?.url || res?.secure_url || res?.data?.url;
      if (!url) throw new Error("Upload succeeded without URL");
      onChange({
        ...slide,
        mediaType: isVid ? "video" : "image",
        ...(isVid ? { videoUrl: url } : { imageUrl: url }),
      });
      toast.success("Banner uploaded");
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const isVideo = slide.mediaType === "video" && Boolean(slide.videoUrl);

  return (
    <div className="rounded-lg border border-crm-border bg-crm-bg p-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-crm-text-bright">Banner #{idx + 1}</span>
        <div className="flex-1" />
        <button type="button" className="crm-btn text-xs px-2 py-1" disabled={disabled || idx === 0} onClick={() => onMove(-1)}>
          <FiArrowUp size={12} />
        </button>
        <button type="button" className="crm-btn text-xs px-2 py-1" disabled={disabled || idx === total - 1} onClick={() => onMove(1)}>
          <FiArrowDown size={12} />
        </button>
        <button type="button" className="crm-btn text-xs text-crm-danger px-2 py-1" disabled={disabled} onClick={onRemove}>
          <FiTrash2 size={12} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-start">
        <div className="relative aspect-[8/3] w-full overflow-hidden rounded-lg border border-crm-border bg-crm-surface">
          {isVideo ? (
            <video src={slide.videoUrl} className="h-full w-full object-cover" muted loop autoPlay playsInline />
          ) : slide.imageUrl ? (
            <img src={slide.imageUrl} alt={slide.alt || ""} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-crm-text-muted">No preview</div>
          )}
        </div>

        <div className="md:col-span-3 space-y-2">
          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileRef.current?.click()}
              className="crm-btn text-xs flex items-center gap-1.5"
            >
              <FiUpload size={12} /> {uploading ? "Uploading…" : "Upload Image / Video"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) handleUpload(f);
              }}
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-crm-text-dim ml-auto">
              <input
                type="checkbox"
                disabled={disabled}
                checked={slide.enabled !== false}
                onChange={(e) => onChange({ ...slide, enabled: e.target.checked })}
              />
              Visible
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              disabled={disabled}
              value={isVideo ? slide.videoUrl || "" : slide.imageUrl || ""}
              onChange={(e) =>
                onChange({
                  ...slide,
                  ...(isVideo ? { videoUrl: e.target.value } : { imageUrl: e.target.value, mediaType: "image" }),
                })
              }
              className="crm-input text-xs font-mono"
              placeholder="Image or video URL"
            />
            <input
              disabled={disabled}
              value={slide.linkUrl || ""}
              onChange={(e) => onChange({ ...slide, linkUrl: e.target.value })}
              className="crm-input text-xs"
              placeholder="Click destination URL (optional, e.g. /en/products)"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Admin CRM Editor for Category & Subcategory Product-Page Banner Sliders.
 * Banners assigned to a category (e.g. Hair Care) automatically display at the top of product pages
 * for products in that category and its subcategories (unless a subcategory has its own specific banners).
 */
export default function CategoryProductBannersEditor({ jsonString, onJsonChange, disabled }) {
  const [categories, setCategories] = useState([]);
  const groups = useMemo(() => parseGroups(jsonString), [jsonString]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await adminApi.categoryTree().catch(() => adminApi.categories());
        const list = Array.isArray(res) ? res : Array.isArray(res?.categories) ? res.categories : Array.isArray(res?.tree) ? res.tree : [];
        if (active) setCategories(flattenCategories(list));
      } catch {
        if (active) setCategories([]);
      }
    })();
    return () => { active = false; };
  }, []);

  const commit = (next) => onJsonChange(JSON.stringify(next, null, 2));

  const addGroup = () => {
    const first = categories[0];
    commit([
      ...groups,
      {
        id: uid("catgrp"),
        categoryId: first?.id || "",
        categoryName: first?.label || "",
        categorySlug: first?.slug || "",
        transition: "slide",
        rotationMs: 5500,
        enabled: true,
        slides: [],
      },
    ]);
  };

  const updateGroup = (idx, patch) => {
    const next = groups.map((g, i) => (i === idx ? { ...g, ...patch } : g));
    commit(next);
  };

  const removeGroup = (idx) => {
    commit(groups.filter((_, i) => i !== idx));
  };

  const addSlideToGroup = (gIdx) => {
    const g = groups[gIdx];
    const slides = Array.isArray(g.slides) ? g.slides : [];
    updateGroup(gIdx, {
      slides: [
        ...slides,
        {
          id: uid("cbslide"),
          mediaType: "image",
          imageUrl: "",
          videoUrl: "",
          linkUrl: "",
          alt: g.categoryName || "",
          enabled: true,
          sortOrder: slides.length,
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-crm-text-dim max-w-2xl">
          Assign multiple sliding banners to any <strong>Category</strong> or <strong>Subcategory</strong>. Product pages automatically show the matching subcategory banners first, or fall back to the parent category banners (e.g. Hair Serum → Hair Care banners, Moisturiser → Skin Care banners).
        </p>
        <button
          type="button"
          disabled={disabled}
          onClick={addGroup}
          className="crm-btn-primary text-xs flex items-center gap-1.5"
        >
          <FiPlus size={14} /> Add Category / Subcategory Group
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-crm-border p-6 text-center text-xs text-crm-text-dim">
          No category product banners added yet. Click <strong>“Add Category / Subcategory Group”</strong> to start.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((grp, gIdx) => {
            const slides = Array.isArray(grp.slides) ? grp.slides : [];
            return (
              <div key={grp.id || gIdx} className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <label className="md:col-span-5 text-xs font-semibold text-crm-text-dim">
                    Category / Subcategory
                    <select
                      disabled={disabled}
                      value={grp.categoryId || ""}
                      onChange={(e) => {
                        const selected = categories.find((c) => c.id === e.target.value);
                        updateGroup(gIdx, {
                          categoryId: e.target.value,
                          categoryName: selected?.label || "",
                          categorySlug: selected?.slug || "",
                        });
                      }}
                      className="crm-input mt-1 w-full text-xs"
                    >
                      <option value="">Select category or subcategory…</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="md:col-span-3 text-xs font-semibold text-crm-text-dim">
                    Slide Transition
                    <select
                      disabled={disabled}
                      value={grp.transition || "slide"}
                      onChange={(e) => updateGroup(gIdx, { transition: e.target.value })}
                      className="crm-input mt-1 w-full text-xs"
                    >
                      {TRANSITION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="md:col-span-2 text-xs font-semibold text-crm-text-dim">
                    Rotation (ms)
                    <input
                      type="number"
                      min={1500}
                      step={500}
                      disabled={disabled}
                      value={grp.rotationMs ?? 5500}
                      onChange={(e) => updateGroup(gIdx, { rotationMs: Number(e.target.value) || 5500 })}
                      className="crm-input mt-1 w-full text-xs"
                    />
                  </label>

                  <div className="md:col-span-2 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1 text-xs font-semibold text-crm-text-dim">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={grp.enabled !== false}
                        onChange={(e) => updateGroup(gIdx, { enabled: e.target.checked })}
                      />
                      Active
                    </label>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeGroup(gIdx)}
                      className="crm-btn text-xs text-crm-danger px-2 py-1.5"
                      title="Delete category banner group"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {slides.map((slide, sIdx) => (
                    <BannerSlideRow
                      key={slide.id || sIdx}
                      slide={slide}
                      idx={sIdx}
                      total={slides.length}
                      disabled={disabled}
                      onChange={(updated) => {
                        const nextSlides = slides.map((item, i) => (i === sIdx ? updated : item));
                        updateGroup(gIdx, { slides: nextSlides });
                      }}
                      onMove={(delta) => {
                        const target = sIdx + delta;
                        if (target < 0 || target >= slides.length) return;
                        const nextSlides = [...slides];
                        const [moved] = nextSlides.splice(sIdx, 1);
                        nextSlides.splice(target, 0, moved);
                        updateGroup(gIdx, {
                          slides: nextSlides.map((item, i) => ({ ...item, sortOrder: i })),
                        });
                      }}
                      onRemove={() => {
                        updateGroup(gIdx, { slides: slides.filter((_, i) => i !== sIdx) });
                      }}
                    />
                  ))}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => addSlideToGroup(gIdx)}
                    className="crm-btn text-xs flex items-center gap-1.5"
                  >
                    <FiImage size={13} /> + Add Banner Slide to {grp.categoryName || "Category"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
