import type { CSSProperties } from 'react';

export type OverlayAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | string;

export type OverlayStyleName = 'pill' | 'rounded' | 'square' | 'outline' | 'ghost' | 'solid' | string;

export type OverlayBox = {
  text?: string;
  textEn?: string;
  textBn?: string;
  style?: OverlayStyleName;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  color?: string;
  bgColor?: string;
  borderRadius?: number | string;
  x?: number;
  y?: number;
  anchor?: OverlayAnchor;
  align?: string;
  letterSpacing?: number | string;
  shadow?: boolean | string;
  maxWidthPct?: number | string;
  mobile?: OverlayBox;
  type?: 'text' | 'button';
};

export function overlayLabel(ov: OverlayBox, locale: string): string {
  const isBn = locale === 'bn' || locale.startsWith('bn-');
  if (isBn) return (ov.textBn || ov.textEn || ov.text || '').trim();
  return (ov.textEn || ov.text || ov.textBn || '').trim();
}

export function resolveOverlayForBreakpoint(ov: OverlayBox, isMobile: boolean): OverlayBox {
  if (!isMobile || !ov.mobile || typeof ov.mobile !== 'object') return ov;
  return { ...ov, ...ov.mobile, mobile: undefined, type: ov.type };
}

export function anchorTransform(anchor?: string): string | undefined {
  const key = String(anchor || 'top-left').toLowerCase().replace(/[\s_]+/g, '-');
  const map: Record<string, string> = {
    'top-left': '',
    tl: '',
    'top-center': 'translate(-50%, 0)',
    tc: 'translate(-50%, 0)',
    'top-right': 'translate(-100%, 0)',
    tr: 'translate(-100%, 0)',
    'center-left': 'translate(0, -50%)',
    'middle-left': 'translate(0, -50%)',
    cl: 'translate(0, -50%)',
    center: 'translate(-50%, -50%)',
    middle: 'translate(-50%, -50%)',
    cc: 'translate(-50%, -50%)',
    'center-right': 'translate(-100%, -50%)',
    'middle-right': 'translate(-100%, -50%)',
    cr: 'translate(-100%, -50%)',
    'bottom-left': 'translate(0, -100%)',
    bl: 'translate(0, -100%)',
    'bottom-center': 'translate(-50%, -100%)',
    bc: 'translate(-50%, -100%)',
    'bottom-right': 'translate(-100%, -100%)',
    br: 'translate(-100%, -100%)',
  };
  return map[key] || undefined;
}

export function resolveOverlayStyle(
  ov: OverlayBox,
  opts: { locale: string; isMobile?: boolean; scale?: number; type?: 'text' | 'button' },
): { label: string; style: CSSProperties; hidden: boolean } {
  const resolved = resolveOverlayForBreakpoint(ov, Boolean(opts.isMobile));
  if (opts.isMobile && (resolved as { hidden?: boolean }).hidden) {
    return { label: '', style: {}, hidden: true };
  }

  const type = opts.type || resolved.type || 'text';
  const scale = opts.scale ?? 1;
  const label = overlayLabel(resolved, opts.locale);
  const styleName = String(resolved.style || (type === 'button' ? 'solid' : '')).toLowerCase();
  const color = resolved.color || (type === 'button' ? '#4B004B' : '#ffffff');
  const bg = resolved.bgColor || (type === 'button' ? '#ffffff' : 'transparent');
  const explicit = resolved.borderRadius != null && resolved.borderRadius !== '';
  const radius = explicit
    ? Number(resolved.borderRadius)
    : styleName === 'pill'
      ? 999
      : styleName === 'square'
        ? 0
        : 12;

  const fontSize = Math.max(10, Math.round((Number(resolved.fontSize) || (type === 'button' ? 14 : 18)) * scale));
  const padY = type === 'button' ? Math.max(6, Math.round(fontSize * 0.45)) : 0;
  const padX = type === 'button' ? Math.max(12, Math.round(fontSize * 0.9)) : 0;

  let background = bg;
  let border = 'none';
  let textColor = color;
  if (styleName === 'outline') {
    background = 'transparent';
    border = `1.5px solid ${color}`;
    textColor = color;
  } else if (styleName === 'ghost') {
    background = 'transparent';
    border = 'none';
    textColor = color;
  }

  const transform = anchorTransform(resolved.anchor);
  const align =
    resolved.align === 'left' ||
    resolved.align === 'center' ||
    resolved.align === 'right' ||
    resolved.align === 'start' ||
    resolved.align === 'end'
      ? resolved.align
      : type === 'button'
        ? 'center'
        : 'left';

  const style: CSSProperties = {
    position: 'absolute',
    left: `${Number(resolved.x) || 0}%`,
    top: `${Number(resolved.y) || 0}%`,
    transform: transform || undefined,
    fontFamily: resolved.fontFamily || undefined,
    fontSize,
    fontWeight: Number(resolved.fontWeight) || (type === 'button' ? 700 : 600),
    color: textColor,
    background,
    border,
    borderRadius: Number.isFinite(radius) ? radius : 12,
    padding: type === 'button' ? `${padY}px ${padX}px` : undefined,
    textAlign: align,
    letterSpacing:
      resolved.letterSpacing != null && resolved.letterSpacing !== ''
        ? typeof resolved.letterSpacing === 'number'
          ? `${resolved.letterSpacing}em`
          : String(resolved.letterSpacing)
        : undefined,
    boxShadow:
      resolved.shadow === false
        ? undefined
        : resolved.shadow === true || resolved.shadow === '1'
          ? '0 8px 24px rgba(0,0,0,0.18)'
          : typeof resolved.shadow === 'string'
            ? resolved.shadow
            : type === 'button'
              ? '0 6px 18px rgba(0,0,0,0.16)'
              : undefined,
    maxWidth:
      resolved.maxWidthPct != null && resolved.maxWidthPct !== ''
        ? `${Math.min(100, Math.max(8, Number(resolved.maxWidthPct) || 90))}%`
        : type === 'button'
          ? undefined
          : '90%',
    whiteSpace: 'pre-wrap',
    zIndex: 11,
  };

  return { label, style, hidden: false };
}
