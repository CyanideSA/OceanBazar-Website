import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { useStoreApp } from '../stores/useStoreApp';

/**
 * Unlocks automatically at the top of Home & Shop ONLY after Admin CRM verifies
 * the customer's Wholesale Application (user.userType === 'wholesale').
 * Personal shoppers never see clutter; verified wholesale buyers get 1-tap switching.
 */
export function WholesaleModeSwitcher() {
  const { user, shoppingMode, setShoppingMode, locale } = useStoreApp();
  const isBn = locale === 'bn';

  if (user?.userType !== 'wholesale') return null;

  const pick = (mode: 'retail' | 'wholesale') => {
    if (mode === shoppingMode) return;
    void Haptics.selectionAsync();
    setShoppingMode(mode);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.pillRow}>
        <Pressable
          onPress={() => pick('retail')}
          style={[styles.seg, shoppingMode === 'retail' && styles.segActive]}
          accessibilityRole="button"
        >
          <Text style={[styles.segText, shoppingMode === 'retail' && styles.segTextActive]}>
            {isBn ? 'পার্সোনাল শপিং' : 'Personal'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => pick('wholesale')}
          style={[styles.seg, shoppingMode === 'wholesale' && styles.segWholesaleActive]}
          accessibilityRole="button"
        >
          <Text style={[styles.segText, shoppingMode === 'wholesale' && styles.segTextActive]}>
            {isBn ? 'হোলসেল মোড ✓' : 'Wholesale Mode ✓'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  pillRow: {
    flexDirection: 'row',
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    padding: 3,
  },
  seg: {
    flex: 1,
    minHeight: TOUCH_MIN - 6,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segActive: {
    backgroundColor: STOREFRONT_COLORS.plum,
  },
  segWholesaleActive: {
    backgroundColor: STOREFRONT_COLORS.cta,
  },
  segText: {
    fontSize: 13,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
});
