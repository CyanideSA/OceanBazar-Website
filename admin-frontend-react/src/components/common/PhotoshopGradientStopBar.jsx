import React, { useMemo, useRef, useState } from "react";
import { FiDroplet, FiPlus, FiTrash2 } from "react-icons/fi";

export const DEFAULT_GRADIENT_STOPS = [
  { id: "stop_1", position: 0, color: "#3A003A", opacity: 80 },
  { id: "stop_2", position: 55, color: "#830283", opacity: 35 },
  { id: "stop_3", position: 100, color: "#3A003A", opacity: 0 },
];

export const DEFAULT_PHOTOSHOP_EFFECT = {
  enabled: false,
  effectMode: "transparency", // 'blur' | 'transparency'
  effectType: "linear", // 'linear' | 'radial' | 'uniform'
  direction: "to right",
  angle: 90,
  radialX: 30,
  radialY: 50,
  intensity: 45, // blur strength 0..100
  gradientStops: DEFAULT_GRADIENT_STOPS,
};

const DIRECTION_OPTIONS = [
  { value: "to right", label: "Left → Right" },
  { value: "to left", label: "Right → Left" },
  { value: "to bottom", label: "Top → Bottom" },
  { value: "to top", label: "Bottom → Top" },
  { value: "135deg", label: "Diagonal ↘" },
  { value: "45deg", label: "Diagonal ↗" },
  { value: "custom", label: "Custom Angle (°)" },
];

