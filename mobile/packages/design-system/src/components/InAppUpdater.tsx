import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { compareSemver, type Locale, type MobileReleaseInfo } from '@bloomingbuy/shared-core';
import { getFontFamily, getLineHeight, RADIUS, STOREFRONT_COLORS } from '../tokens';
import { LuxuryButton } from './LuxuryButton';
import { BadgePill } from './BadgePill';

export interface OtaDriver {
  checkForUpdate: () => Promise<{ isAvailable: boolean }>;
  fetchUpdate: () => Promise<void>;
  reloadApp: () => Promise<void>;
  getCurrentOtaVersion?: () => string | null;
}

export interface InAppUpdaterCardProps {
  appName: string;
  currentVersion: string;
  currentOtaVersion?: string;
  locale?: Locale;
  fetchRelease: () => Promise<MobileReleaseInfo | null>;
  otaDriver?: OtaDriver;
  autoCheckOnMount?: boolean;
}

type UpdateState = 'idle' | 'checking' | 'up_to_date' | 'ota_available' | 'store_available' | 'downloading' | 'ready_restart' | 'error';

/**
 * Dual In-App Update Engine (Settings -> App Updates + Force Update Modal).
 * Supports BOTH:
 *  1) Instant $0/mo Contabo Self-Hosted OTA updates inside Settings (with 1-tap restart)
 *  2) Official Google Play Store / Apple App Store updates (user's choice!)
 */
