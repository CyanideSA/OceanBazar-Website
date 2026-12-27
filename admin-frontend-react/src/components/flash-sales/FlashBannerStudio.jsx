import React, { useRef, useState } from "react";
import { FiImage, FiSliders, FiUpload, FiRotateCcw, FiDroplet, FiClock } from "react-icons/fi";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";

export const DEFAULT_FLASH_BANNER_CONFIG = {
  imageUrl: "",
  imageFit: "cover",
  imageFocalX: 50,
  imageFocalY: 50,
  effectMode: "blur", // 'blur' | 'transparency'
  effectType: "linear", // 'linear' | 'radial' | 'uniform'
  direction: "to right", // 'to right' | 'to left' | 'to bottom' | 'to top' | '135deg' | '45deg' | 'custom'
  angle: 90,
  radialX: 30,
  radialY: 50,
  intensity: 45, // 0..100
  gradientStart: 0, // 0..100
  gradientEnd: 75, // 0..100
  tintColor: "#3A003A",
  badgeTextColor: "#FDE047",
  badgeBgColor: "#1F001F",
  badgeBorderColor: "#FDE047",
  titleColor: "#FFFFFF",
  subtitleColor: "#FCE7F3",
  endsInLabelColor: "#F2E4C6",
  timerStyle: "glass", // 'glass' | 'solid' | 'outline' | 'pill' | 'minimal' | 'gold'
  timerBoxBg: "#140014",
  timerBoxBorder: "#F2E4C6",
  timerDigitColor: "#FFFFFF",
  timerUnitColor: "#FDE047",
  timerColonColor: "#FDE047",
};