export function hexToRgba(hex, alpha, fallback = "58, 0, 58") {
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  const clean = String(hex || "").trim().replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(${fallback}, ${a})`;
}

export function normalizeStops(cfg) {
  if (Array.isArray(cfg?.gradientStops) && cfg.gradientStops.length >= 2) {
    return cfg.gradientStops.map((s, i) => ({
      id: s.id || `stop_${i}`,
      position: Math.max(0, Math.min(100, Number(s.position) || 0)),
      color: s.color || cfg?.tintColor || "#3A003A",
      opacity: Math.max(0, Math.min(100, Number(s.opacity ?? 0))),
    }));
  }
  const start = Number.isFinite(Number(cfg?.gradientStart)) ? Number(cfg.gradientStart) : 0;
  const end = Number.isFinite(Number(cfg?.gradientEnd)) ? Number(cfg.gradientEnd) : 75;
  const op = Number.isFinite(Number(cfg?.intensity)) ? Number(cfg.intensity) : 45;
  const tint = cfg?.tintColor || "#3A003A";
  return [
    { id: "stop_1", position: start, color: tint, opacity: cfg?.effectMode === "blur" ? 100 : op },
    { id: "stop_2", position: end, color: tint, opacity: 0 },
  ];
}

export function buildPhotoshopEffectCss(rawCfg) {
  if (!rawCfg || rawCfg.enabled === false) {
    return { active: false, hasBlur: false, hasColorOverlay: false, blurPx: 0 };
  }
  const mode = rawCfg.effectMode === "blur" ? "blur" : "transparency";
  const shape = rawCfg.effectType || "linear";
  const dir = rawCfg.direction === "custom" ? `${Number(rawCfg.angle) || 90}deg` : rawCfg.direction || "to right";
  const radX = Number.isFinite(Number(rawCfg.radialX)) ? Number(rawCfg.radialX) : 30;
  const radY = Number.isFinite(Number(rawCfg.radialY)) ? Number(rawCfg.radialY) : 50;
  const intensity = Math.max(0, Math.min(100, Number(rawCfg.intensity ?? 45)));
  const blurPx = Math.round((intensity / 100) * 28 * 10) / 10;

  const stops = [...normalizeStops(rawCfg)].sort((a, b) => a.position - b.position);
  const maxOp = stops.reduce((m, s) => Math.max(m, s.opacity), 0);

  const colorStopStr = stops.map((s) => `${hexToRgba(s.color, s.opacity / 100)} ${s.position}%`).join(", ");
  const maskStopStr = stops.map((s) => `rgba(0,0,0,${s.opacity / 100}) ${s.position}%`).join(", ");
  const blurTintStopStr = stops.map((s) => `${hexToRgba(s.color, (s.opacity / 100) * 0.42)} ${s.position}%`).join(", ");

  let colorGradient;
  let blurMask;
  let blurTintGradient;

  if (shape === "uniform") {
    const first = stops[0];
    colorGradient = hexToRgba(first?.color || rawCfg.tintColor, (first?.opacity ?? intensity) / 100);
    blurMask = undefined;
    blurTintGradient = hexToRgba(first?.color || rawCfg.tintColor, ((first?.opacity ?? intensity) / 100) * 0.42);
  } else if (shape === "radial") {
    colorGradient = `radial-gradient(circle at ${radX}% ${radY}%, ${colorStopStr})`;
    blurMask = `radial-gradient(circle at ${radX}% ${radY}%, ${maskStopStr})`;
    blurTintGradient = `radial-gradient(circle at ${radX}% ${radY}%, ${blurTintStopStr})`;
  } else {
    colorGradient = `linear-gradient(${dir}, ${colorStopStr})`;
    blurMask = `linear-gradient(${dir}, ${maskStopStr})`;
    blurTintGradient = `linear-gradient(${dir}, ${blurTintStopStr})`;
  }

  const hasBlur = mode === "blur" && blurPx > 0 && (shape === "uniform" || maxOp > 0);
  const hasColorOverlay = mode === "transparency" && maxOp > 0;

  return {
    active: hasBlur || hasColorOverlay,
    mode,
    blurPx,
    blurMask,
    blurTintGradient,
    colorGradient,
    hasBlur,
    hasColorOverlay,
  };
}

/**
 * Interactive Photoshop-Style Gradient, Blur & Transparency Stop Slider Bar.
 * Used identically inside Flash Sale Banner Studio AND Hero Slides Editor.
 * - Drag stop handles along the checkerboard gradient bar (0%–100%)
 * - Click anywhere on the track or "+ Add Stop" to add stops
 * - Customize Color, Position %, and Opacity % (0%–100%) independently at EVERY stop!
 */
export default function PhotoshopGradientStopBar({
  value,
  onChange,
  disabled,
  showEnableToggle = false,
  title = "Effect Mode (Photoshop Gradient Blur & Transparency Stops)",
}) {
  const trackRef = useRef(null);
  const cfg = useMemo(
    () => ({
      ...DEFAULT_PHOTOSHOP_EFFECT,
      ...(value && typeof value === "object" ? value : {}),
      gradientStops: normalizeStops(value),
    }),
    [value],
  );

  const stops = cfg.gradientStops;
  const [selectedId, setSelectedId] = useState(stops[0]?.id || "stop_1");
  const activeStop = stops.find((s) => s.id === selectedId) || stops[0];

  const patch = (partial) => onChange({ ...cfg, ...partial });

  const updateStop = (id, partial) => {
    const next = stops.map((s) => (s.id === id ? { ...s, ...partial } : s));
    patch({ gradientStops: next });
  };

  const addStopAt = (posPct) => {
    if (disabled) return;
    const clamped = Math.max(0, Math.min(100, Math.round(posPct)));
    const newStop = {
      id: `stop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      position: clamped,
      color: activeStop?.color || "#830283",
      opacity: 50,
    };
    patch({ gradientStops: [...stops, newStop] });
    setSelectedId(newStop.id);
  };

  const removeSelectedStop = () => {
    if (disabled || stops.length <= 2 || !activeStop) return;
    const next = stops.filter((s) => s.id !== activeStop.id);
    patch({ gradientStops: next });
    setSelectedId(next[0]?.id);
  };

  const handleTrackPointer = (e, stopId) => {
    if (disabled || !trackRef.current) return;
    e.stopPropagation();
    setSelectedId(stopId);
    const rect = trackRef.current.getBoundingClientRect();
    const move = (ev) => {
      const pct = Math.max(0, Math.min(100, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
      updateStop(stopId, { position: pct });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const sortedForBar = [...stops].sort((a, b) => a.position - b.position);
  const barCss = `linear-gradient(to right, ${sortedForBar
    .map((s) => `${hexToRgba(s.color, s.opacity / 100)} ${s.position}%`)
    .join(", ")})`;

  const isEnabled = showEnableToggle ? Boolean(cfg.enabled) : true;

  return (
    <div className="space-y-3 rounded-xl border border-crm-border/80 bg-crm-bg p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FiDroplet className="text-crm-primary" />
          <span className="text-xs font-bold text-crm-text-bright">{title}</span>
          {showEnableToggle && (
            <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-semibold text-crm-text-dim cursor-pointer">
              <input
                type="checkbox"
                disabled={disabled}
                checked={isEnabled}
                onChange={(e) => patch({ enabled: e.target.checked })}
              />
              Enable overlay
            </label>
          )}
        </div>

        {isEnabled && (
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
        )}
      </div>

      {isEnabled && (
        <>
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
                <option value="uniform">Uniform (Full)</option>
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

            {cfg.effectMode === "blur" && (
              <label className="text-[11px] font-semibold text-crm-text-dim">
                Max Blur Radius: {cfg.intensity}% ({Math.round(((Number(cfg.intensity) || 0) / 100) * 28 * 10) / 10}px)
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={disabled}
                  value={cfg.intensity}
                  onChange={(e) => patch({ intensity: Number(e.target.value) })}
                  className="mt-2 w-full accent-crm-primary"
                />
              </label>
            )}
          </div>

          {cfg.effectType === "linear" && cfg.direction === "custom" && (
            <label className="block text-[11px] font-semibold text-crm-text-dim">
              Custom Angle: {cfg.angle}°
              <input
                type="range"
                min={0}
                max={360}
                disabled={disabled}
                value={cfg.angle}
                onChange={(e) => patch({ angle: Number(e.target.value) })}
                className="w-full accent-crm-primary"
              />
            </label>
          )}

          {cfg.effectType === "radial" && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[11px] font-semibold text-crm-text-dim">
                Radial Center X: {cfg.radialX}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={disabled}
                  value={cfg.radialX}
                  onChange={(e) => patch({ radialX: Number(e.target.value) })}
                  className="w-full accent-crm-primary"
                />
              </label>
              <label className="text-[11px] font-semibold text-crm-text-dim">
                Radial Center Y: {cfg.radialY}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={disabled}
                  value={cfg.radialY}
                  onChange={(e) => patch({ radialY: Number(e.target.value) })}
                  className="w-full accent-crm-primary"
                />
              </label>
            </div>
          )}

          {/* PHOTOSHOP INTERACTIVE GRADIENT & TRANSPARENCY STOP BAR */}
          <div className="space-y-2 rounded-lg border border-crm-border bg-crm-surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-crm-text-bright">
                Color &amp; Opacity Stops (Click bar to add stop · Drag handles to reposition)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => addStopAt(50)}
                  className="crm-btn text-[11px] px-2 py-1 flex items-center gap-1"
                >
                  <FiPlus size={11} /> Add Stop
                </button>
                {stops.length > 2 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={removeSelectedStop}
                    className="crm-btn text-[11px] px-2 py-1 text-crm-danger flex items-center gap-1"
                  >
                    <FiTrash2 size={11} /> Delete Stop
                  </button>
                )}
              </div>
            </div>

            {/* Checkerboard + Gradient Bar + Draggable Stop Markers */}
            <div className="relative pt-1 pb-4">
              <div
                ref={trackRef}
                onClick={(e) => {
                  if (!trackRef.current || disabled) return;
                  const rect = trackRef.current.getBoundingClientRect();
                  const pct = ((e.clientX - rect.left) / rect.width) * 100;
                  addStopAt(pct);
                }}
                className="relative h-9 w-full cursor-crosshair rounded-lg border border-crm-border shadow-inner"
                style={{
                  backgroundImage: `${barCss}, repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%)`,
                  backgroundSize: "100% 100%, 12px 12px",
                }}
              >
                {stops.map((stop) => {
                  const isSel = stop.id === activeStop?.id;
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      onPointerDown={(e) => handleTrackPointer(e, stop.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(stop.id);
                      }}
                      title={`Stop @ ${stop.position}% · Opacity ${stop.opacity}%`}
                      className={`absolute -bottom-3.5 -translate-x-1/2 flex flex-col items-center cursor-ew-resize select-none transition-transform ${
                        isSel ? "z-20 scale-115" : "z-10 hover:scale-105"
                      }`}
                      style={{ left: `${stop.position}%` }}
                    >
                      <span
                        className={`h-0 w-0 border-x-[5px] border-b-[6px] border-x-transparent ${
                          isSel ? "border-b-crm-primary" : "border-b-crm-text-dim"
                        }`}
                      />
                      <span
                        className={`h-5 w-5 rounded-md border-2 shadow-md ${
                          isSel ? "border-crm-primary ring-2 ring-crm-primary/35" : "border-white"
                        }`}
                        style={{
                          backgroundImage: `linear-gradient(${hexToRgba(stop.color, stop.opacity / 100)}, ${hexToRgba(stop.color, stop.opacity / 100)}), repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%)`,
                          backgroundSize: "100% 100%, 6px 6px",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Stop Fine Controls: Position %, Color, Opacity % at THIS specific stop */}
            {activeStop && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-crm-border/70 bg-crm-bg p-2.5">
                <label className="text-[11px] font-semibold text-crm-text-dim">
                  Stop Position: <strong className="text-crm-text-bright">{activeStop.position}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={disabled}
                    value={activeStop.position}
                    onChange={(e) => updateStop(activeStop.id, { position: Number(e.target.value) })}
                    className="mt-1.5 w-full accent-crm-primary"
                  />
                </label>

                <label className="text-[11px] font-semibold text-crm-text-dim">
                  {cfg.effectMode === "blur" ? "Blur / Mask Opacity" : "Stop Opacity"}:{" "}
                  <strong className="text-crm-text-bright">{activeStop.opacity}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={disabled}
                    value={activeStop.opacity}
                    onChange={(e) => updateStop(activeStop.id, { opacity: Number(e.target.value) })}
                    className="mt-1.5 w-full accent-crm-primary"
                  />
                </label>

                <label className="text-[11px] font-semibold text-crm-text-dim">
                  Stop Color
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="color"
                      disabled={disabled}
                      value={/^#[0-9a-fA-F]{6}$/.test(activeStop.color || "") ? activeStop.color : "#3A003A"}
                      onChange={(e) => updateStop(activeStop.id, { color: e.target.value })}
                      className="h-8 w-9 shrink-0 cursor-pointer rounded border border-crm-border bg-transparent"
                    />
                    <input
                      type="text"
                      disabled={disabled}
                      value={activeStop.color || ""}
                      onChange={(e) => updateStop(activeStop.id, { color: e.target.value })}
                      className="crm-input h-8 flex-1 font-mono text-xs"
                    />
                  </div>
                </label>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
