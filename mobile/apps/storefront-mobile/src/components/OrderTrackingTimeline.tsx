import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import {
  Anchor,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Package,
  Ship,
  Truck,
  Waves,
} from 'lucide-react-native';
import { BadgePill, RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import type { Locale } from '@bloomingbuy/shared-core';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const WAVE_D = 'M0,34 C166,8 334,60 500,34 C666,8 834,60 1000,34';
const WATER_FILL_D = 'M0,56 V38 Q250,48 500,38 T1000,38 V56 Z';

export const TRACKING_STEPS = [
  { key: 'placed', labelEn: 'Order Placed', labelBn: 'অর্ডার গৃহীত', Icon: Waves },
  { key: 'processing', labelEn: 'Processing', labelBn: 'প্রস্তুতি চলছে', Icon: Package },
  { key: 'shipped', labelEn: 'Shipped', labelBn: 'কুরিয়ারে পাঠানো', Icon: Ship },
  { key: 'out_for_delivery', labelEn: 'Out for Delivery', labelBn: 'ডেলিভারির পথে', Icon: Truck },
  { key: 'delivered', labelEn: 'Delivered', labelBn: 'ডেলিভারি সম্পন্ন', Icon: CheckCircle2 },
] as const;

export interface TrackingEventItem {
  at?: string;
  timestamp?: string;
  createdAt?: string;
  message?: string;
  note?: string;
  status?: string;
  location?: string;
}

export function getTrackingStageIndex(status?: string | null): number {
  const s = String(status || '').toLowerCase();
  if (s === 'cancelled' || s === 'refunded' || s === 'returned') return -1;
  if (s === 'delivered') return 4;
  if (s === 'out_for_delivery' || s === 'in_transit') return 3;
  if (s === 'shipped') return 2;
  if (s === 'processing' || s === 'confirmed') return 1;
  return 0;
}

export function OrderTrackingTimeline({
  status,
  events = [],
  estimatedDate,
  locale = 'en',
}: {
  status?: string | null;
  events?: TrackingEventItem[];
  estimatedDate?: string | null;
  locale?: Locale;
}) {
  const isBn = locale === 'bn';
  const stageIdx = getTrackingStageIndex(status);
  const isCancelled = stageIdx === -1;
  const effective = Math.max(0, Math.min(4, stageIdx));

  const [activityOpen, setActivityOpen] = useState(true);

  const boatProgress = useRef(new Animated.Value(0)).current;
  const boatBob = useRef(new Animated.Value(0)).current;
  const waveFlow = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(boatProgress, {
      toValue: isCancelled ? 0 : effective / 4,
      duration: 950,
      easing: Easing.bezier(0.33, 1, 0.68, 1),
      useNativeDriver: false,
    }).start();
  }, [boatProgress, effective, isCancelled]);

  useEffect(() => {
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(boatBob, { toValue: -4, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(boatBob, { toValue: 2, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const flowLoop = Animated.loop(
      Animated.timing(waveFlow, { toValue: -32, duration: 1800, easing: Easing.linear, useNativeDriver: false }),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.28, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    bobLoop.start();
    flowLoop.start();
    pulseLoop.start();
    return () => {
      bobLoop.stop();
      flowLoop.stop();
      pulseLoop.stop();
    };
  }, [boatBob, pulse, waveFlow]);

  const boatLeftPct = boatProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['8%', '86%'],
  });

  // Approximate SVG path length of WAVE_D (~1040 units) for dash progress fill
  const progressDashOffset = boatProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1040, 0],
  });

  const currentLabel = isCancelled
    ? isBn ? 'বাতিল / রিফান্ড' : 'Cancelled'
    : isBn
      ? TRACKING_STEPS[effective].labelBn
      : TRACKING_STEPS[effective].labelEn;

  const sortedEvents = [...events].sort((a, b) => {
    const ta = new Date(a.at || a.timestamp || a.createdAt || 0).getTime();
    const tb = new Date(b.at || b.timestamp || b.createdAt || 0).getTime();
    return tb - ta;
  });

  return (
    <View style={styles.wrap}>
      {/* Header Row — exact Web OrderTrackingTimeline */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.eyebrow}>{isBn ? 'শিপমেন্ট ট্র্যাক করুন' : 'TRACK SHIPMENT'}</Text>
          <Text style={styles.currentLabel}>
            {isBn ? 'বর্তমান ধাপ: ' : 'Current: '}
            <Text style={{ color: isCancelled ? STOREFRONT_COLORS.danger : STOREFRONT_COLORS.plum }}>
              {currentLabel}
            </Text>
          </Text>
          {estimatedDate ? (
            <Text style={styles.estText}>
              {isBn ? 'সম্ভাব্য ডেলিভারি: ' : 'Est. '}
              {estimatedDate}
            </Text>
          ) : null}
        </View>
        {isCancelled ? (
          <View style={styles.cancelPill}>
            <Anchor size={13} color={STOREFRONT_COLORS.danger} />
            <Text style={styles.cancelPillText}>{isBn ? 'বাতিল' : 'Cancelled'}</Text>
          </View>
        ) : (
          <View style={styles.livePill}>
            <Ship size={13} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.livePillText}>{isBn ? 'লাইভ আপডেট' : 'Live updates'}</Text>
          </View>
        )}
      </View>

      {/* WAVY OCEAN & BOBBING SAILING BOAT ANIMATION (Exact Web SVG Wave Geometry!) */}
      <View style={[styles.waveStage, isCancelled && { opacity: 0.4 }]}>
        <Svg width="100%" height={74} viewBox="0 0 1000 56" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="bbWaterFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#830283" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#830283" stopOpacity="0" />
            </LinearGradient>
            <LinearGradient id="bbWaveGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#4B004B" stopOpacity="1" />
              <Stop offset="60%" stopColor="#830283" stopOpacity="0.92" />
              <Stop offset="100%" stopColor="#C9A86A" stopOpacity="0.95" />
            </LinearGradient>
          </Defs>

          {/* Water Fill Sheen */}
          <Path d={WATER_FILL_D} fill="url(#bbWaterFill)" />

          {/* Layer 1: Base Ocean Track */}
          <Path d={WAVE_D} fill="none" stroke="#E0D3E6" strokeWidth={4} strokeLinecap="round" />

          {/* Layer 2: Flowing Current Dashes */}
          <AnimatedPath
            d={WAVE_D}
            fill="none"
            stroke="rgba(131, 2, 131, 0.35)"
            strokeWidth={2.6}
            strokeDasharray="10 18"
            strokeDashoffset={waveFlow}
            strokeLinecap="round"
          />

          {/* Layer 3: Animated Progress Stroke */}
          {!isCancelled ? (
            <AnimatedPath
              d={WAVE_D}
              fill="none"
              stroke="url(#bbWaveGrad)"
              strokeWidth={4.5}
              strokeDasharray="1040"
              strokeDashoffset={progressDashOffset}
              strokeLinecap="round"
            />
          ) : null}
        </Svg>

        {/* Travelling Bobbing Boat Marker */}
        <Animated.View
          style={[
            styles.boatPos,
            {
              left: boatLeftPct,
              transform: [{ translateX: -20 }, { translateY: boatBob }],
            },
          ]}
        >
          <View style={styles.boatCircle}>
            <Ship size={19} color="#FFFFFF" />
          </View>
        </Animated.View>
      </View>

      {/* 5-Step Horizontal Milestone Row */}
      <View style={styles.milestonesRow}>
        {TRACKING_STEPS.map((st, idx) => {
          const Icon = st.Icon;
          const done = !isCancelled && idx < effective;
          const current = !isCancelled && idx === effective;
          const active = !isCancelled && idx <= effective;
          return (
            <View key={st.key} style={styles.milestoneCol}>
              <View style={styles.nodeWrap}>
                {current ? (
                  <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulse }] }]} />
                ) : null}
                <View
                  style={[
                    styles.nodeCircle,
                    current && styles.nodeCurrent,
                    done && styles.nodeDone,
                    !active && { opacity: 0.45 },
                  ]}
                >
                  <Icon
                    size={15}
                    color={current ? '#FFFFFF' : active ? STOREFRONT_COLORS.plum : STOREFRONT_COLORS.textMuted}
                  />
                </View>
              </View>
              <Text
                numberOfLines={2}
                style={[
                  styles.milestoneLabel,
                  current && { color: STOREFRONT_COLORS.plum, fontWeight: '800' },
                  !active && { color: STOREFRONT_COLORS.textMuted },
                ]}
              >
                {isBn ? st.labelBn : st.labelEn}
              </Text>
              {current ? (
                <View style={styles.nowDot}>
                  <Text style={styles.nowText}>{isBn ? 'চলমান' : 'Now'}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Collapsible Shipment Activity Feed (Exact Web Parity) */}
      <View style={styles.activityBox}>
        <Pressable onPress={() => setActivityOpen((v) => !v)} style={styles.activityHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Clock size={14} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.activityTitle}>
              {isBn
                ? `শিপমেন্ট অ্যাক্টিভিটি (${sortedEvents.length})`
                : `Shipment activity (${sortedEvents.length})`}
            </Text>
          </View>
          {activityOpen ? (
            <ChevronUp size={16} color={STOREFRONT_COLORS.plum} />
          ) : (
            <ChevronDown size={16} color={STOREFRONT_COLORS.plum} />
          )}
        </Pressable>

        {activityOpen ? (
          sortedEvents.length > 0 ? (
            <View style={styles.activityList}>
              {sortedEvents.map((ev, i) => {
                const when = ev.at || ev.timestamp || ev.createdAt;
                return (
                  <View key={i} style={[styles.activityRow, i === 0 && styles.activityRowFirst]}>
                    <View style={[styles.actDot, i === 0 && styles.actDotLatest]} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <Text style={styles.actMsg}>
                          {ev.message || ev.note || String(ev.status || 'Status updated').replace(/_/g, ' ')}
                        </Text>
                        {ev.status ? (
                          <BadgePill label={String(ev.status).replace(/_/g, ' ').toUpperCase()} tone={i === 0 ? 'plum' : 'neutral'} />
                        ) : null}
                      </View>
                      {ev.location ? <Text style={styles.actMeta}>{ev.location}</Text> : null}
                      {when ? (
                        <Text style={styles.actMeta}>
                          {new Date(when).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={styles.emptyAct}>
              {isBn
                ? 'কুরিয়ার থেকে স্ক্যান আপডেট এলেই এখানে রিয়েল-টাইম অ্যাক্টিভিটি দেখা যাবে।'
                : 'Real-time courier scan checkpoints will appear here as your parcel moves.'}
            </Text>
          )
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 14,
    gap: 12,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  currentLabel: { fontSize: 15, fontWeight: '800', color: STOREFRONT_COLORS.textPrimary },
  estText: { fontSize: 11.5, color: STOREFRONT_COLORS.textMuted },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: '#F6E8F8',
    borderWidth: 1,
    borderColor: 'rgba(131, 2, 131, 0.25)',
  },
  livePillText: { fontSize: 11, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  cancelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  cancelPillText: { fontSize: 11, fontWeight: '800', color: STOREFRONT_COLORS.danger },
  waveStage: {
    height: 76,
    position: 'relative',
    justifyContent: 'center',
    borderRadius: RADIUS.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    overflow: 'hidden',
  },
  boatPos: {
    position: 'absolute',
    top: 14,
  },
  boatCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: STOREFRONT_COLORS.plum,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4B004B',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  milestonesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 4,
  },
  milestoneCol: { flex: 1, alignItems: 'center', gap: 5 },
  nodeWrap: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(131, 2, 131, 0.22)',
  },
  nodeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCurrent: { backgroundColor: STOREFRONT_COLORS.plum, borderColor: STOREFRONT_COLORS.plum },
  nodeDone: { borderColor: STOREFRONT_COLORS.plum, backgroundColor: STOREFRONT_COLORS.goldTint },
  milestoneLabel: { fontSize: 10.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary, textAlign: 'center', lineHeight: 14 },
  nowDot: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.goldTint,
  },
  nowText: { fontSize: 9.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  activityBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  activityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  activityTitle: { fontSize: 12.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  activityList: { padding: 12, gap: 10 },
  activityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  activityRowFirst: { paddingBottom: 4 },
  actDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: STOREFRONT_COLORS.borderStrong, marginTop: 5 },
  actDotLatest: { backgroundColor: STOREFRONT_COLORS.cta },
  actMsg: { fontSize: 12.5, fontWeight: '700', color: STOREFRONT_COLORS.textPrimary, flex: 1 },
  actMeta: { fontSize: 11, color: STOREFRONT_COLORS.textMuted },
  emptyAct: { padding: 12, fontSize: 12, color: STOREFRONT_COLORS.textMuted, lineHeight: 17 },
});
