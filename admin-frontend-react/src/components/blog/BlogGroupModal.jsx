import React, { useEffect, useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { adminApi } from "../../lib/api";

const COLOR_SWATCHES = ["#4B004B", "#830283", "#9A742A", "#0F766E", "#1D4ED8", "#B45309", "#9F1239"];

export default function BlogGroupModal({ open, initialGroup, onClose, onSaved }) {
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [descriptionBn, setDescriptionBn] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [color, setColor] = useState("#4B004B");
  const [active, setActive] = useState(true);
  const [showOnBlog, setShowOnBlog] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setNameEn(initialGroup?.nameEn || "");
    setNameBn(initialGroup?.nameBn || "");
    setDescriptionEn(initialGroup?.descriptionEn || "");
    setDescriptionBn(initialGroup?.descriptionBn || "");
    setCoverImageUrl(initialGroup?.coverImageUrl || "");
    setColor(initialGroup?.color || "#4B004B");
    setActive(initialGroup?.active !== false);
    setShowOnBlog(initialGroup?.showOnBlog !== false);
    setError("");
  }, [open, initialGroup]);

  if (!open) return null;

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const res = await adminApi.uploadMedia(file, "blog/groups");
      const url = res?.url || res?.secureUrl || res?.secure_url;
      if (url) setCoverImageUrl(url);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Cover upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nameEn.trim() && !nameBn.trim()) {
      setError("Group name (EN or BN) is required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        nameEn: nameEn.trim() || nameBn.trim(),
        nameBn: nameBn.trim(),
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionBn.trim(),
        coverImageUrl: coverImageUrl.trim() || null,
        color,
        active,
        showOnBlog,
      };
      const res = initialGroup?.id
        ? await adminApi.updateBlogGroup(initialGroup.id, payload)
        : await adminApi.createBlogGroup(payload);
      onSaved?.(res?.group || res);
      onClose?.();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to save group");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border border-crm-border bg-crm-bg-alt shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-crm-border">
          <div>
            <h3 className="text-base font-bold text-crm-text-bright">
              {initialGroup?.id ? "Edit Post Group / Library" : "Create Post Group / Library"}
            </h3>
            <p className="text-xs text-crm-text-dim">Organize Blooming Blog posts into browsable libraries.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-crm-bg-hover text-crm-text-dim"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-crm-text-dim mb-1">Group Name (English) *</label>
              <input
                className="crm-input w-full"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Skincare Routines"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-crm-text-dim mb-1">Group Name (বাংলা)</label>
              <input
                className="crm-input w-full"
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
                placeholder="যেমন: স্কিনকেয়ার রুটিন"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-crm-text-dim mb-1">Description (English)</label>
              <textarea
                rows={2}
                className="crm-input w-full"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="Short library subtitle…"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-crm-text-dim mb-1">Description (বাংলা)</label>
              <textarea
                rows={2}
                className="crm-input w-full"
                value={descriptionBn}
                onChange={(e) => setDescriptionBn(e.target.value)}
                placeholder="সংক্ষিপ্ত বিবরণ…"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-crm-text-dim mb-1.5">Accent Color</label>
            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  className={`h-7 w-7 rounded-full border-2 transition-transform ${
                    color === hex ? "border-slate-900 scale-110" : "border-white shadow-sm"
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-crm-text-dim mb-1.5">Library Cover Image (optional)</label>
            <div className="flex items-center gap-3">
              {coverImageUrl ? (
                <div className="relative h-16 w-24 rounded-lg overflow-hidden border border-crm-border shrink-0">
                  <img src={coverImageUrl} alt="Group cover" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl("")}
                    className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white"
                    aria-label="Remove cover"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : null}
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs font-semibold text-crm-text-bright hover:bg-crm-bg-hover">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{uploading ? "Uploading…" : "Upload Cover"}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} disabled={uploading} />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-crm-text-bright cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="rounded" />
              Active
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-crm-text-bright cursor-pointer">
              <input type="checkbox" checked={showOnBlog} onChange={(e) => setShowOnBlog(e.target.checked)} className="rounded" />
              Show on Blooming Blog Hub
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-crm-border">
            <button type="button" onClick={onClose} className="crm-btn px-4 py-2 text-xs">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B004B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6A036A] disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{initialGroup?.id ? "Save Group" : "Create Group"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
