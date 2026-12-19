import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { useStoreApp } from '../stores/useStoreApp';

export function LanguageWelcomeModal() {
  const { hasPickedLanguage, setLocale } = useStoreApp();

  const choose = (lang: 'bn' | 'en') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLocale(lang, true);
  };

  return (
    <Modal visible={!hasPickedLanguage} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.monogram}>
            <Text style={styles.monogramText}>BB</Text>
          </View>

          <Text style={styles.brand}>Blooming Buy</Text>
          <Text style={styles.subtitle}>Quality & Integrity · Bangladesh</Text>

          <Text style={styles.prompt}>বাংলা নাকি English?</Text>
          <Text style={styles.hint}>
            Choose your preferred language — you can switch anytime in Settings.
          </Text>

          <View style={styles.btnStack}>
            <Pressable
              onPress={() => choose('bn')}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryLabel}>বাংলা (Bangla)</Text>
            </Pressable>

            <Pressable
              onPress={() => choose('en')}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] }]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryLabel}>English</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(75, 0, 75, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 26,
    alignItems: 'center',
  },
  monogram: {
    height: 62,
    width: 62,
    borderRadius: 31,
    backgroundColor: STOREFRONT_COLORS.plum,
    borderWidth: 2,
    borderColor: STOREFRONT_COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  monogramText: {
    color: STOREFRONT_COLORS.goldSoft,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1,
  },
  brand: {
    fontSize: 24,
    fontWeight: '800',
    color: STOREFRONT_COLORS.plum,
  },
  subtitle: {
    fontSize: 12,
    color: STOREFRONT_COLORS.goldInk,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 2,
    marginBottom: 18,
  },
  prompt: {
    fontSize: 19,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
    textAlign: 'center',
  },
  hint: {
    fontSize: 12,
    color: STOREFRONT_COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 18,
  },
  btnStack: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    minHeight: TOUCH_MIN + 4,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.cta,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_MIN + 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: STOREFRONT_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  secondaryLabel: {
    color: STOREFRONT_COLORS.plum,
    fontSize: 15,
    fontWeight: '700',
  },
});
