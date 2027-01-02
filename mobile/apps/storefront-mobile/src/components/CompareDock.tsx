import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { GitCompare, X } from 'lucide-react-native';
import { RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { MAX_COMPARE_ITEMS, useStoreApp } from '../stores/useStoreApp';

export function CompareDock({ bottomOffset = 14 }: { bottomOffset?: number }) {
  const { compareIds, clearCompare, locale } = useStoreApp();
  if (compareIds.length === 0) return null;
  const isBn = locale === 'bn';

  return (
    <View style={[styles.wrap, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View style={styles.dock}>
        <View style={styles.left}>
          <GitCompare size={16} color={STOREFRONT_COLORS.plum} />
          <Text style={styles.countText}>
            {isBn ? 'তুলনা' : 'Compare'} ({compareIds.length}/{MAX_COMPARE_ITEMS})
          </Text>
        </View>
        <View style={styles.right}>
          <Pressable
            disabled={compareIds.length < 2}
            onPress={() => router.push('/compare')}
            style={[styles.cta, compareIds.length < 2 && { opacity: 0.45 }]}
          >
            <Text style={styles.ctaText}>
              {compareIds.length < 2
                ? isBn ? 'আরও ১টি যোগ করুন' : 'Add 1 more'
                : isBn ? 'তুলনা দেখুন' : 'Compare Now'}
            </Text>
          </Pressable>
          <Pressable onPress={clearCompare} style={styles.clearBtn} accessibilityLabel="Clear compare">
            <X size={16} color={STOREFRONT_COLORS.plum} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 40,
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#2A002A',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
    gap: 10,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countText: { fontSize: 13, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cta: {
    backgroundColor: STOREFRONT_COLORS.cta,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  ctaText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
