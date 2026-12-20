import React, { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Gift, Share2, Sparkles } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function RewardsScreen() {
  const qc = useQueryClient();
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';
  const [claimCode, setClaimCode] = useState('');

  const balQ = useQuery({ queryKey: ['ob-points-bal'], queryFn: storefrontApi.obPointsBalance, enabled: Boolean(user) });
  const ledgerQ = useQuery({ queryKey: ['ob-points-ledger'], queryFn: () => storefrontApi.obPointsLedger(1), enabled: Boolean(user) });
  const refCodeQ = useQuery({ queryKey: ['ref-code'], queryFn: storefrontApi.referralMyCode, enabled: Boolean(user) });
  const refStatsQ = useQuery({ queryKey: ['ref-stats'], queryFn: storefrontApi.referralStats, enabled: Boolean(user) });

  const claimMut = useMutation({
    mutationFn: () => storefrontApi.referralClaim(claimCode.trim().toUpperCase()),
    onSuccess: () => {
      setClaimCode('');
      Alert.alert(isBn ? 'সফল!' : 'Claimed!', isBn ? 'রেফারেল বোনাস যোগ হয়েছে।' : 'Referral code applied!');
      void qc.invalidateQueries({ queryKey: ['ob-points-bal'] });
    },
    onError: (err: any) => Alert.alert('Claim Failed', err?.response?.data?.error || 'Could not claim referral code.'),
  });

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <Gift size={42} color={STOREFRONT_COLORS.plum} />
        <Text style={styles.title}>{isBn ? 'ব্লুম পয়েন্ট ও রেফারেল দেখতে সাইন ইন করুন' : 'Sign in to view Bloom Points & Referrals'}</Text>
        <LuxuryButton label={isBn ? 'সাইন ইন করুন' : 'Sign In'} onPress={() => router.push('/auth')} locale={locale} />
      </SafeAreaView>
    );
  }

  const balance = Number(balQ.data?.balance ?? 0);
  const tier = String(balQ.data?.tier || 'Bronze');
  const myCode = String(refCodeQ.data?.code || refCodeQ.data?.referralCode || '');
  const ledger: any[] = Array.isArray(ledgerQ.data) ? ledgerQ.data : ledgerQ.data?.entries || ledgerQ.data?.ledger || [];

  const copyCode = async () => {
    if (!myCode) return;
    await Clipboard.setStringAsync(myCode);
    Alert.alert(isBn ? 'কপি হয়েছে' : 'Copied', myCode);
  };

  const shareReferral = () => {
    if (!myCode) return;
    const shareUrl = refCodeQ.data?.shareUrl || `https://bloomingbuy.shop/${locale}/auth/register?ref=${myCode}`;
    void Share.share({
      message: isBn
        ? `Blooming Buy-এ আমার রেফারেল কোড ${myCode} ব্যবহার করে অ্যাকাউন্ট খুলুন আর +১০০ ব্লুম পয়েন্ট বোনাস পান! ${shareUrl}`
        : `Join Blooming Buy with my referral code ${myCode} and get +100 bonus Bloom Points! ${shareUrl}`,
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={balQ.isRefetching}
            onRefresh={() => {
              void balQ.refetch();
              void ledgerQ.refetch();
              void refStatsQ.refetch();
            }}
            tintColor={STOREFRONT_COLORS.plum}
          />
        }
      >
        {/* Bloom Points Luxury Card */}
        <View style={styles.heroCard}>
          <View style={styles.rowBetween}>
            <BadgePill label={`${tier.toUpperCase()} TIER`} tone="gold" />
            <Sparkles size={20} color="#F2E4C6" />
          </View>
          <Text style={styles.balNum}>{balance.toLocaleString()}</Text>
          <Text style={styles.balLabel}>{isBn ? 'ব্লুম পয়েন্ট (Bloom Points)' : 'Available Bloom Points'}</Text>
          <Text style={styles.balSub}>
            {isBn ? 'চেকআউটে সরাসরি ডিসকাউন্ট হিসেবে ব্যবহার করুন।' : 'Redeem directly at checkout for instant BDT savings.'}
          </Text>
        </View>

        {/* Referral Card */}
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'বন্ধুদের রেফার করুন ও আয় করুন' : 'Refer Friends & Earn Bloom Points'}</Text>
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>{myCode || 'LOADING…'}</Text>
            <Pressable onPress={copyCode} style={styles.iconBtn}>
              <Copy size={18} color={STOREFRONT_COLORS.plum} />
            </Pressable>
            <Pressable onPress={shareReferral} style={styles.iconBtn}>
              <Share2 size={18} color={STOREFRONT_COLORS.cta} />
            </Pressable>
          </View>
          <Text style={styles.muted}>
            {isBn
              ? `ক্লিক: ${refStatsQ.data?.clickCount ?? 0} · সফল রেফারেল: ${refStatsQ.data?.signupCount ?? 0} · অর্জিত পয়েন্ট: ${refStatsQ.data?.earnedPoints ?? 0}`
              : `Clicks: ${refStatsQ.data?.clickCount ?? 0} · Referred signups: ${refStatsQ.data?.signupCount ?? 0} · Earned: ${refStatsQ.data?.earnedPoints ?? 0} pts`}
          </Text>
          <Text style={[styles.muted, { fontSize: 11.5 }]}>
            {isBn
              ? 'বন্ধু সাইন আপ করলেই আপনি +২০০ এবং আপনার বন্ধু +১০০ ব্লুম পয়েন্ট পাবেন।'
              : 'Earn +200 Bloom Points when a friend registers with your code — and they get +100 Welcome Points!'}
          </Text>

          <View style={styles.claimRow}>
            <TextInput
              value={claimCode}
              onChangeText={setClaimCode}
              autoCapitalize="characters"
              placeholder={isBn ? 'বন্ধুর রেফারেল কোড' : "Friend's referral code"}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={[styles.input, { flex: 1 }]}
            />
            <LuxuryButton
              label={isBn ? 'ক্লেইম' : 'Claim'}
              variant="outline"
              loading={claimMut.isPending}
              disabled={!claimCode.trim()}
              onPress={() => claimMut.mutate()}
              locale={locale}
            />
          </View>
        </View>

        {/* Points Ledger */}
        <View style={styles.card}>
          <Text style={styles.title}>{isBn ? 'পয়েন্ট হিস্ট্রি' : 'Points History'}</Text>
          {ledger.length === 0 ? (
            <Text style={styles.muted}>{isBn ? 'প্রথম অর্ডার করলেই ব্লুম পয়েন্ট জমা হবে!' : 'Place your first order to start earning Bloom Points!'}</Text>
          ) : (
            ledger.slice(0, 20).map((e: any, i: number) => (
              <View key={e.id || i} style={styles.ledgerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ledgerTitle}>{e.reason || e.type || 'Bloom Points'}</Text>
                  <Text style={styles.muted}>{e.createdAt ? new Date(e.createdAt).toLocaleDateString() : ''}</Text>
                </View>
                <Text
                  style={[
                    styles.ledgerPts,
                    { color: Number(e.points ?? e.delta ?? 0) >= 0 ? STOREFRONT_COLORS.success : STOREFRONT_COLORS.danger },
                  ]}
                >
                  {Number(e.points ?? e.delta ?? 0) >= 0 ? '+' : ''}
                  {e.points ?? e.delta ?? 0}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  heroCard: {
    borderRadius: RADIUS.xl,
    backgroundColor: STOREFRONT_COLORS.plum,
    padding: 22,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balNum: { fontSize: 38, fontWeight: '800', color: '#FAF8F4', marginTop: 6 },
  balLabel: { fontSize: 14, fontWeight: '700', color: '#F2E4C6' },
  balSub: { fontSize: 12, color: '#DEC9E3', marginTop: 2 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: STOREFRONT_COLORS.goldSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  codeText: { flex: 1, fontSize: 18, fontWeight: '800', letterSpacing: 2, color: STOREFRONT_COLORS.plum },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  claimRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 },
  input: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 12,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
  },
  muted: { fontSize: 12.5, color: STOREFRONT_COLORS.textSecondary },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  ledgerTitle: { fontSize: 13.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary },
  ledgerPts: { fontSize: 15, fontWeight: '800' },
});
