import React, { useRef, useState } from "react";
import { FiImage, FiSliders, FiUpload, FiRotateCcw, FiClock, FiCrop, FiX, FiCheck } from "react-icons/fi";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import PhotoshopGradientStopBar, {
  DEFAULT_GRADIENT_STOPS,
  buildPhotoshopEffectCss,
  hexToRgba,
} from "../common/PhotoshopGradientStopBar";

export const DEFAULT_FLASH_BANNER_CONFIG = {
  imageUrl: "",
  imageFit: "cover",
  imageFocalX: 50,
  imageFocalY: 50,
  effectMode: "transparency",
  effectType: "linear",
  direction: "to right",
  angle: 90,
  radialX: 30,
  radialY: 50,
  intensity: 45,
  gradientStart: 0,
  gradientEnd: 75,
  tintColor: "#3A003A",
  gradientStops: DEFAULT_GRADIENT_STOPS,
  badgeTextColor: "#FDE047",
  badgeBgColor: "#1F001F",
  badgeBorderColor: "#FDE047",
  titleColor: "#FFFFFF",
  subtitleColor: "#FCE7F3",
  endsInLabelColor: "#F2E4C6",
  timerStyle: "glass",
  timerBoxBg: "#140014",
  timerBoxBorder: "#F2E4C6",
  timerDigitColor: "#FFFFFF",
  timerUnitColor: "#FDE047",
  timerColonColor: "#FDE047",
};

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
 * Interactive Wide Low-Height Strip Cropper Modal:
 * Lets the admin drag & zoom ONLY the exact slice of the image they want visible
 * inside the sleek low-height Flash Sale banner, then exports a crisp 1920px wide cropped banner!
 */
