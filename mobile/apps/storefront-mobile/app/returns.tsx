import React, { useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function ReturnsScreen() {
  const params = useLocalSearchParams<{ orderId?: string }>();
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';

  const [orderId, setOrderId] = useState(String(params.orderId || ''));
  const [reason, setReason] = useState('Damaged or wrong item');
  const [description, setDescription] = useState('');

  const returnsQ = useQuery({
    queryKey: ['my-returns'],
    queryFn: () => storefrontApi.returns(),
    enabled: Boolean(user),
  });

  const createMut = useMutation({
    mutationFn: () =>
      storefrontApi.createReturn({
        orderId: orderId.trim(),
        reason: reason.trim(),
        description: description.trim() || undefined,
      }),
    onSuccess: () => {
      setOrderId('');
      setDescription('');
      Alert.alert(
        isBn ? 'রিটার্ন রিকোয়েস্ট জমা হয়েছে' : 'Return Request Submitted',
        isBn ? 'আমাদের টিম শীঘ্রই যাচাই করে আপনাকে জানাবে।' : 'Our support team will review your return/refund request shortly.',
      );
      void qc.invalidateQueries({ queryKey: ['my-returns'] });
    },
    onError: (err: any) => Alert.alert('Return Error', err?.response?.data?.error || 'Could not submit return.'),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>{isBn ? 'রিটার্ন দেখতে সাইন ইন করুন' : 'Sign in to manage returns & refunds'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  const list: any[] = Array.isArray(returnsQ.data) ? returnsQ.data : returnsQ.data?.returns || [];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={returnsQ.isRefetching} onRefresh={() => void returnsQ.refetch()} tintColor={STOREFRONT_COLORS.plum} />
        }
      >
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'নতুন রিটার্ন / রিফান্ড রিকোয়েস্ট' : 'Request a Return or Refund'}</Text>
          <TextInput
            value={orderId}
            onChangeText={setOrderId}
            placeholder={isBn ? 'অর্ডার আইডি (My Orders থেকে কপি করুন)' : 'Order ID (from My Orders)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder={isBn ? 'কারণ (যেমন: ক্ষতিগ্রস্ত বা ভুল পণ্য)' : 'Reason (e.g. Damaged / Wrong item)'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder={isBn ? 'বিস্তারিত লিখুন…' : 'Additional details…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]}
          />
          <LuxuryButton
            label={isBn ? 'রিটার্ন রিকোয়েস্ট পাঠান' : 'Submit Return Request'}
            loading={createMut.isPending}
            disabled={!orderId.trim() || !reason.trim()}
            onPress={() => createMut.mutate()}
            locale={locale}
          />
        </View>

        <Text style={styles.secHeading}>{isBn ? 'আপনার রিটার্ন হিস্ট্রি' : 'Your Return Requests'}</Text>
        {list.length === 0 ? (
          <Text style={styles.muted}>{isBn ? 'এখনও কোনো রিটার্ন রিকোয়েস্ট নেই।' : 'No return requests yet.'}</Text>
        ) : (
          list.map((r: any) => (
            <View key={r.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.orderTitle}>Order #{r.order?.orderNumber || r.orderId}</Text>
                <BadgePill label={String(r.status || 'pending').toUpperCase()} tone="plum" />
              </View>
              <Text style={styles.reason}>{r.reason}</Text>
              {r.description ? <Text style={styles.muted}>{r.description}</Text> : null}
            </View>
          ))
        )}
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
  title: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  secHeading: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.plum, marginTop: 4 },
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderTitle: { fontSize: 14, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  reason: { fontSize: 13.5, fontWeight: '600', color: STOREFRONT_COLORS.textPrimary },
  muted: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary },
});
