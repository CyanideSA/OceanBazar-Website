import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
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

export interface MandatoryUpdateGateProps {
  appName: string;
  currentVersion: string;
  locale?: Locale;
  fetchRelease: () => Promise<MobileReleaseInfo | null>;
  otaDriver?: OtaDriver;
}

type UpdateState = 'idle' | 'checking' | 'up_to_date' | 'ota_available' | 'store_available' | 'downloading' | 'ready_restart' | 'error';

/**
 * Global Mandatory Update Gate mounted at the root layout of BOTH Storefront and Admin CRM apps.
 * - Automatically checks on app launch AND every time the app resumes from background.
 * - Blocks usage with a non-dismissible full-screen modal whenever an OTA or Store update is required.
 * - Downloads OTA bundles right inside the app and automatically restarts into the latest version.
 */
export function MandatoryUpdateGate({
  appName,
  currentVersion,
  locale = 'en',
  fetchRelease,
  otaDriver,
}: MandatoryUpdateGateProps) {
  const isBn = locale === 'bn';
  const [release, setRelease] = useState<MobileReleaseInfo | null>(null);
  const [mode, setMode] = useState<'none' | 'ota' | 'store'>('none');
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const checkingRef = useRef(false);

  const runCheck = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    try {
      const info = await fetchRelease().catch(() => null);
      if (info) setRelease(info);

      // 1. Check Store binary requirement (minVersion or latestVersion with forceUpdate)
      if (info && (compareSemver(currentVersion, info.minVersion) < 0 || (info.forceUpdate !== false && compareSemver(currentVersion, info.latestVersion) < 0))) {
        setMode('store');
        return;
      }

      // 2. Check live self-hosted Expo OTA manifest via native expo-updates driver
      if (otaDriver) {
        try {
          const otaRes = await otaDriver.checkForUpdate();
          if (otaRes?.isAvailable) {
            if (!info || info.forceUpdate !== false) {
              setMode('ota');
              return;
            }
          }
        } catch {
          // Dev builds without expo-updates manifest do not block
        }
      }

      setMode('none');
    } finally {
      checkingRef.current = false;
    }
  }, [currentVersion, fetchRelease, otaDriver]);

  useEffect(() => {
    void runCheck();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void runCheck();
      }
    });
    return () => sub.remove();
  }, [runCheck]);

  const handleMandatoryAction = async () => {
    setErrorMsg('');
    if (mode === 'ota' && otaDriver) {
      setDownloading(true);
      try {
        await otaDriver.fetchUpdate();
        await otaDriver.reloadApp();
      } catch {
        setDownloading(false);
        setErrorMsg(
          isBn
            ? 'আপডেট ডাউনলোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Could not download update. Please check your connection and tap Try Again.',
        );
      }
      return;
    }

    const isAdminApp = appName.toLowerCase().includes('admin');
    const fallbackAndroidUrl = isAdminApp
      ? 'https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk'
      : 'https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk';
    const url =
      Platform.OS === 'ios'
        ? release?.appStoreUrl || 'https://bloomingbuy.shop'
        : release?.playStoreUrl || fallbackAndroidUrl;
    void Linking.openURL(url);
  };

  if (mode === 'none') return null;

  const notes = isBn
    ? release?.releaseNotesBn || release?.releaseNotesEn || ''
    : release?.releaseNotesEn || release?.releaseNotesBn || '';

  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View style={styles.fullGate}>
        <View style={styles.modalCard}>
          <BadgePill label={isBn ? 'আবশ্যিক আপডেট' : 'Mandatory Update'} tone="gold" />
          <Text style={[styles.modalTitle, { fontFamily: getFontFamily(locale, 'heading') }]}>
            {isBn ? `${appName} আপডেট প্রয়োজন` : `Update Required for ${appName}`}
          </Text>
          <Text style={[styles.notes, { lineHeight: getLineHeight(locale, 14) }]}>
            {notes ||
              (isBn
                ? 'নতুন ফিচার, উন্নত পারফরম্যান্স ও নিরাপত্তার জন্য এখনই সর্বশেষ সংস্করণে আপডেট করুন।'
                : 'Please install the latest update to continue using Blooming Buy with the newest features and security fixes.')}
          </Text>
          {release?.otaVersion ? (
            <Text style={styles.sub}>
              {isBn ? 'নতুন সংস্করণ:' : 'Latest version:'} v{release.latestVersion || currentVersion} ({release.otaVersion})
            </Text>
          ) : null}
          {errorMsg ? <Text style={styles.errText}>{errorMsg}</Text> : null}
          <LuxuryButton
            label={
              downloading
                ? isBn
                  ? 'আপডেট ডাউনলোড ও ইনস্টল হচ্ছে…'
                  : 'Downloading & Installing Update…'
                : errorMsg
                  ? isBn
                    ? 'আবার চেষ্টা করুন'
                    : 'Try Again'
                  : isBn
                    ? 'এখনই আপডেট করুন'
                    : 'Update Now'
            }
            loading={downloading}
            onPress={() => void handleMandatoryAction()}
            locale={locale}
            style={{ marginTop: 14 }}
          />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Dual In-App Update Engine (Settings -> App Updates + Force Update Modal).
 * Supports BOTH:
 *  1) Instant $0/mo Contabo Self-Hosted OTA updates inside Settings (with 1-tap restart)
 *  2) Official Google Play Store / Apple App Store updates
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
      await otaDriver.reloadApp();
    } catch {
      setState('error');
      setMessage(isBn ? 'ডাউনলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' : 'Download failed. Please try again.');
    }
  };

  const openStore = () => {
    const isAdminApp = appName.toLowerCase().includes('admin');
    const fallbackAndroidUrl = isAdminApp
      ? 'https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk'
      : 'https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk';
    const url =
      Platform.OS === 'ios'
        ? release?.appStoreUrl || 'https://bloomingbuy.shop'
        : release?.playStoreUrl || fallbackAndroidUrl;
    void Linking.openURL(url);
  };

  const isForceBlocked = Boolean(
    release &&
      (release.forceUpdate || compareSemver(currentVersion, release.minVersion) < 0) &&
      (state === 'store_available' || state === 'ota_available' || state === 'downloading' || state === 'ready_restart'),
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
            <BadgePill label={isBn ? 'আবশ্যিক আপডেট' : 'Update Required'} tone="gold" />
          )}
        </View>

        {notes ? (
          <Text style={[styles.notes, { lineHeight: getLineHeight(locale, 13) }]}>{notes}</Text>
        ) : null}

        {message ? <Text style={styles.errText}>{message}</Text> : null}

        <View style={styles.actions}>
          {state === 'ota_available' ? (
            <LuxuryButton
              label={isBn ? 'ইন-অ্যাপ আপডেট ডাউনলোড করুন' : 'Download & Install Update'}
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
            ? 'নতুন আপডেট এলে অ্যাপ চালু হওয়ার সাথে সাথেই স্বয়ংক্রিয়ভাবে ইনস্টল করতে বলা হবে।'
            : 'All future updates are mandatory and applied automatically inside the app or via store.'}
        </Text>
      </View>

      {/* Mandatory Update Gate Modal (blocks both OTA and Store updates when Force Update is active) */}
      <Modal visible={isForceBlocked} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <BadgePill label={isBn ? 'আবশ্যিক আপডেট' : 'Required Update'} tone="gold" />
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
              label={
                state === 'downloading'
                  ? isBn ? 'ডাউনলোড হচ্ছে…' : 'Downloading…'
                  : state === 'ready_restart'
                    ? isBn ? 'রিস্টার্ট করুন' : 'Restart Now'
                    : isBn ? 'এখনই আপডেট করুন' : 'Update Now'
              }
              loading={state === 'downloading'}
              onPress={
                state === 'store_available'
                  ? openStore
                  : state === 'ready_restart'
                    ? () => void otaDriver?.reloadApp()
                    : applyOta
              }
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
    lineHeight: 16,
  },
  fullGate: {
    flex: 1,
    backgroundColor: '#FAF8F4',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(26, 8, 28, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: '#FFFFFF',
    padding: 22,
    gap: 10,
    shadowColor: '#4B004B',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: STOREFRONT_COLORS.plum,
  },
});
