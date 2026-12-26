import { useRef, useState } from "react";
import { FiTrash2, FiFilm, FiImage } from "react-icons/fi";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import { normalizeProductImageUrl } from "../../utils/mediaUrl";

const PREVIEW_MODES = { image: "image", video: "video", banner: "banner" };
const MAX_BYTES = 50 * 1024 * 1024;

export default function MultiMediaUploader({
  assets,
  onChange,
  accept = "image/*,image/gif,.gif",
  folder = "products",
  maxCount = 20,
  preview = "image",
  hint = "",
}) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const fileRef = useRef(null);
  const dragIdx = useRef(null);

  const handleFiles = async (files) => {
    if (!files || !files.length) return;
    const remaining = maxCount - assets.length;
    if (remaining <= 0) {
      toast.error(`Maximum ${maxCount} files allowed`);
      return;
    }
    const batch = Array.from(files).slice(0, remaining);
    setUploading(true);
    const next = [...assets];
    let uploadedCount = 0;
    for (let idx = 0; idx < batch.length; idx++) {
      const file = batch[idx];
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name} exceeds the 50 MB upload limit`);
        continue;
      }
      setProgressText(`Uploading ${idx + 1}/${batch.length}: ${file.name}…`);
      try {
        const r = await adminApi.uploadMedia(file, folder);
        const url = r?.secureUrl || r?.url;
        if (!url) throw new Error("Server returned no file URL");
        next.push({
          url,
          publicId: r.publicId,
          resourceType: r.resourceType || (file.type?.startsWith("video/") ? "video" : "image"),
          sortOrder: next.length,
          _localName: file.name,
        });
        uploadedCount++;
      } catch (err) {
        const msg = err?.response?.data?.error || err?.message || "Upload failed";
        toast.error(`Failed to upload ${file.name}`, msg);
      }
    }
    if (uploadedCount > 0) {
      onChange(next);
      toast.success(
        uploadedCount === 1 ? "Uploaded successfully" : `Uploaded ${uploadedCount} files`
      );
    }
    setProgressText("");
    setUploading(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const remove = (idx) => onChange(assets.filter((_, i) => i !== idx).map((a, i) => ({ ...a, sortOrder: i })));
  const setPrimary = (idx) => onChange(assets.map((a, i) => ({ ...a, isPrimary: i === idx })));
  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= assets.length) return;
    const next = [...assets];
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next.map((a, i) => ({ ...a, sortOrder: i })));
  };

  const onDragStart = (idx) => { dragIdx.current = idx; };
  const onDragOver = (e, idx) => {
    e.preventDefault();
    if (dragIdx.current === null || dragIdx.current === idx) return;
    const next = [...assets];
    const [moved] = next.splice(dragIdx.current, 1);
    next.splice(idx, 0, moved);
    dragIdx.current = idx;
    onChange(next.map((a, i) => ({ ...a, sortOrder: i })));
  };

  const isVideo = preview === PREVIEW_MODES.video;
  const isBanner = preview === PREVIEW_MODES.banner;
  const Icon = isVideo ? FiFilm : FiImage;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => !uploading && fileRef.current?.click()}
        className={`border-2 border-dashed border-crm-border-strong rounded-xl p-6 text-center transition-all group ${
          uploading ? "opacity-70 cursor-wait" : "cursor-pointer hover:border-crm-primary hover:bg-crm-primary/5"
        }`}
      >
        <Icon size={28} className="mx-auto mb-2 text-crm-text-muted group-hover:text-crm-primary" />
        <p className="text-sm font-semibold text-crm-text">
          {isVideo ? "Drop videos here or click to select" :
           isBanner ? "Drop banner images here or click to select" :
           "Drop files here or click to select"}
        </p>
        <p className="text-xs text-crm-text-muted mt-1">
          {hint || (isVideo ? "MP4, MOV, WEBM supported · up to 50 MB" : isBanner ? "Recommended: 1200x400px · JPG, PNG, WEBP, GIF" : "Supports JPG, PNG, WEBP, Animated GIF")}
          {` · Max ${maxCount}`}
        </p>
        {uploading && <p className="text-xs text-crm-primary mt-2 font-medium animate-pulse">{progressText || "Uploading…"}</p>}
        <input ref={fileRef} type="file" multiple accept={accept} className="hidden"
          onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {assets.length > 0 && (
        <div className={isBanner || isVideo ? "space-y-2" : "grid grid-cols-4 gap-3"}>
          {assets.map((asset, idx) => (
            <div
              key={asset.publicId || asset.url || idx}
              draggable
              onDragStart={() => onDragStart(idx)}
              onDragOver={(e) => onDragOver(e, idx)}
              className={`relative group rounded-xl overflow-hidden border-2 border-crm-border-strong cursor-grab transition-all ${
                isBanner || isVideo ? "flex items-center gap-3 p-2.5 bg-crm-bg-alt" : ""
              }`}
            >
              {isVideo ? (
                <>
                  <video
                    src={normalizeProductImageUrl ? normalizeProductImageUrl(asset.url) : asset.url}
                    muted
                    playsInline
                    controls
                    className="w-32 h-20 object-cover rounded-lg bg-black flex-shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-crm-text-bright truncate">{asset._localName || asset.url?.split("/").pop() || "Product Video"}</p>
                    <p className="text-[11px] text-crm-text-muted">Video #{idx + 1}</p>
                  </div>
                </>
              ) : isBanner ? (
                <>
                  <img
                    src={normalizeProductImageUrl ? normalizeProductImageUrl(asset.url) : asset.url}
                    alt="" className="w-28 h-16 object-cover rounded-lg bg-crm-bg-hover flex-shrink-0"
                    onError={(e) => { e.target.style.background = "var(--crm-bg-hover)"; }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-crm-text-bright truncate">{asset._localName || "Product Banner"}</p>
                    <p className="text-[11px] text-crm-text-muted">Banner #{idx + 1}</p>
                  </div>
                </>
              ) : (
                <img
                  src={normalizeProductImageUrl ? normalizeProductImageUrl(asset.url) : asset.url}
                  alt="" className="w-full aspect-square object-cover bg-crm-bg-alt"
                  onError={(e) => { e.target.style.background = "var(--crm-bg-hover)"; }}
                />
              )}
              <div className={`${isBanner || isVideo ? "flex items-center gap-1.5 flex-shrink-0" : "absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1"}`}>
                <button type="button" onClick={(e) => { e.stopPropagation(); move(idx, -1); }} disabled={idx === 0} className="text-[10px] bg-white/90 text-black px-2 py-1 rounded disabled:opacity-40">Up</button>
                <button type="button" onClick={(e) => { e.stopPropagation(); move(idx, 1); }} disabled={idx === assets.length - 1} className="text-[10px] bg-white/90 text-black px-2 py-1 rounded disabled:opacity-40">Down</button>
                {!isVideo && !isBanner && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); setPrimary(idx); }} className="text-[10px] bg-crm-primary text-white px-2 py-0.5 rounded">{asset.isPrimary ? "Primary" : "Set Primary"}</button>
                )}
                <button type="button" onClick={(e) => { e.stopPropagation(); remove(idx); }}
                  className={`text-xs ${isBanner || isVideo ? "text-crm-danger hover:text-crm-danger-hover p-1.5" : "bg-crm-danger text-white px-2 py-1 rounded font-semibold hover:bg-crm-danger-hover"}`}
                  aria-label="Remove">
                  {isBanner || isVideo ? <FiTrash2 size={14} /> : "Remove"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
