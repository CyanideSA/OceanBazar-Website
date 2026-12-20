import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import { normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminProfilePhoto } from '../lib/api';
import { useAdminApp } from '../stores/useAdminApp';

/**
 * Interactive Admin CRM Profile Avatar (Upload / Change / Delete).
 * Exact parity with Web `AdminProfileAvatar.jsx`:
 * - Tap avatar → pick & upload via POST /api/admin/governance/profile-image
 * - Tap ✕ badge → remove via DELETE /api/admin/governance/profile-image
 */
export function AdminProfileAvatar({ size = 44 }: { size?: number }) {
  const admin = useAdminApp((s) => s.admin);
  const setAdmin = useAdminApp((s) => s.setAdmin);
  const [busy, setBusy] = useState(false);

  const rawSrc = admin?.profileImage ? normalizeMediaUrl(admin.profileImage) : null;
  const initial = (admin?.name || admin?.username || 'A').charAt(0).toUpperCase();

  const pickAndUpload = async () => {
    if (busy || !admin) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Allow photo library access to update your Admin profile photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.82,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setBusy(true);
      const nextUrl = await uploadAdminProfilePhoto(res.assets[0].uri);
      setAdmin({ ...admin, profileImage: nextUrl });
      Alert.alert('Profile Photo Updated', 'Your Admin CRM avatar is synced across Mobile & Web.');
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.response?.data?.error || e?.message || 'Could not upload profile photo.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    if (busy || !admin || !rawSrc) return;
    Alert.alert('Remove Profile Photo', 'Delete your current Admin profile photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Photo',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await adminSdk.deleteProfileImage();
            setAdmin({ ...admin, profileImage: null });
          } catch (e: any) {
            Alert.alert('Remove Failed', e?.response?.data?.error || e?.message || 'Could not remove photo.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={{ width: size, height: size, position: 'relative' }}>
      <Pressable
        onPress={() => void pickAndUpload()}
        disabled={busy}
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : rawSrc ? (
          <Image source={{ uri: rawSrc }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />
        ) : (
          <Text style={[styles.initial, { fontSize: Math.max(14, size * 0.4) }]}>{initial}</Text>
        )}
      </Pressable>

      {rawSrc ? (
        <Pressable
          onPress={confirmRemove}
          disabled={busy}
          hitSlop={8}
          style={[styles.badge, { backgroundColor: '#B42318' }]}
        >
          <X size={11} color="#FFFFFF" />
        </Pressable>
      ) : (
        <Pressable
          onPress={() => void pickAndUpload()}
          disabled={busy}
          hitSlop={8}
          style={[styles.badge, { backgroundColor: '#C9A86A' }]}
        >
          <Camera size={11} color="#4B004B" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    backgroundColor: '#4B004B',
    borderWidth: 2,
    borderColor: '#C9A86A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: { color: '#FFFFFF', fontWeight: '800' },
  badge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