function BannerCropModal({ imageUrl, onApplyCroppedFile, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(50);
  const [panY, setPanY] = useState(50);
  const [aspectW, setAspectW] = useState(8); // 8:1.4 (wide sleek strip)
  const [exporting, setExporting] = useState(false);
  const dragRef = useRef(null);
  const imgRef = useRef(null);

  const ratioHeight = aspectW === 8 ? 300 : aspectW === 6 ? 360 : 420; // out of 1920px wide

  const handlePointerDown = (e) => {
    dragRef.current = { x: e.clientX, y: e.clientY, startX: panX, startY: panY };
    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.x) / 4;
      const dy = (ev.clientY - dragRef.current.y) / 2.2;
      setPanX(Math.max(0, Math.min(100, Math.round(dragRef.current.startX - dx))));
      setPanY(Math.max(0, Math.min(100, Math.round(dragRef.current.startY - dy))));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const applyCrop = async () => {
    setExporting(true);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = imageUrl;
      });

      const outW = 1920;
      const outH = ratioHeight;
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");

      // Compute cover + zoom draw rectangle matching CSS object-fit: cover + scale(zoom) + object-position(panX%, panY%)
      const baseScale = Math.max(outW / img.naturalWidth, outH / img.naturalHeight) * zoom;
      const drawW = img.naturalWidth * baseScale;
      const drawH = img.naturalHeight * baseScale;
      const drawX = (outW - drawW) * (panX / 100);
      const drawY = (outH - drawH) * (panY / 100);

      ctx.fillStyle = "#FAF8F4";
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error("Could not export cropped image");
      const file = new File([blob], `flash-banner-crop-${Date.now()}.jpg`, { type: "image/jpeg" });
      await onApplyCroppedFile(file);
      onClose();
    } catch (err) {
      // Fallback: save focal point directly if cross-origin canvas is tainted
      onClose({ fallbackFocal: { imageFocalX: panX, imageFocalY: panY } });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => onClose()}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-crm-border bg-crm-surface p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-crm-border pb-3">
          <div>
            <h4 className="text-sm font-bold text-crm-text-bright flex items-center gap-2">
              <FiCrop /> Crop Visible Flash Banner Strip
            </h4>
            <p className="text-xs text-crm-text-dim">
              Drag the image inside the wide strip and adjust zoom to keep ONLY the exact portion you want visible.
            </p>
          </div>
          <button type="button" onClick={() => onClose()} className="p-1.5 rounded-lg hover:bg-crm-bg-hover">
            <FiX size={18} />
          </button>
        </div>

        {/* Interactive Wide Low-Height Crop Viewport */}
        <div
          onPointerDown={handlePointerDown}
          className="relative w-full overflow-hidden rounded-[18px] border-2 border-crm-primary bg-black/20 cursor-grab active:cursor-grabbing select-none"
          style={{ aspectRatio: `1920 / ${ratioHeight}` }}
        >
          <img
            ref={imgRef}
            src={imageUrl}
            alt="Crop preview"
            draggable={false}
            className="h-full w-full pointer-events-none"
            style={{
              objectFit: "cover",
              objectPosition: `${panX}% ${panY}%`,
              transform: `scale(${zoom})`,
              transformOrigin: `${panX}% ${panY}%`,
            }}
          />
          <div className="pointer-events-none absolute inset-0 border border-dashed border-white/60 rounded-[16px]" />
        </div>

        {/* Crop Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-crm-text-dim">
            Strip Height
            <select
              value={aspectW}
              onChange={(e) => setAspectW(Number(e.target.value))}
              className="crm-input mt-1 w-full text-xs"
            >
              <option value={8}>Ultra Sleek (1920×300)</option>
              <option value={6}>Standard Sleek (1920×360)</option>
              <option value={5}>Medium Strip (1920×420)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-crm-text-dim">
            Zoom: {Math.round(zoom * 100)}%
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="mt-2 w-full accent-crm-primary"
            />
          </label>
          <label className="text-xs font-semibold text-crm-text-dim">
            Horizontal Pan: {panX}%
            <input
              type="range"
              min={0}
              max={100}
              value={panX}
              onChange={(e) => setPanX(Number(e.target.value))}
              className="mt-2 w-full accent-crm-primary"
            />
          </label>
          <label className="text-xs font-semibold text-crm-text-dim">
            Vertical Pan: {panY}%
            <input
              type="range"
              min={0}
              max={100}
              value={panY}
              onChange={(e) => setPanY(Number(e.target.value))}
              className="mt-2 w-full accent-crm-primary"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={() => onClose()} className="crm-btn text-xs">
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={applyCrop}
            className="crm-btn-primary text-xs flex items-center gap-1.5"
          >
            <FiCheck size={14} /> {exporting ? "Cropping & Uploading…" : "Apply Cropped Banner"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Photoshop-Grade Flash Sale Banner Customizer:
 * - Banner image upload + Interactive Wide Strip Cropper (keep only the exact slice you want!)
 * - Multi-stop Photoshop Gradient / Transparency / Blur stop bar with per-stop color & opacity
 * - Full text color pickers + 6 Timer style presets & color pickers
 * - Live wide low-height storefront preview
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
  const [cropOpen, setCropOpen] = useState(false);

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
      toast.success("Flash banner image saved");
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Banner upload failed");
    } finally {
      setUploading(false);
    }
  };

  const hasImage = Boolean(cfg.imageUrl && String(cfg.imageUrl).trim());
  const fx = buildPhotoshopEffectCss({ ...cfg, enabled: true });

  const timerBoxStyle = (() => {
    switch (cfg.timerStyle) {
      case "solid":
        return { backgroundColor: cfg.timerBoxBg, border: `1px solid ${cfg.timerBoxBorder}`, borderRadius: 10 };
      case "outline":
        return { backgroundColor: "transparent", border: `1.5px solid ${cfg.timerBoxBorder}`, borderRadius: 10 };
      case "pill":
        return { backgroundColor: hexToRgba(cfg.timerBoxBg, 0.72), border: `1.5px solid ${cfg.timerBoxBorder}`, borderRadius: 999 };
      case "minimal":
        return { backgroundColor: "transparent", border: "none", borderRadius: 6 };
      case "gold":
        return { background: "linear-gradient(145deg,#4B004B,#240024)", border: `1.5px solid ${cfg.timerBoxBorder}`, borderRadius: 12 };
      default:
        return { backgroundColor: hexToRgba(cfg.timerBoxBg, 0.42), border: `1px solid ${hexToRgba(cfg.timerBoxBorder, 0.48)}`, borderRadius: 12 };
    }
  })();

  return (
    <div className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-5">
      {cropOpen && hasImage && (
        <BannerCropModal
          imageUrl={cfg.imageUrl}
          onApplyCroppedFile={handleUpload}
          onClose={(res) => {
            setCropOpen(false);
            if (res?.fallbackFocal) patch(res.fallbackFocal);
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crm-border pb-3">
        <div className="flex items-center gap-2">
          <FiSliders className="text-crm-primary" />
          <div>
            <h3 className="text-sm font-bold text-crm-text-bright">Flash Banner Studio (Crop, Photoshop Stops &amp; Colors)</h3>
            <p className="text-[11px] text-crm-text-dim">
              Upload &amp; crop the exact wide strip you want, add multi-stop gradient/opacity/blur stops, and style text &amp; timer.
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

      {/* LIVE WIDE LOW-HEIGHT PREVIEW (1-to-1 with Storefront) */}
      <div
        className="relative overflow-hidden rounded-[20px] border border-[#F2E4C6]/45 px-5 py-3.5 shadow-lg"
        style={{
          background: hasImage
            ? "#FAF8F4"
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
        {hasImage && fx.hasBlur && (
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={fx.blurMask ? { maskImage: fx.blurMask, WebkitMaskImage: fx.blurMask } : undefined}
          >
            <img
              src={cfg.imageUrl}
              alt=""
              className="h-full w-full scale-[1.08]"
              style={{
                objectFit: cfg.imageFit || "cover",
                objectPosition: `${cfg.imageFocalX}% ${cfg.imageFocalY}%`,
                filter: `blur(${fx.blurPx}px)`,
              }}
            />
            {fx.blurTintGradient && <div className="absolute inset-0" style={{ background: fx.blurTintGradient }} />}
          </div>
        )}
        {fx.hasColorOverlay && fx.colorGradient && (
          <div className="pointer-events-none absolute inset-0" style={{ background: fx.colorGradient }} />
        )}

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest"
              style={{
                color: cfg.badgeTextColor,
                backgroundColor: hexToRgba(cfg.badgeBgColor, 0.55),
                border: `1px solid ${hexToRgba(cfg.badgeBorderColor, 0.65)}`,
              }}
            >
              ⚡ LIVE FLASH DEALS
            </span>
            <p className="mt-1.5 truncate font-serif text-xl font-black sm:text-2xl" style={{ color: cfg.titleColor }}>
              {campaignName || "New campaign"}
            </p>
            {bannerText ? (
              <p className="mt-0.5 truncate text-xs font-medium" style={{ color: cfg.subtitleColor }}>
                {bannerText}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden text-[10px] font-extrabold uppercase tracking-wider sm:inline" style={{ color: cfg.endsInLabelColor }}>
              Ends in:
            </span>
            {[
              { v: "04", l: "DAYS" },
              { v: "09", l: "HRS" },
              { v: "47", l: "MIN" },
              { v: "02", l: "SEC" },
            ].map((b, i) => (
              <React.Fragment key={b.l}>
                <div className="flex min-w-[44px] flex-col items-center px-2 py-1" style={timerBoxStyle}>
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

      {/* 1. BANNER IMAGE UPLOAD + VISUAL CROPPER */}
      <div className="space-y-2 rounded-lg border border-crm-border/80 bg-crm-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-crm-text-bright">
            <FiImage /> Background Banner Image
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileRef.current?.click()}
              className="crm-btn text-xs flex items-center gap-1.5"
            >
              <FiUpload size={12} /> {uploading ? "Uploading…" : "Upload Banner"}
            </button>
            {hasImage && (
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => setCropOpen(true)}
                className="crm-btn-primary text-xs flex items-center gap-1.5"
              >
                <FiCrop size={12} /> Crop Portion
              </button>
            )}
            {hasImage && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => patch({ imageUrl: "" })}
                className="crm-btn text-xs text-crm-danger"
              >
                Remove
              </button>
            )}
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
            <option value="cover">Cover (Fill Strip)</option>
            <option value="contain">Contain (Fit Inside)</option>
          </select>
        </div>
        {hasImage && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Focal X: {cfg.imageFocalX}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.imageFocalX}
                onChange={(e) => patch({ imageFocalX: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
            <label className="text-[11px] font-semibold text-crm-text-dim">
              Focal Y: {cfg.imageFocalY}%
              <input type="range" min={0} max={100} disabled={disabled} value={cfg.imageFocalY}
                onChange={(e) => patch({ imageFocalY: Number(e.target.value) })} className="w-full accent-crm-primary" />
            </label>
          </div>
        )}
      </div>

      {/* 2. PHOTOSHOP MULTI-STOP GRADIENT / BLUR / TRANSPARENCY BAR */}
      <PhotoshopGradientStopBar
        value={cfg}
        disabled={disabled}
        onChange={(nextFx) => patch(nextFx)}
      />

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
