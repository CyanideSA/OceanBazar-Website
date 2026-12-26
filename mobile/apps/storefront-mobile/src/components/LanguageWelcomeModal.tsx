import React from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../stores/useStoreApp';

const BRAND_LOGO = require('../../assets/bloomingbuy-logo.png');

/**
 * First-Launch Luxury Language Selector ("বাংলা / English").
 * Remembers user choice forever in SecureStore; switchable anytime in Settings.
 */
export function LanguageWelcomeModal() {
  const { hasPickedLanguage, setLocale } = useStoreApp();

  return (
    <Modal visible={!hasPickedLanguage} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Image source={BRAND_LOGO} style={styles.logo} resizeMode="contain" />
          <Text style={styles.tagline}>QUALITY & INTEGRITY · BANGLADESH</Text>

          <View style={styles.divider} />

          <Text style={styles.question}>বাংলা / English</Text>
          <Text style={styles.sub}>
            আপনার পছন্দের ভাষা বেছে নিন — পরে Settings থেকে পরিবর্তন করতে পারবেন।{'\n'}
            Choose your preferred language — switch anytime in Settings.
          </Text>

          <View style={styles.btnCol}>
            <LuxuryButton
              label="বাংলা (Bangla)"
              variant="primary"
              locale="bn"
              onPress={() => setLocale('bn', true)}
            />
            <LuxuryButton
              label="English"
              variant="outline"
              locale="en"
              onPress={() => setLocale('en', true)}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 22, 33, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 26,
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 190,
    height: 64,
  },
  tagline: {
    fontSize: 10,
    letterSpacing: 1.8,
    color: STOREFRONT_COLORS.goldInk,
    fontWeight: '700',
  },
  divider: {
    width: 48,
    height: 1.5,
    backgroundColor: STOREFRONT_COLORS.gold,
    marginVertical: 4,
  },
  question: {
    fontSize: 22,
    fontWeight: '800',
    color: STOREFRONT_COLORS.plum,
    textAlign: 'center',
  },
  sub: {
    fontSize: 12.5,
    lineHeight: 20,
    color: STOREFRONT_COLORS.textSecondary,
    textAlign: 'center',
  },
  btnCol: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
});
