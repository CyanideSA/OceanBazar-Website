import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { RADIUS, STOREFRONT_COLORS } from '../tokens';

export interface BadgePillProps {
  label: string;
  tone?: 'gold' | 'plum' | 'magenta' | 'success' | 'danger' | 'neutral';
  style?: StyleProp<ViewStyle>;
}

export function BadgePill({ label, tone = 'gold', style }: BadgePillProps) {
  const palette = {
    gold: { bg: STOREFRONT_COLORS.goldSoft, fg: STOREFRONT_COLORS.plum, border: STOREFRONT_COLORS.gold },
    plum: { bg: STOREFRONT_COLORS.plum, fg: '#FFFFFF', border: STOREFRONT_COLORS.plum },
    magenta: { bg: STOREFRONT_COLORS.cta, fg: '#FFFFFF', border: STOREFRONT_COLORS.cta },
    success: { bg: STOREFRONT_COLORS.successBg, fg: STOREFRONT_COLORS.success, border: '#A7F3D0' },
    danger: { bg: STOREFRONT_COLORS.dangerBg, fg: STOREFRONT_COLORS.danger, border: '#FECACA' },
    neutral: { bg: STOREFRONT_COLORS.surfaceSubtle, fg: STOREFRONT_COLORS.textSecondary, border: STOREFRONT_COLORS.border },
  }[tone];

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      <Text style={[styles.text, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