export function InAppUpdaterCard({
  appName,
  currentVersion,
  currentOtaVersion = '1.0.0-ota.1',
  locale = 'en',
  fetchRelease,
  otaDriver,
  autoCheckOnMount = true,
}: InAppUpdaterCardProps) {
  const isBn = locale === 'bn';
  const liveOtaVersion = otaDriver?.getCurrentOtaVersion?.() || currentOtaVersion;
  const [state, setState] = useState<UpdateState>('idle');
  const [release, setRelease] = useState<MobileReleaseInfo | null>(null);
  const [message, setMessage] = useState('');

  const checkNow = useCallback(async () => {
    setState('checking');
    setMessage('');
    try {
      const info = await fetchRelease();
      setRelease(info);

      if (info && compareSemver(currentVersion, info.latestVersion) < 0) {
        setState('store_available');
        return;
      }

      let nativeCheckSucceeded = false;
      if (otaDriver) {
        try {
          const otaRes = await otaDriver.checkForUpdate();
          nativeCheckSucceeded = true;
          if (otaRes?.isAvailable) {
            setState('ota_available');
            return;
          }
        } catch {
          // Dev builds without expo-updates manifest fall through cleanly
        }
      }

      if (!nativeCheckSucceeded && info && info.bundleUrl && info.otaVersion && info.otaVersion !== liveOtaVersion) {
        setState('ota_available');
        return;
      }

      setState('up_to_date');
    } catch {
      setState('error');
      setMessage(isBn ? 'আপডেট চেক করা যায়নি। ইন্টারনেট সংযোগ দেখুন।' : 'Could not check for updates. Check your internet connection.');
    }
  }, [currentVersion, fetchRelease, isBn, liveOtaVersion, otaDriver]);

  useEffect(() => {
    if (autoCheckOnMount) {
      void checkNow();
    }
  }, [autoCheckOnMount, checkNow]);

  const applyOta = async () => {
    if (!otaDriver) {
      openStore();
      return;
    }
    setState('downloading');
    try {
      await otaDriver.fetchUpdate();
      setState('ready_restart');
    } catch {
      setState('error');
      setMessage(isBn ? 'ডাউনলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' : 'Download failed. Please try again.');
    }
  };

  const openStore = () => {
    const url =
      Platform.OS === 'ios'
        ? release?.appStoreUrl || 'https://bloomingbuy.shop'
        : release?.playStoreUrl || 'https://play.google.com/store/apps/details?id=com.bloomingbuy.store';
    void Linking.openURL(url);
  };

  const isForceBlocked = Boolean(
    release && (release.forceUpdate || compareSemver(currentVersion, release.minVersion) < 0) && state === 'store_available'
  );

  const notes = isBn
    ? release?.releaseNotesBn || release?.releaseNotesEn || ''
    : release?.releaseNotesEn || release?.releaseNotesBn || '';

  return (
    <>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { fontFamily: getFontFamily(locale, 'bold') }]}>
              {isBn ? 'অ্যাপ আপডেট' : 'App Updates'}
            </Text>
            <Text style={styles.sub}>
              {appName} · v{currentVersion} ({liveOtaVersion})
            </Text>
          </View>
          {state === 'up_to_date' && (
            <BadgePill label={isBn ? 'আপ-টু-ডেট ✓' : 'Up to date ✓'} tone="success" />
          )}
          {(state === 'ota_available' || state === 'store_available') && (
            <BadgePill label={isBn ? 'নতুন আপডেট' : 'Update Ready'} tone="gold" />
          )}
        </View>

        {notes ? (
          <Text style={[styles.notes, { lineHeight: getLineHeight(locale, 13) }]}>{notes}</Text>
        ) : null}

        {message ? <Text style={styles.errText}>{message}</Text> : null}

        <View style={styles.actions}>
          {state === 'ota_available' ? (
            <LuxuryButton
              label={isBn ? 'ইন-অ্যাপ আপডেট ডাউনলোড করুন' : 'Download Instant Update'}
              onPress={applyOta}
              locale={locale}
            />
          ) : state === 'downloading' ? (
            <LuxuryButton
              label={isBn ? 'ডাউনলোড হচ্ছে…' : 'Downloading Update…'}
              loading
              onPress={() => {}}
              locale={locale}
            />
          ) : state === 'ready_restart' ? (
            <LuxuryButton
              label={isBn ? 'রিস্টার্ট করে চালু করুন' : 'Restart & Apply Update'}
              onPress={() => void otaDriver?.reloadApp()}
              variant="plum"
              locale={locale}
            />
          ) : state === 'store_available' ? (
            <LuxuryButton
              label={
                Platform.OS === 'ios'
                  ? isBn
                    ? 'অ্যাপ স্টোর থেকে আপডেট করুন'
                    : 'Update via App Store'
                  : isBn
                  ? 'প্লে স্টোর থেকে আপডেট করুন'
                  : 'Update via Google Play'
              }
              onPress={openStore}
              locale={locale}
            />
          ) : (
            <LuxuryButton
              label={isBn ? 'আপডেট চেক করুন' : 'Check for Updates'}
              loading={state === 'checking'}
              onPress={checkNow}
              variant="outline"
              locale={locale}
            />
          )}
        </View>

        <Text style={styles.footnote}>
          {isBn
            ? 'আপনি সরাসরি অ্যাপের ভেতর থেকে অথবা প্লে স্টোর / অ্যাপ স্টোর থেকে যেকোনো সময় আপডেট করতে পারবেন।'
            : 'Update anytime directly inside App Settings or through Google Play / App Store.'}
        </Text>
      </View>

      {/* Mandatory Update Gate Modal (only when Admin turns on Force Update or minVersion > installed) */}
      <Modal visible={isForceBlocked} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <BadgePill label={isBn ? 'গুরুত্বপূর্ণ আপডেট' : 'Required Update'} tone="gold" />
            <Text style={[styles.modalTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
              {isBn ? 'নতুন সংস্করণ উপলব্ধ' : 'A Newer Version Is Required'}
            </Text>
            <Text style={[styles.notes, { lineHeight: getLineHeight(locale, 14) }]}>
              {notes ||
                (isBn
                  ? 'সেরা অভিজ্ঞতা ও নিরাপত্তার জন্য অনুগ্রহ করে নতুন সংস্করণে আপডেট করুন।'
                  : 'Please update to the latest version for the best checkout and security experience.')}
            </Text>
            <LuxuryButton
              label={isBn ? 'এখনই আপডেট করুন' : 'Update Now'}
              onPress={openStore}
              locale={locale}
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
  sub: {
    fontSize: 12,
    color: STOREFRONT_COLORS.textMuted,
    marginTop: 2,
  },
  notes: {
    fontSize: 13,
    color: STOREFRONT_COLORS.textSecondary,
  },
  errText: {
    fontSize: 12,
    color: STOREFRONT_COLORS.danger,
  },
  actions: {
    marginTop: 4,
  },
  footnote: {
    fontSize: 11,
    color: STOREFRONT_COLORS.textMuted,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(31, 22, 33, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 22,
    gap: 10,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: STOREFRONT_COLORS.plum,
  },
});
