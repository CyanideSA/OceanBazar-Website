import React from "react";
import { adminApi } from "../lib/api";

function rowCardClass(disabled) {
  return `rounded-lg border border-crm-border p-3 mb-3 ${disabled ? "opacity-60" : "bg-crm-bg"}`;
}

export function HeroSlidesRowEditor({ jsonString, onJsonChange, disabled }) {
  let rows = [];
  try {
    const p = JSON.parse(jsonString || "[]");
    rows = Array.isArray(p) ? p : [];
  } catch {
    rows = [];
  }

  const commit = (next) => {
    onJsonChange(JSON.stringify(next, null, 2));
  };

  const updateRow = (idx, patch) => {
    const next = rows.map((r, i) => (i === idx ? { ...(r && typeof r === "object" ? r : {}), ...patch } : r));
    commit(next);
  };

  const addRow = () => {
    commit([...rows, { mediaType: "image", imageUrl: "", videoUrl: "", linkUrl: "", title: "", subtitle: "", sortOrder: rows.length, rotationMs: "" }]);
  };

  const removeRow = (idx) => {
    commit(rows.filter((_, i) => i !== idx));
  };

  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  };

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-crm-text-dim">
          No slides yet. Add a row or paste JSON below.
        </p>
      ) : null}
      {rows.map((row, idx) => (
        <div key={idx} className={rowCardClass(disabled)}>
          <div className="flex flex-wrap gap-2 mb-2">
            <button type="button" className="crm-btn text-xs" disabled={disabled || idx === 0} onClick={() => move(idx, -1)}>
              Up
            </button>
            <button type="button" className="crm-btn text-xs" disabled={disabled || idx === rows.length - 1} onClick={() => move(idx, 1)}>
              Down
            </button>
            <button type="button" className="crm-btn text-xs text-crm-danger" disabled={disabled} onClick={() => removeRow(idx)}>
              Remove
            </button>
          </div>
          <label className="text-xs text-crm-text-dim block">
            Media
            <select
              className="crm-input w-full mt-1"
              value={row.mediaType || (row.videoUrl ? "video" : "image")}
              disabled={disabled}
              onChange={(e) => updateRow(idx, { mediaType: e.target.value })}
            >
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
          </label>
          <label className="text-xs text-crm-text-dim block mt-2">
            Image URL
            <input
              className="crm-input w-full mt-1"
              value={row.imageUrl || ""}
              onChange={(e) => updateRow(idx, { imageUrl: e.target.value })}
              disabled={disabled}
              placeholder="https://… or /uploads/…"
            />
          </label>
          <label className="text-xs text-crm-text-dim block mt-2">
            Video URL
            <input
              className="crm-input w-full mt-1"
              value={row.videoUrl || ""}
              onChange={(e) => updateRow(idx, { videoUrl: e.target.value, mediaType: e.target.value ? "video" : row.mediaType })}
              disabled={disabled}
              placeholder="https://…mp4"
            />
          </label>
          <label className="text-xs text-crm-text-dim block mt-2">
            Upload file
            <input
              type="file"
              accept="image/*,video/*"
              className="crm-input w-full mt-1"
              disabled={disabled}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const uploaded = await adminApi.uploadMedia(file, "hero");
                const url = uploaded.secureUrl || uploaded.url;
                const isVideo = file.type.startsWith("video/");
                updateRow(idx, isVideo ? { videoUrl: url, mediaType: "video" } : { imageUrl: url, mediaType: "image" });
              }}
            />
          </label>
          <label className="text-xs text-crm-text-dim block mt-2">
            Link URL
            <input
              className="crm-input w-full mt-1"
              value={row.linkUrl || ""}
              onChange={(e) => updateRow(idx, { linkUrl: e.target.value })}
              disabled={disabled}
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
            <label className="text-xs text-crm-text-dim block">
              Title
              <input className="crm-input w-full mt-1" value={row.title || ""} onChange={(e) => updateRow(idx, { title: e.target.value })} disabled={disabled} />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Subtitle
              <input className="crm-input w-full mt-1" value={row.subtitle || ""} onChange={(e) => updateRow(idx, { subtitle: e.target.value })} disabled={disabled} />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
            <label className="text-xs text-crm-text-dim block">
              Sort order
              <input
                type="number"
                className="crm-input w-full mt-1"
                value={row.sortOrder ?? idx}
                onChange={(e) => updateRow(idx, { sortOrder: Number(e.target.value) })}
                disabled={disabled}
              />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Rotation (ms, optional)
              <input
                type="number"
                min={0}
                step={500}
                className="crm-input w-full mt-1"
                value={row.rotationMs ?? ""}
                onChange={(e) => updateRow(idx, { rotationMs: e.target.value === "" ? "" : Number(e.target.value) })}
                disabled={disabled}
                placeholder="use default"
              />
            </label>
          </div>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm mt-1" disabled={disabled} onClick={addRow}>
        + Add hero slide
      </button>
    </div>
  );
}

