import { ADMIN_THEME, STOREFRONT_COLORS } from '@bloomingbuy/design-system';

export function useAdminPalette(theme: 'light' | 'dark') {
  if (theme === 'dark') {
    return {
      isDark: true,
      canvas: ADMIN_THEME.dark.bg,
      surface: ADMIN_THEME.dark.card,
      surfaceMuted: '#2B1B30',
      plum: ADMIN_THEME.dark.primary,
      plumButton: STOREFRONT_COLORS.plum,
      gold: ADMIN_THEME.dark.gold,
      goldTint: '#31241B',
      textPrimary: ADMIN_THEME.dark.text,
      textSecondary: ADMIN_THEME.dark.textDim,
      textMuted: '#9B8AA0',
      border: ADMIN_THEME.dark.border,
      success: '#34D399',
      successSoft: '#0D2E22',
      warning: '#FBBF24',
      warningSoft: '#33240C',
      danger: '#F87171',
      dangerSoft: '#351414',
    };
  }

  return {
    isDark: false,
    canvas: STOREFRONT_COLORS.canvas,
    surface: STOREFRONT_COLORS.surface,
    surfaceMuted: STOREFRONT_COLORS.surfaceSubtle,
    plum: STOREFRONT_COLORS.plum,
    plumButton: STOREFRONT_COLORS.plum,
    gold: STOREFRONT_COLORS.gold,
    goldTint: STOREFRONT_COLORS.goldSoft,
    textPrimary: STOREFRONT_COLORS.textPrimary,
    textSecondary: STOREFRONT_COLORS.textSecondary,
    textMuted: STOREFRONT_COLORS.textMuted,
    border: STOREFRONT_COLORS.border,
    success: STOREFRONT_COLORS.success,
    successSoft: STOREFRONT_COLORS.successBg,
    warning: STOREFRONT_COLORS.warning,
    warningSoft: STOREFRONT_COLORS.warningBg,
    danger: STOREFRONT_COLORS.danger,
    dangerSoft: STOREFRONT_COLORS.dangerBg,
  };
}
