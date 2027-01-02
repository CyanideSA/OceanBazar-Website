import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminApi } from "../lib/api";
import { useToast } from "./ToastProvider";
import PhotoshopGradientStopBar, {
  DEFAULT_PHOTOSHOP_EFFECT,
  buildPhotoshopEffectCss,
} from "./common/PhotoshopGradientStopBar";

const FONT_OPTIONS = [
  "Playfair Display",
  "Poppins",
  "Hind Siliguri",
  "Inter",
  "Montserrat",
  "Roboto",
  "Open Sans",
  "Lato",
  "Nunito",
  "Raleway",
  "Oswald",
  "Merriweather",
  "Bebas Neue",
];

const ANCHOR_OPTIONS = [
  ["top-left", "Top left"],
  ["top-center", "Top center"],
  ["top-right", "Top right"],
  ["center-left", "Center left"],
  ["center", "Center"],
  ["center-right", "Center right"],
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom center"],
  ["bottom-right", "Bottom right"],
];

const PLACEMENT_KEYS = new Set([
  "x",
  "y",
  "anchor",
  "align",
  "maxWidthPct",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "color",
  "bgColor",
  "borderRadius",
  "style",
]);

function uid() {
  return `ov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function rowCardClass(disabled) {
  return `rounded-lg border border-crm-border p-3 mb-3 ${disabled ? "opacity-60" : "bg-crm-bg"}`;
}

function parseRows(jsonString) {
  try {
    const p = JSON.parse(jsonString || "[]");
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function asHex(value, fallback) {
  if (typeof value !== "string") return fallback;
  const v = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return fallback;
}

function anchorTransform(anchor) {
  const key = String(anchor || "top-left").toLowerCase().replace(/[\s_]+/g, "-");
  const map = {
    "top-left": "",
    tl: "",
    "top-center": "translate(-50%, 0)",
    tc: "translate(-50%, 0)",
    "top-right": "translate(-100%, 0)",
    tr: "translate(-100%, 0)",
    "center-left": "translate(0, -50%)",
    "middle-left": "translate(0, -50%)",
    cl: "translate(0, -50%)",
    center: "translate(-50%, -50%)",
    middle: "translate(-50%, -50%)",
    cc: "translate(-50%, -50%)",
    "center-right": "translate(-100%, -50%)",
    "middle-right": "translate(-100%, -50%)",
    cr: "translate(-100%, -50%)",
    "bottom-left": "translate(0, -100%)",
    bl: "translate(0, -100%)",
    "bottom-center": "translate(-50%, -100%)",
    bc: "translate(-50%, -100%)",
    "bottom-right": "translate(-100%, -100%)",
    br: "translate(-100%, -100%)",
  };
  return map[key] || undefined;
}

function buttonChrome(overlay) {
  const styleName = String(overlay.style || "solid").toLowerCase();
  const color = overlay.color || "#4B004B";
  const bg = overlay.bgColor || "#ffffff";
  const explicit = overlay.borderRadius != null && overlay.borderRadius !== "";
  const radius = explicit ? Number(overlay.borderRadius) : styleName === "pill" ? 999 : 12;
  const borderRadius = Number.isFinite(radius) ? radius : 12;
  if (styleName === "outline") {
    return { background: "transparent", color, border: `2px solid ${color}`, borderRadius, boxShadow: "none" };
  }
  if (styleName === "ghost") {
    return { background: "transparent", color, border: "none", borderRadius, boxShadow: "none" };
  }
  return {
    background: bg,
    color,
    border: "none",
    borderRadius: styleName === "pill" && !explicit ? 999 : borderRadius,
    boxShadow: "0 4px 14px rgba(75, 0, 75, 0.18)",
  };
}

function overlayLabel(overlay) {
  return overlay.textEn || overlay.text || overlay.textBn || (overlay.type === "button" ? "Button" : "Text");
}

function visualOverlay(overlay, viewport) {
  if (viewport !== "mobile" || !overlay?.mobile || typeof overlay.mobile !== "object") return overlay;
  return { ...overlay, ...overlay.mobile, id: overlay.id, type: overlay.type };
}

function applyOverlayPatch(overlay, viewport, partial) {
  const root = {};
  const placement = {};
  Object.entries(partial).forEach(([key, value]) => {
    if (viewport === "mobile" && PLACEMENT_KEYS.has(key)) placement[key] = value;
    else root[key] = value;
  });
  const next = { ...overlay, ...root };
  if (Object.keys(placement).length) {
    next.mobile = { ...(overlay.mobile && typeof overlay.mobile === "object" ? overlay.mobile : {}), ...placement };
  }
  return next;
}

function normalizeOverlay(raw) {
  const overlay = raw && typeof raw === "object" ? { ...raw } : {};
  if (!overlay.id) overlay.id = uid();
  overlay.type = overlay.type === "button" ? "button" : "text";
  if ((overlay.textEn == null || overlay.textEn === "") && overlay.text != null) overlay.textEn = String(overlay.text);
  if (overlay.mobile && typeof overlay.mobile === "object") overlay.mobile = { ...overlay.mobile };
  else delete overlay.mobile;
  return overlay;
}

/** Migrate legacy title/subtitle/cta fields into overlays ONLY when overlays array is missing (undefined/null). */
export function normalizeSlide(row, idx = 0) {
  const base = row && typeof row === "object" ? { ...row } : {};
  if (!Array.isArray(base.overlays)) {
    const overlays = [];
    if (base.title) {
      overlays.push({
        id: `ov_legacy_title_${idx}`,
        type: "text",
        text: String(base.title),
        textEn: String(base.title),
        fontFamily: "Inter",
        fontSize: 48,
        fontWeight: 800,
        color: "#ffffff",
        x: 8,
        y: 28,
        anchor: "top-left",
        align: "left",
        maxWidthPct: 80,
      });
    }
    if (base.subtitle) {
      overlays.push({
        id: `ov_legacy_sub_${idx}`,
        type: "text",
        text: String(base.subtitle),
        textEn: String(base.subtitle),
        fontFamily: "Inter",
        fontSize: 18,
        fontWeight: 500,
        color: "#ffffff",
        x: 8,
        y: 42,
        anchor: "top-left",
        align: "left",
        maxWidthPct: 70,
      });
    }
    if (base.ctaText || base.ctaLink) {
      overlays.push({
        id: `ov_legacy_cta_${idx}`,
        type: "button",
        text: String(base.ctaText || "Shop Now"),
        textEn: String(base.ctaText || "Shop Now"),
        linkUrl: String(base.ctaLink || base.linkUrl || "/en/products"),
        style: "solid",
        fontFamily: "Inter",
        fontSize: 16,
        fontWeight: 700,
        color: "#0a5d61",
        bgColor: "#ffffff",
        borderRadius: 12,
        x: 8,
        y: 58,
        anchor: "top-left",
        align: "center",
      });
    }
    base.overlays = overlays;
  } else {
    base.overlays = base.overlays.map((overlay, oIdx) =>
      normalizeOverlay({ ...overlay, id: overlay?.id || `ov_${idx}_${oIdx}` }),
    );
  }
  if (base.sortOrder == null) base.sortOrder = idx;
  return base;
}

function ensureGoogleFonts(families) {
  if (typeof document === "undefined") return;
  const needed = [...new Set(families.filter(Boolean))];
  if (!needed.length) return;
  const id = "ob-hero-google-fonts";
  let link = document.getElementById(id);
  const familyQuery = needed
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`)
    .join("&");
  const href = `https://fonts.googleapis.com/css2?${familyQuery}&display=swap`;
  if (!link) {
    link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

function uploadErrorMessage(error) {
  const data = error?.response?.data;
  const msg = data?.error || data?.message || error?.message;
  return typeof msg === "string" && msg.trim() ? msg : "Upload failed";
}

function OverlayNode({ overlay, selected, disabled, onSelect, onMovePercent }) {
  const dragRef = useRef(null);
  const label = overlayLabel(overlay);

  const onPointerDown = (e) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(overlay.id);
    const canvas = e.currentTarget.parentElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: Number(overlay.x) || 0,
      origY: Number(overlay.y) || 0,
      w: rect.width || 1,
      h: rect.height || 1,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = ((e.clientX - drag.startX) / drag.w) * 100;
    const dy = ((e.clientY - drag.startY) / drag.h) * 100;
    const x = Math.min(100, Math.max(0, drag.origX + dx));
    const y = Math.min(100, Math.max(0, drag.origY + dy));
    onMovePercent(overlay.id, x, y);
  };

  const onPointerUp = (e) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  };

  const style = {
    left: `${Number(overlay.x) || 0}%`,
    top: `${Number(overlay.y) || 0}%`,
    transform: anchorTransform(overlay.anchor),
    fontFamily: `"${overlay.fontFamily || "Poppins"}", system-ui, sans-serif`,
    fontSize: `${Number(overlay.fontSize) || 16}px`,
    fontWeight: Number(overlay.fontWeight) || 600,
    color: overlay.color || "#4B004B",
    textAlign: overlay.align || (overlay.type === "button" ? "center" : "left"),
    maxWidth: overlay.maxWidthPct != null && overlay.maxWidthPct !== "" ? `${Number(overlay.maxWidthPct)}%` : overlay.type === "button" ? "none" : "90%",
    cursor: disabled ? "default" : "grab",
    touchAction: "none",
    userSelect: "none",
    lineHeight: 1.25,
    whiteSpace: "pre-wrap",
  };

  if (overlay.type === "button") {
    return (
      <button
        type="button"
        className={`absolute z-20 px-4 py-2 ${selected ? "ring-2 ring-crm-primary" : ""}`}
        style={{ ...style, ...buttonChrome(overlay) }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      className={`absolute z-20 ${selected ? "ring-2 ring-crm-primary rounded-sm px-1" : ""}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </div>
  );
}

function SlideEditorCard({ row, idx, total, disabled, onChange, onRemove, onMove, compactChrome = false }) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [viewport, setViewport] = useState("desktop");
  const fileRef = useRef(null);
  const slide = normalizeSlide(row, idx);
  const overlays = Array.isArray(slide.overlays) ? slide.overlays : [];
  const selected = overlays.find((overlay) => overlay.id === selectedId) || null;
  const selectedView = selected ? visualOverlay(selected, viewport) : null;
  const isVideo = slide.mediaType === "video" || Boolean(slide.videoUrl);
  const fontKey = overlays.map((overlay) => `${overlay.fontFamily || ""}|${overlay.mobile?.fontFamily || ""}`).join(",");

  useEffect(() => {
    const families = fontKey.split(",").flatMap((pair) => pair.split("|")).filter(Boolean);
    ensureGoogleFonts(families);
  }, [fontKey]);

  const patch = (partial) => onChange({ ...slide, ...partial });

  const patchOverlay = (id, partial) => {
    patch({
      overlays: overlays.map((overlay) => (overlay.id === id ? applyOverlayPatch(overlay, viewport, partial) : overlay)),
    });
  };

  const replaceOverlay = (id, nextOverlay) => {
    patch({
      overlays: overlays.map((overlay) => (overlay.id === id ? nextOverlay : overlay)),
    });
  };

  const addOverlay = (type) => {
    const next =
      type === "button"
        ? {
            id: uid(),
            type: "button",
            text: "Shop now",
            textEn: "Shop now",
            textBn: "",
            linkUrl: "/en/products",
            style: "pill",
            fontFamily: "Poppins",
            fontSize: 16,
            fontWeight: 600,
            color: "#4B004B",
            bgColor: "#ffffff",
            borderRadius: 999,
            x: 8,
            y: 62,
            anchor: "top-left",
            align: "center",
          }
        : {
            id: uid(),
            type: "text",
            text: "Your headline",
            textEn: "Your headline",
            textBn: "",
            fontFamily: "Playfair Display",
            fontSize: 40,
            fontWeight: 600,
            color: "#4B004B",
            x: 8,
            y: 28,
            anchor: "top-left",
            align: "left",
            maxWidthPct: 70,
          };
    patch({ overlays: [...overlays, next] });
    setSelectedId(next.id);
  };

  const removeOverlay = (id) => {
    const nextOverlays = overlays.filter((overlay) => overlay.id !== id);
    const partial = { overlays: nextOverlays };
    if (nextOverlays.length === 0) {
      partial.title = "";
      partial.subtitle = "";
      partial.ctaText = "";
      partial.ctaLink = "";
    }
    patch(partial);
    if (selectedId === id) setSelectedId(null);
  };

  const duplicateOverlay = (id) => {
    const source = overlays.find((overlay) => overlay.id === id);
    if (!source) return;
    const copy = {
      ...source,
      id: uid(),
      x: Math.min(96, (Number(source.x) || 0) + 4),
      y: Math.min(92, (Number(source.y) || 0) + 4),
    };
    if (source.mobile && typeof source.mobile === "object") {
      copy.mobile = { ...source.mobile };
      if (copy.mobile.x != null) copy.mobile.x = Math.min(96, Number(copy.mobile.x) + 4);
      if (copy.mobile.y != null) copy.mobile.y = Math.min(92, Number(copy.mobile.y) + 4);
    }
    patch({ overlays: [...overlays, copy] });
    setSelectedId(copy.id);
  };

  const detectAspectRatio = (file) =>
    new Promise((resolve) => {
      try {
        const objUrl = URL.createObjectURL(file);
        if (file.type.startsWith("video/")) {
          const video = document.createElement("video");
          video.preload = "metadata";
          video.onloadedmetadata = () => {
            const w = video.videoWidth || 0;
            const h = video.videoHeight || 0;
            URL.revokeObjectURL(objUrl);
            resolve(w > 0 && h > 0 ? `${w}/${h}` : "8/3");
          };
          video.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve("8/3");
          };
          video.src = objUrl;
          return;
        }
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth || 0;
          const h = img.naturalHeight || 0;
          URL.revokeObjectURL(objUrl);
          resolve(w > 0 && h > 0 ? `${w}/${h}` : "8/3");
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve("8/3");
        };
        img.src = objUrl;
      } catch {
        resolve("8/3");
      }
    });

  const uploadFile = async (file) => {
    if (!file) return;
    const fileIsVideo = file.type.startsWith("video/");
    const fileIsImage = file.type.startsWith("image/");
    if (!fileIsVideo && !fileIsImage) {
      toast.error("Upload failed", "Choose an image or video file");
      return;
    }
    setUploading(true);
    try {
      const [res, aspectRatio] = await Promise.all([
        adminApi.uploadMedia(file, "hero"),
        detectAspectRatio(file),
      ]);
      const url = res?.secureUrl || res?.url || res?.secure_url || res?.data?.url;
      if (!url) throw new Error("No URL returned");
      if (fileIsVideo) patch({ videoUrl: url, mediaType: "video", aspectRatio, fit: "cover", bgColor: "#FAF8F4" });
      else patch({ imageUrl: url, mediaType: slide.videoUrl ? slide.mediaType || "image" : "image", aspectRatio, fit: "cover", bgColor: "#FAF8F4" });
      toast.success(fileIsVideo ? "Hero video uploaded" : "Hero image uploaded");
    } catch (error) {
      toast.error("Upload failed", uploadErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const moveOverlay = (id, x, y) => {
    const current = overlays.find((overlay) => overlay.id === id);
    if (!current) return;
    const rounded = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    patch({
      overlays: overlays.map((overlay) => (overlay.id === id ? applyOverlayPatch(overlay, viewport, rounded) : overlay)),
    });
  };

  return (
    <div className={compactChrome ? "rounded-lg p-2" : rowCardClass(disabled)}>
      {!compactChrome ? (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-xs font-bold text-crm-text-bright uppercase tracking-wide">Slide {idx + 1}</span>
          <div className="flex-1" />
          <button type="button" className="crm-btn text-xs" disabled={disabled || idx === 0} onClick={() => onMove(-1)}>
            Up
          </button>
          <button type="button" className="crm-btn text-xs" disabled={disabled || idx === total - 1} onClick={() => onMove(1)}>
            Down
          </button>
          <button type="button" className="crm-btn text-xs text-crm-danger" disabled={disabled} onClick={onRemove}>
            Remove
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-2">
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className="crm-btn text-xs" disabled={disabled || uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading…" : "Upload image or video"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              disabled={disabled}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) uploadFile(file);
              }}
            />
            <button type="button" className="crm-btn text-xs" disabled={disabled} onClick={() => addOverlay("text")}>
              + Add text
            </button>
            <button type="button" className="crm-btn text-xs" disabled={disabled} onClick={() => addOverlay("button")}>
              + Add button
            </button>
            <div className="inline-flex rounded-xl border border-crm-border bg-crm-bg p-0.5" role="group" aria-label="Overlay viewport">
              {[
                ["desktop", "Desktop"],
                ["mobile", "Mobile"],
              ].map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`px-3 py-1 text-xs font-semibold rounded-lg ${viewport === mode ? "bg-crm-primary text-white" : "text-crm-text-dim"}`}
                  onClick={() => setViewport(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-2xs text-crm-text-dim">
            {viewport === "mobile"
              ? "Mobile edits use the 4:5 frame (screens under 640px). English and Bangla copy stay shared."
              : "Drag text and buttons on the 8:3 frame (1920×720). Percent positions match the storefront."}
          </p>

          <div
            className={`relative w-full overflow-hidden rounded-xl border border-crm-border select-none ${viewport === "mobile" ? "aspect-[4/5] max-w-sm mx-auto" : "aspect-[8/3]"}`}
            style={{ background: slide.bgColor || "#FAF8F4" }}
            onClick={() => setSelectedId(null)}
          >
            {isVideo && slide.videoUrl ? (
              <video
                src={slide.videoUrl}
                className="absolute inset-0 h-full w-full pointer-events-none"
                style={{
                  objectFit: slide.fit === "contain" ? "contain" : "cover",
                  objectPosition: `${Number(slide.focalX) || 50}% ${Number(slide.focalY) || 50}%`,
                }}
                muted
                playsInline
                loop
                autoPlay
              />
            ) : slide.imageUrl ? (
              <img
                src={viewport === "mobile" && slide.mobileImageUrl ? slide.mobileImageUrl : slide.imageUrl}
                alt=""
                className="absolute inset-0 h-full w-full pointer-events-none"
                style={{
                  objectFit: slide.fit === "contain" ? "contain" : "cover",
                  objectPosition: `${Number(slide.focalX) || 50}% ${Number(slide.focalY) || 50}%`,
                }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-crm-text-dim px-4 text-center">
                Upload a hero image to start designing
              </div>
            )}
            {/* Live Photoshop Gradient / Blur / Transparency Overlay Preview */}
            {(() => {
              const fx = buildPhotoshopEffectCss(slide.effect);
              if (!fx.active) return null;
              const imgForBlur = viewport === "mobile" && slide.mobileImageUrl ? slide.mobileImageUrl : slide.imageUrl;
              return (
                <>
                  {fx.hasBlur && imgForBlur && (
                    <div
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      style={fx.blurMask ? { maskImage: fx.blurMask, WebkitMaskImage: fx.blurMask } : undefined}
                    >
                      <img
                        src={imgForBlur}
                        alt=""
                        className="h-full w-full scale-[1.06]"
                        style={{
                          objectFit: slide.fit === "contain" ? "contain" : "cover",
                          objectPosition: `${Number(slide.focalX) || 50}% ${Number(slide.focalY) || 50}%`,
                          filter: `blur(${fx.blurPx}px)`,
                        }}
                      />
                      {fx.blurTintGradient && <div className="absolute inset-0" style={{ background: fx.blurTintGradient }} />}
                    </div>
                  )}
                  {fx.hasColorOverlay && fx.colorGradient && (
                    <div className="pointer-events-none absolute inset-0" style={{ background: fx.colorGradient }} />
                  )}
                </>
              );
            })()}
            {overlays.map((overlay) => (
              <OverlayNode
                key={overlay.id}
                overlay={visualOverlay(overlay, viewport)}
                selected={overlay.id === selectedId}
                disabled={disabled}
                onSelect={setSelectedId}
                onMovePercent={moveOverlay}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-crm-text-dim block">
              Media
              <select
                className="crm-input w-full mt-1"
                value={slide.mediaType || (slide.videoUrl ? "video" : "image")}
                disabled={disabled}
                onChange={(e) => patch({ mediaType: e.target.value })}
              >
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </label>
            <label className="text-xs text-crm-text-dim block">
              Image URL
              <input
                className="crm-input w-full mt-1"
                value={slide.imageUrl || ""}
                disabled={disabled}
                placeholder="https://… or /uploads/…"
                onChange={(e) => patch({ imageUrl: e.target.value })}
              />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Video URL
              <input
                className="crm-input w-full mt-1"
                value={slide.videoUrl || ""}
                disabled={disabled}
                placeholder="https://…mp4"
                onChange={(e) => patch({ videoUrl: e.target.value, mediaType: e.target.value ? "video" : slide.mediaType || "image" })}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-crm-text-dim block">
              Homepage Placement
              <select
                className="crm-input w-full mt-1"
                value={slide.slot || "all"}
                disabled={disabled}
                onChange={(e) => patch({ slot: e.target.value === "all" ? "" : e.target.value })}
              >
                <option value="all">All Hero Sections (Auto-rotate)</option>
                <option value="main">Top Main Hero</option>
                <option value="mid1">After Featured Products</option>
                <option value="mid2">After Best Rated</option>
                <option value="mid3">After Top Trending</option>
              </select>
            </label>
            <label className="text-xs text-crm-text-dim block">
              Rotation (ms, optional)
              <input
                type="number"
                min={0}
                step={500}
                className="crm-input w-full mt-1"
                value={slide.rotationMs ?? ""}
                disabled={disabled}
                placeholder="use default"
                onChange={(e) => patch({ rotationMs: e.target.value === "" ? "" : Number(e.target.value) })}
              />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Sort order
              <input
                type="number"
                className="crm-input w-full mt-1"
                value={slide.sortOrder ?? idx}
                disabled={disabled}
                onChange={(e) => patch({ sortOrder: Number(e.target.value) })}
              />
            </label>
          </div>
          <label className="text-xs text-crm-text-dim block">
            Slide click link (optional — makes whole banner clickable when no buttons are overlaid)
            <input
              className="crm-input w-full mt-1"
              value={slide.linkUrl || ""}
              disabled={disabled}
              placeholder="/en/products or /en/flash-deals"
              onChange={(e) => patch({ linkUrl: e.target.value })}
            />
          </label>

          {/* Photoshop Multi-Stop Gradient, Blur & Transparency Overlay Controls */}
          <PhotoshopGradientStopBar
            value={slide.effect || DEFAULT_PHOTOSHOP_EFFECT}
            disabled={disabled}
            showEnableToggle
            title="Hero Slide Gradient, Blur & Transparency Stops"
            onChange={(nextEffect) => patch({ effect: nextEffect })}
          />
        </div>

        <div className="xl:col-span-2 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-widest text-crm-text-dim">Selected overlay</h4>
          {!selected || !selectedView ? (
            <p className="text-sm text-crm-text-dim">Click a text or button on the preview, or add one above.</p>
          ) : (
            <div className="space-y-2 rounded-lg border border-crm-border p-3 bg-crm-bg-alt">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-crm-text-bright uppercase">
                  {selected.type}
                  {viewport === "mobile" ? " · mobile" : ""}
                </span>
                <div className="flex gap-1">
                  <button type="button" className="crm-btn text-xs" disabled={disabled} onClick={() => duplicateOverlay(selected.id)}>
                    Duplicate
                  </button>
                  <button type="button" className="crm-btn text-xs text-crm-danger" disabled={disabled} onClick={() => removeOverlay(selected.id)}>
                    Delete
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-crm-text-dim block">
                  English
                  <input
                    className="crm-input w-full mt-1"
                    value={selected.textEn ?? selected.text ?? ""}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { textEn: e.target.value, text: e.target.value })}
                  />
                </label>
                <label className="text-xs text-crm-text-dim block">
                  Bangla
                  <input
                    className="crm-input w-full mt-1"
                    value={selected.textBn ?? ""}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { textBn: e.target.value })}
                  />
                </label>
              </div>
              {selected.type === "button" ? (
                <>
                  <label className="text-xs text-crm-text-dim block">
                    Button link
                    <input
                      className="crm-input w-full mt-1"
                      value={selected.linkUrl || ""}
                      disabled={disabled}
                      placeholder="/en/products or https://…"
                      onChange={(e) => patchOverlay(selected.id, { linkUrl: e.target.value })}
                    />
                  </label>
                  <label className="text-xs text-crm-text-dim block">
                    Button style
                    <select
                      className="crm-input w-full mt-1"
                      value={selectedView.style || "solid"}
                      disabled={disabled}
                      onChange={(e) => patchOverlay(selected.id, { style: e.target.value })}
                    >
                      <option value="solid">Solid</option>
                      <option value="outline">Outline</option>
                      <option value="ghost">Ghost</option>
                      <option value="pill">Pill</option>
                    </select>
                  </label>
                </>
              ) : null}
              <label className="text-xs text-crm-text-dim block">
                Font
                <select
                  className="crm-input w-full mt-1"
                  value={selectedView.fontFamily || "Poppins"}
                  disabled={disabled}
                  onChange={(e) => patchOverlay(selected.id, { fontFamily: e.target.value })}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font} value={font} style={{ fontFamily: font }}>
                      {font}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-crm-text-dim block">
                  Font size
                  <input
                    type="number"
                    min={10}
                    max={120}
                    className="crm-input w-full mt-1"
                    value={selectedView.fontSize ?? 16}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { fontSize: Number(e.target.value) })}
                  />
                </label>
                <label className="text-xs text-crm-text-dim block">
                  Weight
                  <select
                    className="crm-input w-full mt-1"
                    value={selectedView.fontWeight ?? 600}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { fontWeight: Number(e.target.value) })}
                  >
                    {[400, 500, 600, 700, 800].map((weight) => (
                      <option key={weight} value={weight}>
                        {weight}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-crm-text-dim block">
                  Text color
                  <input
                    type="color"
                    className="crm-input w-full mt-1 h-10 p-1"
                    value={asHex(selectedView.color, "#4B004B")}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { color: e.target.value })}
                  />
                </label>
                {selected.type === "button" ? (
                  <label className="text-xs text-crm-text-dim block">
                    Button background
                    <input
                      type="color"
                      className="crm-input w-full mt-1 h-10 p-1"
                      value={asHex(selectedView.bgColor, "#ffffff")}
                      disabled={disabled}
                      onChange={(e) => patchOverlay(selected.id, { bgColor: e.target.value })}
                    />
                  </label>
                ) : (
                  <label className="text-xs text-crm-text-dim block">
                    Max width %
                    <input
                      type="number"
                      min={8}
                      max={100}
                      className="crm-input w-full mt-1"
                      value={selectedView.maxWidthPct ?? 90}
                      disabled={disabled}
                      onChange={(e) => patchOverlay(selected.id, { maxWidthPct: Number(e.target.value) })}
                    />
                  </label>
                )}
              </div>
              {selected.type === "button" ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-crm-text-dim block">
                    Corner radius
                    <input
                      type="number"
                      min={0}
                      max={999}
                      className="crm-input w-full mt-1"
                      value={selectedView.borderRadius ?? (selectedView.style === "pill" ? 999 : 12)}
                      disabled={disabled}
                      onChange={(e) => patchOverlay(selected.id, { borderRadius: Number(e.target.value) })}
                    />
                  </label>
                  <label className="text-xs text-crm-text-dim block">
                    Max width %
                    <input
                      type="number"
                      min={8}
                      max={100}
                      className="crm-input w-full mt-1"
                      value={selectedView.maxWidthPct ?? ""}
                      disabled={disabled}
                      placeholder="hug text"
                      onChange={(e) => patchOverlay(selected.id, { maxWidthPct: e.target.value === "" ? "" : Number(e.target.value) })}
                    />
                  </label>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-crm-text-dim block">
                  Anchor
                  <select
                    className="crm-input w-full mt-1"
                    value={selectedView.anchor || "top-left"}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { anchor: e.target.value })}
                  >
                    {ANCHOR_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-crm-text-dim block">
                  Align
                  <select
                    className="crm-input w-full mt-1"
                    value={selectedView.align || (selected.type === "button" ? "center" : "left")}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { align: e.target.value })}
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-crm-text-dim block">
                  X %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    className="crm-input w-full mt-1"
                    value={selectedView.x ?? 0}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { x: Number(e.target.value) })}
                  />
                </label>
                <label className="text-xs text-crm-text-dim block">
                  Y %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    className="crm-input w-full mt-1"
                    value={selectedView.y ?? 0}
                    disabled={disabled}
                    onChange={(e) => patchOverlay(selected.id, { y: Number(e.target.value) })}
                  />
                </label>
              </div>
              {viewport === "mobile" ? (
                <button
                  type="button"
                  className="crm-btn text-xs"
                  disabled={disabled || !selected.mobile}
                  onClick={() => {
                    const next = { ...selected };
                    delete next.mobile;
                    replaceOverlay(selected.id, next);
                  }}
                >
                  Clear mobile overrides
                </button>
              ) : null}
            </div>
          )}

          <div className="space-y-1">
            <p className="text-2xs text-crm-text-dim uppercase font-bold tracking-wide">Overlays on this slide</p>
            {overlays.length === 0 ? (
              <p className="text-xs text-crm-text-dim">None yet — add text or a button.</p>
            ) : (
              <ul className="space-y-1">
                {overlays.map((overlay) => (
                  <li key={overlay.id} className="flex gap-1">
                    <button
                      type="button"
                      className={`flex-1 text-left text-xs rounded-md px-2 py-1.5 border ${overlay.id === selectedId ? "border-crm-primary bg-crm-primary/10" : "border-crm-border bg-crm-bg"}`}
                      onClick={() => setSelectedId(overlay.id)}
                    >
                      <span className="font-semibold uppercase text-crm-text-dim mr-2">{overlay.type}</span>
                      {overlayLabel(overlay).slice(0, 40)}
                    </button>
                    <button type="button" className="crm-btn text-2xs px-2" disabled={disabled} onClick={() => duplicateOverlay(overlay.id)}>
                      Copy
                    </button>
                    <button type="button" className="crm-btn text-2xs px-2 text-crm-danger" disabled={disabled} onClick={() => removeOverlay(overlay.id)}>
                      Del
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HeroSlidesRowEditor({ jsonString, onJsonChange, disabled }) {
  const rows = useMemo(() => parseRows(jsonString).map((row, index) => normalizeSlide(row, index)), [jsonString]);
  const [expandedIdx, setExpandedIdx] = useState(null);

  const commit = useCallback(
    (next) => {
      onJsonChange(JSON.stringify(next, null, 2));
    },
    [onJsonChange],
  );

  const updateRow = (idx, nextRow) => {
    commit(rows.map((row, index) => (index === idx ? nextRow : row)));
  };

  const addRow = () => {
    const nextIdx = rows.length;
    commit([
      ...rows,
      normalizeSlide(
        {
          mediaType: "image",
          imageUrl: "",
          videoUrl: "",
          linkUrl: "",
          sortOrder: rows.length,
          rotationMs: "",
          overlays: [
            {
              id: uid(),
              type: "text",
              text: "Your headline",
              textEn: "Your headline",
              textBn: "",
              fontFamily: "Playfair Display",
              fontSize: 48,
              fontWeight: 600,
              color: "#4B004B",
              x: 8,
              y: 28,
              anchor: "top-left",
              align: "left",
              maxWidthPct: 70,
            },
            {
              id: uid(),
              type: "button",
              text: "Shop now",
              textEn: "Shop now",
              textBn: "",
              linkUrl: "/en/products",
              style: "pill",
              fontFamily: "Poppins",
              fontSize: 16,
              fontWeight: 600,
              color: "#4B004B",
              bgColor: "#ffffff",
              borderRadius: 999,
              x: 8,
              y: 58,
              anchor: "top-left",
              align: "center",
            },
          ],
        },
        rows.length,
      ),
    ]);
    setExpandedIdx(nextIdx);
  };

  const removeRow = (idx) => {
    commit(rows.filter((_, index) => index !== idx));
    setExpandedIdx((current) => {
      if (current == null) return null;
      if (current === idx) return null;
      if (current > idx) return current - 1;
      return current;
    });
  };

  const move = (idx, dir) => {
    const nextIndex = idx + dir;
    if (nextIndex < 0 || nextIndex >= rows.length) return;
    const next = [...rows];
    [next[idx], next[nextIndex]] = [next[nextIndex], next[idx]];
    commit(next.map((row, index) => ({ ...row, sortOrder: index })));
    setExpandedIdx((current) => {
      if (current === idx) return nextIndex;
      if (current === nextIndex) return idx;
      return current;
    });
  };

  const slideLabel = (row, index) => {
    const overlays = Array.isArray(row.overlays) ? row.overlays : [];
    const textOverlay = overlays.find((overlay) => overlay.type === "text" && (overlay.textEn || overlay.text || overlay.textBn));
    return (textOverlay?.textEn || textOverlay?.text || textOverlay?.textBn || row.title || `Slide ${index + 1}`).slice(0, 48);
  };

  const currentTransition = rows[0]?.transition || "slide";
  const setAllTransitions = (nextTransition) => {
    if (!rows.length) return;
    commit(rows.map((row) => ({ ...row, transition: nextTransition })));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-crm-border bg-crm-bg-alt/60 px-3.5 py-2.5">
        <div>
          <p className="text-xs font-bold text-crm-text-bright">Desktop Hero Transition Effect</p>
          <p className="text-[11px] text-crm-text-dim">
            Customize how desktop hero slides transition (phone view keeps smooth touch swipe).
          </p>
        </div>
        <select
          className="crm-input h-9 w-full sm:w-56 text-xs font-semibold"
          value={currentTransition}
          disabled={disabled || rows.length === 0}
          onChange={(e) => setAllTransitions(e.target.value)}
        >
          <option value="slide">Slide (Horizontal Glide)</option>
          <option value="fade">Fade (Luxury Crossfade)</option>
          <option value="zoom">Zoom (Cinema Ken Burns)</option>
          <option value="flip">3D Flip (Perspective)</option>
          <option value="coverflow">Coverflow (Depth Slide)</option>
        </select>
      </div>
      <p className="text-xs text-crm-text-dim">
        Place headline text and buttons anywhere on the hero. Expand a slide to edit the 8:3 canvas (mobile 4:5).
      </p>
      {rows.length === 0 ? <p className="text-sm text-crm-text-dim py-2">No slides yet.</p> : null}
      <ul className="divide-y divide-crm-border rounded-xl border border-crm-border overflow-hidden bg-crm-bg-alt/40">
        {rows.map((row, idx) => {
          const open = expandedIdx === idx;
          const overlays = Array.isArray(row.overlays) ? row.overlays : [];
          return (
            <li key={row.id || `slide-${idx}`} className="bg-crm-bg">
              <div className="flex items-center gap-3 px-3 py-2.5">
                <button
                  type="button"
                  className="flex flex-1 min-w-0 items-center gap-3 text-left"
                  onClick={() => setExpandedIdx(open ? null : idx)}
                >
                  <div className="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-crm-border bg-[#FAF8F4]">
                    {row.imageUrl ? (
                      <img src={row.imageUrl} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-2xs text-crm-text-muted">No image</div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-crm-text-bright truncate">{slideLabel(row, idx)}</p>
                    <p className="text-2xs text-crm-text-dim">
                      #{idx + 1} · {overlays.length} overlay{overlays.length === 1 ? "" : "s"}
                      {!row.imageUrl && !row.videoUrl ? " · needs media" : ""}
                    </p>
                  </div>
                  <span className="text-xs text-crm-primary font-semibold shrink-0">{open ? "Collapse" : "Edit"}</span>
                </button>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="crm-btn text-2xs px-2 py-1" disabled={disabled || idx === 0} onClick={() => move(idx, -1)}>
                    ↑
                  </button>
                  <button type="button" className="crm-btn text-2xs px-2 py-1" disabled={disabled || idx === rows.length - 1} onClick={() => move(idx, 1)}>
                    ↓
                  </button>
                  <button type="button" className="crm-btn text-2xs px-2 py-1 text-crm-danger" disabled={disabled} onClick={() => removeRow(idx)}>
                    ✕
                  </button>
                </div>
              </div>
              {open ? (
                <div className="border-t border-crm-border px-2 pb-3 pt-1 bg-crm-bg-alt/30">
                  <SlideEditorCard
                    row={row}
                    idx={idx}
                    total={rows.length}
                    disabled={disabled}
                    onChange={(next) => updateRow(idx, next)}
                    onRemove={() => removeRow(idx)}
                    onMove={(dir) => move(idx, dir)}
                    compactChrome
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <button type="button" className="crm-btn-primary text-sm mt-2" disabled={disabled} onClick={addRow}>
        + Add hero slide
      </button>
    </div>
  );
}

export function TestimonialsRowEditor({ jsonString, onJsonChange, disabled }) {
  const toast = useToast();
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
    commit([
      ...rows,
      {
        id: uid(),
        name: "",
        nameBn: "",
        title: "",
        titleEn: "",
        titleBn: "",
        quote: "",
        quoteEn: "",
        quoteBn: "",
        city: "",
        rating: 5,
        verified: true,
        avatarUrl: "",
        productId: "",
        enabled: true,
        sortOrder: rows.length,
      },
    ]);
  };

  const removeRow = (idx) => {
    commit(rows.filter((_, i) => i !== idx).map((r, i) => ({ ...r, sortOrder: i })));
  };

  const move = (idx, dir) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next.map((r, i) => ({ ...r, sortOrder: i })));
  };

  const uploadAvatar = async (idx, file) => {
    if (!file) return;
    try {
      const res = await adminApi.uploadMedia(file, "testimonials");
      const url = res?.secureUrl || res?.url || res?.secure_url || res?.data?.url;
      if (!url) throw new Error("No URL");
      updateRow(idx, { avatarUrl: url });
      toast.success("Avatar uploaded");
    } catch (error) {
      toast.error("Upload failed", uploadErrorMessage(error));
    }
  };

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-crm-text-dim">
          No testimonials yet. Add a row or paste JSON below.
        </p>
      ) : null}
      {rows.map((row, idx) => (
        <div key={row.id || idx} className={rowCardClass(disabled)}>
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
            <label className="crm-btn text-xs cursor-pointer">
              Upload avatar
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={disabled}
                onChange={(e) => {
                  uploadAvatar(idx, e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="text-xs text-crm-text-dim block">
              Name (EN)
              <input className="crm-input w-full mt-1" value={row.name || ""} onChange={(e) => updateRow(idx, { name: e.target.value })} disabled={disabled} />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Name (BN)
              <input className="crm-input w-full mt-1" value={row.nameBn || ""} onChange={(e) => updateRow(idx, { nameBn: e.target.value })} disabled={disabled} />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Title EN
              <input className="crm-input w-full mt-1" value={row.titleEn || row.title || ""} onChange={(e) => updateRow(idx, { titleEn: e.target.value, title: e.target.value })} disabled={disabled} />
            </label>
            <label className="text-xs text-crm-text-dim block">
              Title BN
              <input className="crm-input w-full mt-1" value={row.titleBn || ""} onChange={(e) => updateRow(idx, { titleBn: e.target.value })} disabled={disabled} />
            </label>
          </div>
          <label className="text-xs text-crm-text-dim block mt-2">
            Quote EN
            <textarea
              className="crm-input w-full mt-1 min-h-[64px]"
              value={row.quoteEn || row.quote || row.comment || ""}
              onChange={(e) => updateRow(idx, { quoteEn: e.target.value, quote: e.target.value, comment: undefined })}
              disabled={disabled}
            />
          </label>
          <label className="text-xs text-crm-text-dim block mt-2">
            Quote BN
            <textarea
              className="crm-input w-full mt-1 min-h-[64px]"
              value={row.quoteBn || ""}
              onChange={(e) => updateRow(idx, { quoteBn: e.target.value })}
              disabled={disabled}
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
            <label className="text-xs text-crm-text-dim block">
              City
              <input className="crm-input w-full mt-1" value={row.city || ""} onChange={(e) => updateRow(idx, { city: e.target.value })} disabled={disabled} />
            </label>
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
            <label className="text-xs text-crm-text-dim block">
              Product ID (optional)
              <input className="crm-input w-full mt-1" value={row.productId || ""} onChange={(e) => updateRow(idx, { productId: e.target.value })} disabled={disabled} placeholder="8-char product id" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
            <label className="text-xs text-crm-text-dim block self-end">
              <span className="flex items-center gap-2 mt-5">
                <input type="checkbox" checked={row.verified !== false} onChange={(e) => updateRow(idx, { verified: e.target.checked })} disabled={disabled} />
                Verified
              </span>
            </label>
            <label className="text-xs text-crm-text-dim block self-end">
              <span className="flex items-center gap-2 mt-5">
                <input type="checkbox" checked={row.enabled !== false} onChange={(e) => updateRow(idx, { enabled: e.target.checked })} disabled={disabled} />
                Enabled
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

function blankWelcomePopup(sortOrder = 0) {
  return {
    id: `popup-${Date.now()}`,
    enabled: true,
    type: "welcome",
    title: "",
    titleBn: "",
    body: "",
    bodyBn: "",
    imageUrl: "",
    buttonLabel: "Shop now",
    buttonLabelBn: "",
    buttonAction: "link",
    buttonUrl: "/products",
    couponCode: "",
    showToLoggedIn: false,
    delayMs: 1200,
    startsAt: "",
    endsAt: "",
    sortOrder,
  };
}

function toDatetimeLocal(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 16);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function WelcomePopupsRowEditor({ jsonString, onJsonChange, disabled }) {
  const toast = useToast();
  const [uploadingId, setUploadingId] = useState(null);
  const { rows, commit, updateRow, move } = useRows(jsonString, onJsonChange, () => blankWelcomePopup());

  const patchRow = (idx, patch) => {
    const current = rows[idx] || {};
    const type = patch.type || (current.type === "promo" ? "promo" : "welcome");
    updateRow(idx, {
      ...patch,
      type,
      showToLoggedIn: type === "welcome" ? false : (patch.showToLoggedIn ?? current.showToLoggedIn ?? false),
    });
  };

  const uploadImage = async (idx, file) => {
    if (!file || disabled) return;
    const id = rows[idx]?.id || String(idx);
    setUploadingId(id);
    try {
      const res = await adminApi.uploadMedia(file, "storefront-popups");
      const url = res?.secureUrl || res?.url || res?.secure_url || res?.data?.url;
      if (!url) throw new Error("No URL returned");
      patchRow(idx, { imageUrl: url });
      toast.success("Popup image uploaded");
    } catch (error) {
      toast.error("Upload failed", error?.response?.data?.error || error?.message || "Try again");
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div>
      <p className="text-xs text-crm-text-dim mb-2">
        Welcome popups stay hidden for logged-in customers. Promo popups can show to them. Bangla fields are used when the storefront locale is bn.
      </p>
      {rows.map((row, idx) => {
        const type = row.type === "promo" ? "promo" : "welcome";
        const busy = uploadingId === (row.id || String(idx));
        return (
          <div key={row.id || idx} className={rowCardClass(disabled)}>
            <RowMoves idx={idx} rows={rows} move={move} remove={(i) => commit(rows.filter((_, n) => n !== i))} disabled={disabled} />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs">Type
                <select className="crm-input w-full mt-1" value={type} disabled={disabled} onChange={(e) => patchRow(idx, { type: e.target.value === "promo" ? "promo" : "welcome" })}>
                  <option value="welcome">Welcome</option>
                  <option value="promo">Promo</option>
                </select>
              </label>
              <label className="text-xs">Delay (ms)
                <input type="number" min={0} className="crm-input w-full mt-1" value={row.delayMs ?? 1200} disabled={disabled} onChange={(e) => patchRow(idx, { delayMs: Number(e.target.value) || 0 })} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <label className="text-xs">Title (EN)<input className="crm-input w-full mt-1" value={row.title || ""} disabled={disabled} onChange={(e) => patchRow(idx, { title: e.target.value })} /></label>
              <label className="text-xs">Title (BN)<input className="crm-input w-full mt-1" value={row.titleBn || ""} disabled={disabled} onChange={(e) => patchRow(idx, { titleBn: e.target.value })} /></label>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <label className="text-xs">Body (EN)<textarea className="crm-input w-full mt-1" rows={2} value={row.body || ""} disabled={disabled} onChange={(e) => patchRow(idx, { body: e.target.value })} /></label>
              <label className="text-xs">Body (BN)<textarea className="crm-input w-full mt-1" rows={2} value={row.bodyBn || ""} disabled={disabled} onChange={(e) => patchRow(idx, { bodyBn: e.target.value })} /></label>
            </div>
            <label className="text-xs block mt-2">Image
              <div className="flex gap-2 mt-1">
                <input className="crm-input flex-1" value={row.imageUrl || ""} disabled={disabled} placeholder="Image URL" onChange={(e) => patchRow(idx, { imageUrl: e.target.value })} />
                <label className="crm-btn text-xs inline-flex items-center cursor-pointer">
                  {busy ? "Uploading…" : "Upload"}
                  <input type="file" accept="image/*" className="hidden" disabled={disabled || busy} onChange={(e) => { uploadImage(idx, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
            </label>
            {row.imageUrl ? (
              <img src={row.imageUrl} alt="" className="mt-2 max-h-36 w-full rounded-lg object-contain bg-crm-bg border border-crm-border" />
            ) : null}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <label className="text-xs">Button (EN)<input className="crm-input w-full mt-1" value={row.buttonLabel || ""} disabled={disabled} onChange={(e) => patchRow(idx, { buttonLabel: e.target.value })} /></label>
              <label className="text-xs">Button (BN)<input className="crm-input w-full mt-1" value={row.buttonLabelBn || ""} disabled={disabled} onChange={(e) => patchRow(idx, { buttonLabelBn: e.target.value })} /></label>
            </div>
            <label className="text-xs block mt-2">Link<input className="crm-input w-full mt-1" value={row.buttonUrl || ""} disabled={disabled} onChange={(e) => patchRow(idx, { buttonUrl: e.target.value, buttonAction: "link" })} /></label>
            <label className="text-xs block mt-2">Coupon code<input className="crm-input w-full mt-1 font-mono" value={row.couponCode || ""} disabled={disabled} placeholder="WELCOME10" onChange={(e) => patchRow(idx, { couponCode: e.target.value.trim() })} /></label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <label className="text-xs">Starts
                <input type="datetime-local" className="crm-input w-full mt-1" value={toDatetimeLocal(row.startsAt)} disabled={disabled} onChange={(e) => patchRow(idx, { startsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} />
              </label>
              <label className="text-xs">Ends
                <input type="datetime-local" className="crm-input w-full mt-1" value={toDatetimeLocal(row.endsAt)} disabled={disabled} onChange={(e) => patchRow(idx, { endsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} />
              </label>
            </div>
            <div className="flex flex-wrap gap-4 mt-2">
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={row.enabled !== false} disabled={disabled} onChange={(e) => patchRow(idx, { enabled: e.target.checked })} /> Active</label>
              {type === "welcome" ? (
                <span className="text-xs text-crm-text-dim">Hidden for logged-in customers</span>
              ) : (
                <label className="text-xs flex items-center gap-2">
                  <input type="checkbox" checked={Boolean(row.showToLoggedIn)} disabled={disabled} onChange={(e) => patchRow(idx, { showToLoggedIn: e.target.checked, type: "promo" })} />
                  Show to logged-in customers
                </label>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" className="crm-btn text-sm" disabled={disabled} onClick={() => commit([...rows, blankWelcomePopup(rows.length)])}>+ Add popup</button>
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
