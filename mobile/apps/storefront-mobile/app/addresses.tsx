import React, { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Star, Trash2 } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';
import { PathaoAddressPicker, type VerifiedAddressSelection } from '../src/components/PathaoAddressPicker';

export default function AddressesScreen() {
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [label, setLabel] = useState('Home');
  const [isDefault, setIsDefault] = useState(true);
  const [addr, setAddr] = useState<VerifiedAddressSelection>({
    line1: '',
    city: '',
    district: '',
    area: '',
    pathaoCityId: null,
    pathaoZoneId: null,
    pathaoAreaId: null,
  });

  const addrQ = useQuery({
    queryKey: ['my-addresses'],
    queryFn: storefrontApi.addresses,
    enabled: Boolean(user),
  });

  const addMut = useMutation({
    mutationFn: () =>
      storefrontApi.addAddress({
        label: label.trim() || 'Home',
        line1: addr.line1.trim(),
        city: addr.city.trim(),
        district: addr.district.trim(),
        pathaoCityId: addr.pathaoCityId,
        pathaoZoneId: addr.pathaoZoneId,
        pathaoAreaId: addr.pathaoAreaId,
        pathaoCityName: addr.city.trim(),
        pathaoZoneName: addr.district.trim(),
        pathaoAreaName: addr.area || undefined,
        isDefault,
      }),
    onSuccess: () => {
      setAddr({ line1: '', city: '', district: '', area: '', pathaoCityId: null, pathaoZoneId: null, pathaoAreaId: null });
      Alert.alert(isBn ? 'ঠিকানা সেভ হয়েছে' : 'Address Saved', isBn ? 'চেকআউটে অটোমেটিক কুরিয়ার চার্জ দেখাবে।' : 'Verified address saved for 1-tap checkout.');
      void qc.invalidateQueries({ queryKey: ['my-addresses'] });
    },
    onError: (err: any) => Alert.alert('Error', err?.response?.data?.error || 'Could not save address.'),
  });

  const setDefaultMut = useMutation({
    mutationFn: (item: any) => storefrontApi.updateAddress(Number(item.id), { ...item, isDefault: true }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['my-addresses'] }),
  });

  const delMut = useMutation({
    mutationFn: (id: number) => storefrontApi.deleteAddress(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['my-addresses'] }),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>{isBn ? 'ঠিকানা সেভ করতে সাইন ইন করুন' : 'Sign in to manage saved addresses'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  const list: any[] = Array.isArray(addrQ.data) ? addrQ.data : addrQ.data?.addresses || [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={addrQ.isRefetching} onRefresh={() => void addrQ.refetch()} tintColor={STOREFRONT_COLORS.plum} />}
      >
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'নতুন কুরিয়ার-ভেরিফায়েড ঠিকানা যোগ করুন' : 'Add Courier-Verified Address'}</Text>
          <TextInput
            value={label}
            onChangeText={setLabel}
            placeholder={isBn ? 'লেবেল (Home / Office)' : 'Label (Home / Office)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <PathaoAddressPicker value={addr} onChange={setAddr} locale={locale} />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{isBn ? 'ডিফল্ট ঠিকানা হিসেবে সেট করুন' : 'Set as default address'}</Text>
            <Switch value={isDefault} onValueChange={setIsDefault} trackColor={{ false: '#D9C9AA', true: '#4B004B' }} />
          </View>
          <LuxuryButton
            label={isBn ? 'ঠিকানা সেভ করুন' : 'Save Address'}
            loading={addMut.isPending}
            disabled={!addr.line1.trim() || !addr.city.trim() || !addr.district.trim()}
            onPress={() => addMut.mutate()}
            locale={locale}
          />
        </View>

        {list.map((a: any) => (
          <View key={a.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MapPin size={16} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.title}>{a.label || 'Address'}</Text>
              </View>
              {a.isDefault ? <BadgePill label={isBn ? 'ডিফল্ট' : 'DEFAULT'} tone="success" /> : null}
            </View>
            <Text style={styles.addrText}>
              {a.line1}
              {'\n'}
              {[a.pathaoAreaName, a.district, a.city].filter(Boolean).join(', ')}
            </Text>
            <View style={styles.actions}>
              {!a.isDefault ? (
                <Pressable onPress={() => setDefaultMut.mutate(a)} style={styles.actionPill}>
                  <Star size={14} color={STOREFRONT_COLORS.plum} />
                  <Text style={styles.actionText}>{isBn ? 'ডিফল্ট করুন' : 'Set Default'}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => delMut.mutate(Number(a.id))} style={styles.actionPill}>
                <Trash2 size={14} color={STOREFRONT_COLORS.danger} />
                <Text style={[styles.actionText, { color: STOREFRONT_COLORS.danger }]}>{isBn ? 'মুছুন' : 'Delete'}</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 15.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  switchLabel: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addrText: { fontSize: 13.5, color: STOREFRONT_COLORS.textSecondary, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  actionText: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
});
