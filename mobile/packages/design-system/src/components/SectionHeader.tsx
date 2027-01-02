import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Locale } from '@bloomingbuy/shared-core';
import { getFontFamily, getLineHeight, STOREFRONT_COLORS, TOUCH_MIN } from '../tokens';

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
  locale?: Locale;
}

export function SectionHeader({
  eyebrow,
  title,
  actionLabel,
  onActionPress,
  locale = 'en',
}: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.textWrap}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text
          style={[
            styles.title,
            {
              fontFamily: getFontFamily(locale, 'heading'),
              lineHeight: getLineHeight(locale, 21),
            },
          ]}
        >
          {title}
        </Text>
      </View>
      {actionLabel && onActionPress ? (
        <Pressable onPress={onActionPress} style={styles.actionBtn} accessibilityRole="button">
          <Text style={styles.actionLabel}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  textWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: STOREFRONT_COLORS.goldInk,
    marginBottom: 2,
  },
  title: {
    fontSize: 21,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
  actionBtn: {
    minHeight: TOUCH_MIN,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: STOREFRONT_COLORS.cta,
  },
});
