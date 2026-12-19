import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { Locale } from '@bloomingbuy/shared-core';
import { getFontFamily, getLineHeight, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '../tokens';

export interface LuxuryButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'plum' | 'outline' | 'gold' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  locale?: Locale;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function LuxuryButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  locale = 'en',
  icon,
  style,
  accessibilityLabel,
}: LuxuryButtonProps) {
  const isDisabled = disabled || loading;

  const bgByVariant = {
    primary: STOREFRONT_COLORS.cta,
    plum: STOREFRONT_COLORS.plum,
    outline: STOREFRONT_COLORS.surface,
    gold: STOREFRONT_COLORS.goldSoft,
    ghost: 'transparent',
  }[variant];

  const textByVariant = {
    primary: '#FFFFFF',
    plum: '#FFFFFF',
    outline: STOREFRONT_COLORS.plum,
    gold: STOREFRONT_COLORS.plum,
    ghost: STOREFRONT_COLORS.cta,
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: pressed && variant === 'primary' ? STOREFRONT_COLORS.ctaPressed : bgByVariant,
          borderColor:
            variant === 'outline'
              ? STOREFRONT_COLORS.borderStrong
              : variant === 'gold'
              ? STOREFRONT_COLORS.gold
              : 'transparent',
          borderWidth: variant === 'outline' || variant === 'gold' ? 1 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textByVariant} />
      ) : (
        <>
          {icon}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.label,
              {
                color: textByVariant,
                fontFamily: getFontFamily(locale, 'bold'),
                lineHeight: getLineHeight(locale, 15),
              },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 20,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