export function TestimonialsRowEditor({ jsonString, onJsonChange, disabled }) {
  let rows = [];
  try {
    const p = JSON.parse(jsonString || "[]");
    rows = Array.isArray(p) ? p : [];
  } catch {
    rows = [];
  }

  const commit = (next) => {
    onJsonChange(JSON.stringify(next, null, 2));
  };

  const updateRow = (idx, patch) => {
    const next = rows.map((r, i) => (i === idx ? { ...(r && typeof r === "object" ? r : {}), ...patch } : r));
    commit(next);
  };

  const addRow = () => {
    commit([...rows, { name: "", title: "", quote: "", rating: 5, verified: true, avatarUrl: "" }]);
  };

  const removeRow = (idx) => {
    commit(rows.filter((_, i) => i !== idx));
  };

  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  };

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-crm-text-dim">
          No testimonials yet. Add a row or paste JSON below.
        </p>
      ) : null}
      {rows.map((row, idx) => (
        <div key={idx} className={rowCardClass(disabled)}>
          <div className="flex flex-wrap gap-2 mb-2">
            <button type="button" className="crm-btn text-xs" disabled={disabled || idx === 0} onClick={() => move(idx, -1)}>
              Up
            </button>
            <button type="button" className="crm-btn text-xs" disabled={disabled || idx === rows.length - 1} onClick={() => move(idx, 1)}>
              Down
            </button>
            <button type="button" className="crm-btn text-xs text-crm-danger" disabled={disabled} onClick={() => removeRow(idx)}>
              Remove
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="text-xs text-crm-text-dim block">
              Name
              <input className="crm-input w-full mt-1" value={row.name || ""} onChange={(e) => updateRow(idx, { name: e.target.value })} disabled={disabled} />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Title / role
              <input className="crm-input w-full mt-1" value={row.title || ""} onChange={(e) => updateRow(idx, { title: e.target.value })} disabled={disabled} />
            </label>
          </div>
          <label className="text-xs text-crm-text-dim block mt-2">
            Quote
            <textarea
              className="crm-input w-full mt-1 min-h-[64px]"
              value={row.quote || row.comment || ""}
              onChange={(e) => updateRow(idx, { quote: e.target.value, comment: undefined })}
              disabled={disabled}
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
            <label className="text-xs text-crm-text-dim block">
              Rating (1–5)
              <input
                type="number"
                min={1}
                max={5}
                className="crm-input w-full mt-1"
                value={row.rating ?? 5}
                onChange={(e) => updateRow(idx, { rating: Number(e.target.value) })}
                disabled={disabled}
              />
            </label>
            <label className="text-xs text-crm-text-dim block self-end">
              <span className="flex items-center gap-2 mt-5">
                <input type="checkbox" checked={Boolean(row.verified)} onChange={(e) => updateRow(idx, { verified: e.target.checked })} disabled={disabled} />
                Verified
              </span>
            </label>
            <label className="text-xs text-crm-text-dim block">
              Avatar URL
              <input className="crm-input w-full mt-1" value={row.avatarUrl || ""} onChange={(e) => updateRow(idx, { avatarUrl: e.target.value })} disabled={disabled} />
            </label>
          </div>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm mt-1" disabled={disabled} onClick={addRow}>
        + Add testimonial
      </button>
    </div>
  );
}

function useRows(jsonString, onJsonChange, blank) {
  let rows = [];
  try {
    const p = JSON.parse(jsonString || "[]");
    rows = Array.isArray(p) ? p : [];
  } catch {
    rows = [];
  }
  const commit = (next) => onJsonChange(JSON.stringify(next, null, 2));
  const updateRow = (idx, patch) => commit(rows.map((r, i) => (i === idx ? { ...(r || {}), ...patch } : r)));
  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  };
  return { rows, commit, updateRow, move, add: () => commit([...rows, blank()]) };
}