function hexToRgba(hex, alpha, fallback = "58, 0, 58") {
  const clean = String(hex || "").trim().replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(${fallback}, ${alpha})`;
}

const DIRECTION_OPTIONS = [
  { value: "to right", label: "Left → Right" },
  { value: "to left", label: "Right → Left" },
  { value: "to bottom", label: "Top → Bottom" },
  { value: "to top", label: "Bottom → Top" },
  { value: "135deg", label: "Diagonal ↘" },
  { value: "45deg", label: "Diagonal ↗" },
  { value: "custom", label: "Custom Angle (°)" },
];

const TIMER_STYLES = [
  { value: "glass", label: "Glass Cards" },
  { value: "solid", label: "Solid Block" },
  { value: "outline", label: "Neon Outline" },
  { value: "pill", label: "Rounded Pill" },
  { value: "gold", label: "Luxury Gold" },
  { value: "minimal", label: "Minimal Flat" },
];

function ColorField({ label, value, onChange, disabled }) {
  return (
    <label className="block text-[11px] font-semibold text-crm-text-dim">
      <span>{label}</span>
      <div className="mt-1 flex items-center gap-1.5">
        <input
          type="color"
          disabled={disabled}
          value={/^#[0-9a-fA-F]{6}$/.test(value || "") ? value : "#4B004B"}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 shrink-0 cursor-pointer rounded border border-crm-border bg-transparent"
        />
        <input
          type="text"
          disabled={disabled}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className="crm-input h-8 flex-1 font-mono text-xs"
        />
      </div>
    </label>
  );
}

/**
 * Photoshop-Grade Flash Sale Banner Customizer:
 * - Banner image upload + positioning
 * - Blur Mode vs Transparency Mode toggle
 * - Linear / Radial / Uniform gradient mask + direction + angle + Photoshop start/end stops + 0–100% intensity
 * - Full text color pickers + Timer style presets & color pickers
 * - Live real-time storefront preview
 */
export default function FlashBannerStudio({
  config,
  campaignName,
  bannerText,
  bannerColor,
  onChange,
  disabled,
}) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const cfg = { ...DEFAULT_FLASH_BANNER_CONFIG, ...(config && typeof config === "object" ? config : {}) };
  const patch = (partial) => onChange({ ...cfg, ...partial });

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadMedia(file, "flash-banners");
      const url = res?.url || res?.secure_url || res?.data?.url;
      if (!url) throw new Error("Upload succeeded without URL");
      patch({ imageUrl: url });
      toast.success("Flash banner image uploaded");
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Banner upload failed");
    } finally {
      setUploading(false);
    }
  };

  // Live preview computed CSS (identical to storefront HomeFlashDealsSection)
  const hasImage = Boolean(cfg.imageUrl && String(cfg.imageUrl).trim());
  const intensity = Math.max(0, Math.min(100, Number(cfg.intensity ?? 45)));
  const gStart = Math.max(0, Math.min(100, Number(cfg.gradientStart ?? 0)));
  const gEnd = Math.max(0, Math.min(100, Number(cfg.gradientEnd ?? 75)));
  const dir = cfg.direction === "custom" ? `${Number(cfg.angle) || 90}deg` : cfg.direction || "to right";
  const blurPx = Math.round((intensity / 100) * 28 * 10) / 10;
  const alpha = Math.round((intensity / 100) * 100) / 100;

  const blurMask =
    cfg.effectType === "uniform"
      ? undefined
      : cfg.effectType === "radial"
        ? `radial-gradient(circle at ${cfg.radialX}% ${cfg.radialY}%, rgba(0,0,0,1) ${gStart}%, rgba(0,0,0,0) ${gEnd}%)`
        : `linear-gradient(${dir}, rgba(0,0,0,1) ${gStart}%, rgba(0,0,0,0) ${gEnd}%)`;

  const transparencyBg =
    cfg.effectType === "uniform"
      ? hexToRgba(cfg.tintColor, alpha)
      : cfg.effectType === "radial"
        ? `radial-gradient(circle at ${cfg.radialX}% ${cfg.radialY}%, ${hexToRgba(cfg.tintColor, alpha)} ${gStart}%, ${hexToRgba(cfg.tintColor, 0)} ${gEnd}%)`
        : `linear-gradient(${dir}, ${hexToRgba(cfg.tintColor, alpha)} ${gStart}%, ${hexToRgba(cfg.tintColor, 0)} ${gEnd}%)`;

  const timerBoxStyle = (() => {
    switch (cfg.timerStyle) {
      case "solid":
        return { backgroundColor: cfg.timerBoxBg, border: `1px solid ${cfg.timerBoxBorder}`, borderRadius: 12 };
      case "outline":
        return { backgroundColor: "transparent", border: `2px solid ${cfg.timerBoxBorder}`, borderRadius: 12 };
      case "pill":
        return { backgroundColor: hexToRgba(cfg.timerBoxBg, 0.72), border: `1.5px solid ${cfg.timerBoxBorder}`, borderRadius: 999 };
      case "minimal":
        return { backgroundColor: "transparent", border: "none", borderRadius: 8 };
      case "gold":
        return { background: "linear-gradient(145deg,#4B004B,#240024)", border: `1.5px solid ${cfg.timerBoxBorder}`, borderRadius: 14 };
      default:
        return { backgroundColor: hexToRgba(cfg.timerBoxBg, 0.42), border: `1px solid ${hexToRgba(cfg.timerBoxBorder, 0.48)}`, borderRadius: 14 };
    }
  })();

  return (
    <div className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crm-border pb-3">
        <div className="flex items-center gap-2">
          <FiSliders className="text-crm-primary" />
          <div>
            <h3 className="text-sm font-bold text-crm-text-bright">Flash Banner Studio (Photoshop Effects &amp; Colors)</h3>
            <p className="text-[11px] text-crm-text-dim">
              Upload a custom banner, tune gradient blur or transparency, and customize every text &amp; countdown color.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...DEFAULT_FLASH_BANNER_CONFIG })}
          className="crm-btn text-xs flex items-center gap-1"
        >
          <FiRotateCcw size={12} /> Reset Style
        </button>
      </div>

      {/* LIVE REAL-TIME PREVIEW */}
      <div
        className="relative overflow-hidden rounded-[20px] border border-[#F2E4C6]/45 px-5 py-5 shadow-lg"
        style={{
          background: hasImage
            ? "#240024"
            : `linear-gradient(105deg, #3A003A 0%, ${bannerColor || "#7C027C"} 46%, #D9266E 88%, #F97316 100%)`,
        }}
      >
        {hasImage && (
          <img
            src={cfg.imageUrl}
            alt="Preview"
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ objectFit: cfg.imageFit || "cover", objectPosition: `${cfg.imageFocalX}% ${cfg.imageFocalY}%` }}
          />
        )}
        {hasImage && cfg.effectMode === "blur" && blurPx > 0 && (
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={blurMask ? { maskImage: blurMask, WebkitMaskImage: blurMask } : undefined}
          >
            <img
              src={cfg.imageUrl}
              alt=""
              className="h-full w-full scale-[1.08]"
              style={{
                objectFit: cfg.imageFit || "cover",
                objectPosition: `${cfg.imageFocalX}% ${cfg.imageFocalY}%`,
                filter: `blur(${blurPx}px)`,
              }}
            />
            <div className="absolute inset-0" style={{ backgroundColor: hexToRgba(cfg.tintColor, Math.min(0.45, alpha * 0.45)) }} />
          </div>
        )}
        {cfg.effectMode === "transparency" && alpha > 0 && (
          <div className="pointer-events-none absolute inset-0" style={{ background: transparencyBg }} />
        )}

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest"
              style={{
                color: cfg.badgeTextColor,
                backgroundColor: hexToRgba(cfg.badgeBgColor, 0.55),
                border: `1px solid ${hexToRgba(cfg.badgeBorderColor, 0.65)}`,
              }}
            >
              ⚡ LIVE FLASH DEALS
            </span>
            <p className="mt-2 font-serif text-xl font-black sm:text-2xl" style={{ color: cfg.titleColor }}>
              {campaignName || "New campaign"}
            </p>
            {bannerText ? (
              <p className="mt-0.5 text-xs font-medium" style={{ color: cfg.subtitleColor }}>
                {bannerText}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: cfg.endsInLabelColor }}>
              Ends in:
            </span>
            {[
              { v: "04", l: "DAYS" },
              { v: "09", l: "HRS" },
              { v: "47", l: "MIN" },
              { v: "02", l: "SEC" },
            ].map((b, i) => (
              <React.Fragment key={b.l}>
                <div className="flex min-w-[44px] flex-col items-center px-2 py-1.5" style={timerBoxStyle}>
                  <span className="font-mono text-sm font-black leading-none" style={{ color: cfg.timerDigitColor }}>
                    {b.v}
                  </span>
                  <span className="mt-0.5 text-[8px] font-extrabold" style={{ color: cfg.timerUnitColor }}>
                    {b.l}
                  </span>
                </div>
                {i < 3 && <span className="text-sm font-black" style={{ color: cfg.timerColonColor }}>:</span>}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* 1. BANNER IMAGE UPLOAD */}
      <div className="space-y-2 rounded-lg border border-crm-border/80 bg-crm-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-crm-text-bright">
            <FiImage /> Background Banner Image
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileRef.current?.click()}
              className="crm-btn text-xs flex items-center gap-1.5"
            >
              <FiUpload size={12} /> {uploading ? "Uploading…" : "Upload Banner"}
            </button>
            {cfg.imageUrl ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => patch({ imageUrl: "" })}
                className="crm-btn text-xs text-crm-danger"
              >
                Remove Image
              </button>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) handleUpload(f);
              }}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            disabled={disabled}
            value={cfg.imageUrl || ""}
            onChange={(e) => patch({ imageUrl: e.target.value })}
            className="crm-input sm:col-span-2 text-xs font-mono"
            placeholder="Paste banner image URL or click Upload Banner…"
          />
          <select
            disabled={disabled}
            value={cfg.imageFit || "cover"}
            onChange={(e) => patch({ imageFit: e.target.value })}
            className="crm-input text-xs"
          >
            <option value="cover">Cover (Fill Banner)</option>
            <option value="contain">Contain (Fit Inside)</option>
          </select>
        </div>
        {hasImage && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Image Focal X: {cfg.imageFocalX}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.imageFocalX}
                onChange={(e) => patch({ imageFocalX: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Image Focal Y: {cfg.imageFocalY}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.imageFocalY}
                onChange={(e) => patch({ imageFocalY: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
          </div>
        )}
      </div>

      {/* 2. PHOTOSHOP BLUR vs TRANSPARENCY CONTROLS */}
      <div className="space-y-3 rounded-lg border border-crm-border/80 bg-crm-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-crm-text-bright">
            <FiDroplet /> Effect Mode (Blur vs Transparency)
          </span>
          {/* Toggle Switch between Blur Mode & Transparency Mode */}
          <div className="inline-flex rounded-xl border border-crm-border bg-crm-surface p-0.5">
            {[
              ["blur", "Blur Mode"],
              ["transparency", "Transparency Mode"],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                onClick={() => patch({ effectMode: mode })}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                  cfg.effectMode === mode ? "bg-crm-primary text-white" : "text-crm-text-dim hover:text-crm-text-bright"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-[11px] font-semibold text-crm-text-dim">
            Effect Shape
            <select
              disabled={disabled}
              value={cfg.effectType}
              onChange={(e) => patch({ effectType: e.target.value })}
              className="crm-input mt-1 w-full text-xs"
            >
              <option value="linear">Linear Gradient</option>
              <option value="radial">Radial Gradient</option>
              <option value="uniform">Uniform (Full Banner)</option>
            </select>
          </label>

          {cfg.effectType === "linear" && (
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Gradient Direction
              <select
                disabled={disabled}
                value={cfg.direction}
                onChange={(e) => patch({ direction: e.target.value })}
                className="crm-input mt-1 w-full text-xs"
              >
                {DIRECTION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          )}

          <ColorField
            label={cfg.effectMode === "blur" ? "Blur Readability Tint" : "Overlay Tint Color"}
            value={cfg.tintColor}
            onChange={(v) => patch({ tintColor: v })}
            disabled={disabled}
          />
        </div>

        {cfg.effectType === "linear" && cfg.direction === "custom" && (
          <label className="block text-[11px] font-semibold text-crm-text-dim">
            Custom Angle: {cfg.angle}°
            <input type="range" min={0} max={360} disabled={disabled} value={cfg.angle}
              onChange={(e) => patch({ angle: Number(e.target.value) })} className="w-full accent-crm-primary" />
          </label>
        )}

        {cfg.effectType === "radial" && (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Radial Center X: {cfg.radialX}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.radialX}
                onChange={(e) => patch({ radialX: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Radial Center Y: {cfg.radialY}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.radialY}
                onChange={(e) => patch({ radialY: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
          </div>
        )}

        {/* 0% to 100% Strength + Photoshop Gradient Start/End Positions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-[11px] font-semibold text-crm-text-dim">
            {cfg.effectMode === "blur" ? `Blur Strength: ${intensity}% (${blurPx}px)` : `Opacity Strength: ${intensity}%`}
            <input type="range" min={0} max={100} disabled={disabled} value={intensity}
              onChange={(e) => patch({ intensity: Number(e.target.value) })} className="w-full accent-crm-primary" />
          </label>
          {cfg.effectType !== "uniform" && (
            <>
              <label className="text-[11px] font-semibold text-crm-text-dim">
                Gradient Start (100% effect): {gStart}%
                <input type="range" min={0} max={100} disabled={disabled} value={gStart}
                  onChange={(e) => patch({ gradientStart: Number(e.target.value) })} className="w-full accent-crm-primary" />
              </label>
              <label className="text-[11px] font-semibold text-crm-text-dim">
                Gradient End (0% feather): {gEnd}%
                <input type="range" min={0} max={100} disabled={disabled} value={gEnd}
                  onChange={(e) => patch({ gradientEnd: Number(e.target.value) })} className="w-full accent-crm-primary" />
              </label>
            </>
          )}
        </div>
      </div>

      {/* 3. CUSTOM TEXT COLORS */}
      <div className="space-y-2 rounded-lg border border-crm-border/80 bg-crm-bg p-3">
        <p className="text-xs font-bold text-crm-text-bright">Banner Text &amp; Badge Colors</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <ColorField label="Title Color" value={cfg.titleColor} onChange={(v) => patch({ titleColor: v })} disabled={disabled} />
          <ColorField label="Subtitle Color" value={cfg.subtitleColor} onChange={(v) => patch({ subtitleColor: v })} disabled={disabled} />
          <ColorField label='"Ends In" Label' value={cfg.endsInLabelColor} onChange={(v) => patch({ endsInLabelColor: v })} disabled={disabled} />
          <ColorField label="Badge Text" value={cfg.badgeTextColor} onChange={(v) => patch({ badgeTextColor: v })} disabled={disabled} />
          <ColorField label="Badge Background" value={cfg.badgeBgColor} onChange={(v) => patch({ badgeBgColor: v })} disabled={disabled} />
          <ColorField label="Badge Border" value={cfg.badgeBorderColor} onChange={(v) => patch({ badgeBorderColor: v })} disabled={disabled} />
        </div>
      </div>

      {/* 4. COUNTDOWN TIMER STYLE & COLORS */}
      <div className="space-y-3 rounded-lg border border-crm-border/80 bg-crm-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-crm-text-bright">
            <FiClock /> Countdown Timer Style &amp; Colors
          </span>
          <div className="flex flex-wrap gap-1.5">
            {TIMER_STYLES.map((st) => (
              <button
                key={st.value}
                type="button"
                disabled={disabled}
                onClick={() => patch({ timerStyle: st.value })}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                  cfg.timerStyle === st.value
                    ? "border-crm-primary bg-crm-primary text-white"
                    : "border-crm-border bg-crm-surface text-crm-text-dim hover:text-crm-text-bright"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <ColorField label="Box Fill" value={cfg.timerBoxBg} onChange={(v) => patch({ timerBoxBg: v })} disabled={disabled} />
          <ColorField label="Box Border" value={cfg.timerBoxBorder} onChange={(v) => patch({ timerBoxBorder: v })} disabled={disabled} />
          <ColorField label="Digits" value={cfg.timerDigitColor} onChange={(v) => patch({ timerDigitColor: v })} disabled={disabled} />
          <ColorField label="Unit Labels" value={cfg.timerUnitColor} onChange={(v) => patch({ timerUnitColor: v })} disabled={disabled} />
          <ColorField label="Colons (:)" value={cfg.timerColonColor} onChange={(v) => patch({ timerColonColor: v })} disabled={disabled} />
        </div>
      </div>
    </div>
  );
}
