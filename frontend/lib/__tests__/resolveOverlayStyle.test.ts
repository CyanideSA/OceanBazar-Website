import { describe, expect, it } from 'vitest';
import {
  anchorTransform,
  overlayLabel,
  resolveOverlayStyle,
} from '../resolveOverlayStyle';

describe('overlayLabel', () => {
  it('prefers BN when locale is bn', () => {
    expect(overlayLabel({ textEn: 'Shop', textBn: 'কিনুন', text: 'X' }, 'bn')).toBe('কিনুন');
  });
  it('falls back EN → text → BN', () => {
    expect(overlayLabel({ textBn: 'কিনুন' }, 'en')).toBe('কিনুন');
    expect(overlayLabel({ textEn: 'Shop', text: 'Legacy' }, 'en')).toBe('Shop');
  });
});

describe('anchorTransform', () => {
  it('maps center and top-left', () => {
    expect(anchorTransform('center')).toBe('translate(-50%, -50%)');
    expect(anchorTransform('top-left')).toBe('');
  });
});

describe('resolveOverlayStyle', () => {
  it('applies pill radius and locale label', () => {
    const { label, style, hidden } = resolveOverlayStyle(
      {
        type: 'button',
        textEn: 'Shop now',
        textBn: 'এখনই কিনুন',
        style: 'pill',
        x: 20,
        y: 70,
        anchor: 'top-left',
      },
      { locale: 'bn', type: 'button' },
    );
    expect(hidden).toBe(false);
    expect(label).toBe('এখনই কিনুন');
    expect(style.borderRadius).toBe(999);
    expect(style.left).toBe('20%');
  });

  it('applies mobile overrides', () => {
    const { style, hidden } = resolveOverlayStyle(
      {
        type: 'button',
        text: 'A',
        x: 10,
        y: 10,
        mobile: { x: 5, y: 80, fontSize: 12 },
      },
      { locale: 'en', isMobile: true, type: 'button' },
    );
    expect(hidden).toBe(false);
    expect(style.left).toBe('5%');
    expect(style.top).toBe('80%');
  });
});