function RowMoves({ idx, rows, move, remove, disabled }) {
  return (
    <div className="flex flex-wrap gap-2 mb-2">
      <button type="button" className="crm-btn text-xs" disabled={disabled || idx === 0} onClick={() => move(idx, -1)}>Up</button>
      <button type="button" className="crm-btn text-xs" disabled={disabled || idx === rows.length - 1} onClick={() => move(idx, 1)}>Down</button>
      <button type="button" className="crm-btn text-xs text-crm-danger" disabled={disabled} onClick={() => remove(idx)}>Remove</button>
    </div>
  );
}

export function WelcomePopupsRowEditor({ jsonString, onJsonChange, disabled }) {
  const { rows, commit, updateRow, move } = useRows(jsonString, onJsonChange, () => ({
    id: `popup-${Date.now()}`, enabled: true, title: "", body: "", imageUrl: "", buttonLabel: "Shop now", buttonAction: "link", buttonUrl: "/products", sortOrder: 0,
  }));
  return (
    <div>
      {rows.map((row, idx) => (
        <div key={row.id || idx} className={rowCardClass(disabled)}>
          <RowMoves idx={idx} rows={rows} move={move} remove={(i) => commit(rows.filter((_, n) => n !== i))} disabled={disabled} />
          <label className="text-xs block">Title<input className="crm-input w-full mt-1" value={row.title || ""} disabled={disabled} onChange={(e) => updateRow(idx, { title: e.target.value })} /></label>
          <label className="text-xs block mt-2">Body<textarea className="crm-input w-full mt-1" rows={2} value={row.body || ""} disabled={disabled} onChange={(e) => updateRow(idx, { body: e.target.value })} /></label>
          <label className="text-xs block mt-2">Image URL<input className="crm-input w-full mt-1" value={row.imageUrl || ""} disabled={disabled} onChange={(e) => updateRow(idx, { imageUrl: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <label className="text-xs">Button<input className="crm-input w-full mt-1" value={row.buttonLabel || ""} disabled={disabled} onChange={(e) => updateRow(idx, { buttonLabel: e.target.value })} /></label>
            <label className="text-xs">Link<input className="crm-input w-full mt-1" value={row.buttonUrl || ""} disabled={disabled} onChange={(e) => updateRow(idx, { buttonUrl: e.target.value, buttonAction: "link" })} /></label>
          </div>
          <label className="text-xs mt-2 flex items-center gap-2"><input type="checkbox" checked={row.enabled !== false} disabled={disabled} onChange={(e) => updateRow(idx, { enabled: e.target.checked })} /> Active</label>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm" disabled={disabled} onClick={() => commit([...rows, { id: `popup-${Date.now()}`, enabled: true, title: "Welcome to Blooming Buy", body: "", buttonLabel: "Shop now", buttonAction: "link", buttonUrl: "/en/products", sortOrder: rows.length }])}>+ Add welcome popup</button>
    </div>
  );
}

export function TrustBadgesRowEditor({ jsonString, onJsonChange, disabled }) {
  const { rows, commit, updateRow, move } = useRows(jsonString, onJsonChange, () => ({ labelEn: "", labelBn: "", productId: "", href: "" }));
  return (
    <div>
      {rows.map((row, idx) => (
        <div key={idx} className={rowCardClass(disabled)}>
          <RowMoves idx={idx} rows={rows} move={move} remove={(i) => commit(rows.filter((_, n) => n !== i))} disabled={disabled} />
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Label EN<input className="crm-input w-full mt-1" value={row.labelEn || row.label || ""} disabled={disabled} onChange={(e) => updateRow(idx, { labelEn: e.target.value, label: e.target.value })} /></label>
            <label className="text-xs">Label BN<input className="crm-input w-full mt-1" value={row.labelBn || ""} disabled={disabled} onChange={(e) => updateRow(idx, { labelBn: e.target.value })} /></label>
          </div>
          <label className="text-xs block mt-2">Product ID or slug
            <input className="crm-input w-full mt-1" value={row.productId || ""} disabled={disabled} placeholder="Links this badge to a product" onChange={(e) => updateRow(idx, { productId: e.target.value, href: e.target.value ? `/en/product/${e.target.value}` : row.href })} />
          </label>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm" disabled={disabled} onClick={() => commit([...rows, { labelEn: "Authentic products", labelBn: "আসল পণ্য", productId: "" }])}>+ Add trust badge</button>
    </div>
  );
}

export function FrequentlySearchedRowEditor({ jsonString, onJsonChange, disabled }) {
  const { rows, commit, updateRow, move } = useRows(jsonString, onJsonChange, () => ({ en: "", bn: "" }));
  return (
    <div>
      {rows.map((row, idx) => (
        <div key={idx} className={rowCardClass(disabled)}>
          <RowMoves idx={idx} rows={rows} move={move} remove={(i) => commit(rows.filter((_, n) => n !== i))} disabled={disabled} />
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">English<input className="crm-input w-full mt-1" value={typeof row === "string" ? row : row.en || ""} disabled={disabled} onChange={(e) => updateRow(idx, { en: e.target.value, bn: row.bn || "" })} /></label>
            <label className="text-xs">Bangla<input className="crm-input w-full mt-1" value={typeof row === "string" ? "" : row.bn || ""} disabled={disabled} onChange={(e) => updateRow(idx, { en: row.en || (typeof row === "string" ? row : ""), bn: e.target.value })} /></label>
          </div>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm" disabled={disabled} onClick={() => commit([...rows, { en: "Press-on nails", bn: "প্রেস-অন নেল" }])}>+ Add search term</button>
    </div>
  );
}

export function HomepageEditsRowEditor({ jsonString, onJsonChange, disabled }) {
  const { rows, commit, updateRow, move } = useRows(jsonString, onJsonChange, () => ({ titleEn: "", titleBn: "", query: "", imageUrl: "", href: "" }));
  return (
    <div>
      {rows.map((row, idx) => (
        <div key={idx} className={rowCardClass(disabled)}>
          <RowMoves idx={idx} rows={rows} move={move} remove={(i) => commit(rows.filter((_, n) => n !== i))} disabled={disabled} />
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Title EN<input className="crm-input w-full mt-1" value={row.titleEn || ""} disabled={disabled} onChange={(e) => updateRow(idx, { titleEn: e.target.value })} /></label>
            <label className="text-xs">Title BN<input className="crm-input w-full mt-1" value={row.titleBn || ""} disabled={disabled} onChange={(e) => updateRow(idx, { titleBn: e.target.value })} /></label>
          </div>
          <label className="text-xs block mt-2">Search or path<input className="crm-input w-full mt-1" value={row.query || row.href || ""} disabled={disabled} onChange={(e) => updateRow(idx, { query: e.target.value })} /></label>
          <label className="text-xs block mt-2">Image URL<input className="crm-input w-full mt-1" value={row.imageUrl || ""} disabled={disabled} onChange={(e) => updateRow(idx, { imageUrl: e.target.value })} /></label>
        </div>
      ))}
      <button type="button" className="crm-btn text-sm" disabled={disabled} onClick={() => commit([...rows, { titleEn: "Nails", titleBn: "নেলস", query: "nails" }])}>+ Add Edit box</button>
    </div>
  );
}
