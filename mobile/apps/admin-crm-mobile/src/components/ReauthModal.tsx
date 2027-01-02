import React, { useState } from 'react';
import { Alert, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { adminSdk } from '../lib/api';
import { useAdminApp } from '../stores/useAdminApp';
import { useAdminPalette } from '../lib/theme';

/**
 * Reusable Step-Up 2FA Re-Authentication Modal.
 * Exchanges 6-digit TOTP OTP (and optional password) for `x-admin-reauth-token`
 * required by sensitive Admin CRM endpoints (refunds, broadcasts, customer suspend, password reset).
 */
export function ReauthModal({
  visible,
  title = 'Step-Up Security Verification',
  subtitle = 'Enter your 6-digit Authenticator OTP to authorize this sensitive action.',
  onCancel,
  onVerified,
}: {
  visible: boolean;
  title?: string;
  subtitle?: string;
  onCancel: () => void;
  onVerified: (reauthToken: string) => void | Promise<void>;
}) {
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (otp.trim().length < 6) {
      Alert.alert('OTP Required', 'Please enter your 6-digit 2FA code.');
      return;
    }
    setBusy(true);
    try {
      const res = await adminSdk.reauth(otp.trim(), password.trim() || undefined);
      const token = String(res?.reauthToken || res?.token || '');
      if (!token) throw new Error('Re-authentication token was not returned.');
      setOtp('');
      setPassword('');
      await onVerified(token);
    } catch (e: any) {
      Alert.alert('Verification Failed', e?.response?.data?.error || e?.message || 'Invalid OTP or password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.header}>
            <View style={[styles.iconWrap, { backgroundColor: palette.goldTint }]}>
              <ShieldCheck size={20} color={palette.plum} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>{subtitle}</Text>
            </View>
          </View>

          <TextInput
            value={otp}
            onChangeText={setOtp}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="6-digit 2FA OTP *"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.canvas }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Admin Password (optional if OTP suffices)"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.canvas }]}
          />

          <LuxuryButton label="Verify & Continue" loading={busy} onPress={() => void submit()} />
          <LuxuryButton label="Cancel" variant="outline" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(20,10,24,0.72)', justifyContent: 'flex-end' },
  card: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  input: { minHeight: 46, borderRadius: RADIUS.md, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
});
