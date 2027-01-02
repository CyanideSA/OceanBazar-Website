export interface GradientStop {
  id?: string;
  position: number; // 0..100
  color: string;    // hex e.g. '#4B004B'
  opacity: number;  // 0..100
}

export interface PhotoshopBannerEffect {
  enabled?: boolean;
  effectMode?: 'blur' | 'transparency';
  effectType?: 'linear' | 'radial' | 'uniform';
  direction?: 'to right' | 'to left' | 'to bottom' | 'to top' | '135deg' | '45deg' | 'custom';
  angle?: number;
  radialX?: number;
  radialY?: number;
  intensity?: number;      // 0..100 (blur radius scale in blur mode; fallback opacity if no stops)
  gradientStart?: number;  // legacy 2-stop fallback
  gradientEnd?: number;    // legacy 2-stop fallback
  tintColor?: string;      // legacy 2-stop fallback
  gradientStops?: GradientStop[];
}

export function hexToRgba(hex: string | undefined, alpha: number, fallback = '58, 0, 58'): string {
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  const clean = String(hex || '').trim().replace('#', '');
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

export function resolveGradientStops(cfg: PhotoshopBannerEffect): GradientStop[] {
  if (Array.isArray(cfg.gradientStops) && cfg.gradientStops.length >= 2) {
    return [...cfg.gradientStops]
      .map((s) => ({
        id: s.id,
        position: Math.max(0, Math.min(100, Number(s.position) || 0)),
        color: s.color || cfg.tintColor || '#3A003A',
        opacity: Math.max(0, Math.min(100, Number(s.opacity ?? 0))),
      }))
      .sort((a, b) => a.position - b.position);
  }
  const start = Number.isFinite(Number(cfg.gradientStart)) ? Math.max(0, Math.min(100, Number(cfg.gradientStart))) : 0;
  const end = Number.isFinite(Number(cfg.gradientEnd)) ? Math.max(0, Math.min(100, Number(cfg.gradientEnd))) : 75;
  const baseOpacity = Number.isFinite(Number(cfg.intensity)) ? Math.max(0, Math.min(100, Number(cfg.intensity))) : 45;
  const tint = cfg.tintColor || '#3A003A';
  return [
    { id: 's1', position: start, color: tint, opacity: cfg.effectMode === 'blur' ? 100 : baseOpacity },
    { id: 's2', position: end, color: tint, opacity: 0 },
  ];
}

export function computePhotoshopEffectCss(cfg: PhotoshopBannerEffect | null | undefined) {
  if (!cfg || cfg.enabled === false) {
    return {
      active: false,
      mode: 'transparency' as const,
      blurPx: 0,
      blurMask: undefined as string | undefined,
      colorGradient: undefined as string | undefined,
      hasBlur: false,
      hasColorOverlay: false,
    };
  }

  const mode: 'blur' | 'transparency' = cfg.effectMode === 'blur' ? 'blur' : 'transparency';
  const shape = cfg.effectType || 'linear';
  const dir =
    cfg.direction === 'custom'
      ? `${Number.isFinite(Number(cfg.angle)) ? Number(cfg.angle) : 90}deg`
      : cfg.direction || 'to right';
  const radX = Number.isFinite(Number(cfg.radialX)) ? Number(cfg.radialX) : 30;
  const radY = Number.isFinite(Number(cfg.radialY)) ? Number(cfg.radialY) : 50;
  const intensity = Number.isFinite(Number(cfg.intensity)) ? Math.max(0, Math.min(100, Number(cfg.intensity))) : 45;
  const blurPx = Math.round((intensity / 100) * 28 * 10) / 10;

  const stops = resolveGradientStops(cfg);
  const maxStopOpacity = stops.reduce((m, s) => Math.max(m, s.opacity), 0);

  const colorStopStr = stops
    .map((s) => `${hexToRgba(s.color, s.opacity / 100)} ${s.position}%`)
    .join(', ');

  const maskStopStr = stops
    .map((s) => `rgba(0, 0, 0, ${Math.round(s.opacity) / 100}) ${s.position}%`)
    .join(', ');

  let colorGradient: string | undefined;
  let blurMask: string | undefined;

  if (shape === 'uniform') {
    const first = stops[0];
    colorGradient = hexToRgba(first?.color || cfg.tintColor || '#3A003A', (first?.opacity ?? intensity) / 100);
    blurMask = undefined;
  } else if (shape === 'radial') {
    colorGradient = `radial-gradient(circle at ${radX}% ${radY}%, ${colorStopStr})`;
    blurMask = `radial-gradient(circle at ${radX}% ${radY}%, ${maskStopStr})`;
  } else {
    colorGradient = `linear-gradient(${dir}, ${colorStopStr})`;
    blurMask = `linear-gradient(${dir}, ${maskStopStr})`;
  }

  // In Blur mode, also support subtle tint from stops (scaled down to keep blur airy unless user raises opacity)
  const blurTintStopStr = stops
    .map((s) => `${hexToRgba(s.color, (s.opacity / 100) * 0.42)} ${s.position}%`)
    .join(', ');
  const blurTintGradient =
    shape === 'uniform'
      ? hexToRgba(stops[0]?.color || cfg.tintColor, ((stops[0]?.opacity ?? intensity) / 100) * 0.42)
      : shape === 'radial'
        ? `radial-gradient(circle at ${radX}% ${radY}%, ${blurTintStopStr})`
        : `linear-gradient(${dir}, ${blurTintStopStr})`;

  const hasBlur = mode === 'blur' && blurPx > 0 && (shape === 'uniform' || maxStopOpacity > 0);
  const hasColorOverlay = mode === 'transparency' ? maxStopOpacity > 0 : false;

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
