import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

export interface ChartPoint {
  label: string;
  value: number;
  secondary?: number;
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

const DEFAULT_COLORS = ['#830283', '#C9A86A', '#1A7F37', '#4B004B', '#CF222E', '#2563EB', '#D97706'];

export function AdminAreaChart({
  data,
  height = 175,
  primaryColor = '#830283',
  secondaryColor = '#C9A86A',
  textColor = '#6B5A70',
  gridColor = '#E6DCE8',
  valuePrefix = '',
  secondaryLabel,
}: {
  data: ChartPoint[];
  height?: number;
  primaryColor?: string;
  secondaryColor?: string;
  textColor?: string;
  gridColor?: string;
  valuePrefix?: string;
  secondaryLabel?: string;
}) {
  const safe = data.length > 0 ? data : [{ label: '—', value: 0 }];
  const width = 320;
  const padL = 42;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(
    1,
    ...safe.map((d) => Math.max(Number(d.value) || 0, Number(d.secondary) || 0)),
  );

  const xOf = (i: number) =>
    safe.length <= 1 ? padL + plotW / 2 : padL + (i / (safe.length - 1)) * plotW;
  const yOf = (v: number) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

  const linePath = safe
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(Number(d.value) || 0).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xOf(safe.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const hasSecondary = safe.some((d) => d.secondary != null);
  const secPath = hasSecondary
    ? safe
        .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(Number(d.secondary) || 0).toFixed(1)}`)
        .join(' ')
    : '';

  const labelStep = Math.max(1, Math.ceil(safe.length / 5));

  const formatCompact = (n: number) => {
    if (n >= 1_000_000) return `${valuePrefix}${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${valuePrefix}${(n / 1000).toFixed(0)}k`;
    return `${valuePrefix}${Math.round(n)}`;
  };

  return (
    <View style={{ width: '100%' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="bbAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={primaryColor} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
          </LinearGradient>
        </Defs>

        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          return (
            <React.Fragment key={frac}>
              <Line x1={padL} y1={y} x2={width - padR} y2={y} stroke={gridColor} strokeWidth="0.8" strokeDasharray="3,3" />
              <SvgText x={padL - 5} y={y + 3} fontSize="9" fill={textColor} textAnchor="end">
                {formatCompact(maxVal * frac)}
              </SvgText>
            </React.Fragment>
          );
        })}

        <Path d={areaPath} fill="url(#bbAreaGrad)" />
        <Path d={linePath} fill="none" stroke={primaryColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

        {hasSecondary && (
          <Path d={secPath} fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="4,3" strokeLinecap="round" />
        )}

        {safe.length <= 16 &&
          safe.map((d, i) => (
            <Circle key={i} cx={xOf(i)} cy={yOf(Number(d.value) || 0)} r="3" fill={primaryColor} />
          ))}

        {safe.map((d, i) =>
          i % labelStep === 0 || i === safe.length - 1 ? (
            <SvgText key={i} x={xOf(i)} y={height - 6} fontSize="9" fill={textColor} textAnchor="middle">
              {String(d.label).slice(0, 7)}
            </SvgText>
          ) : null,
        )}
      </Svg>

      {hasSecondary && secondaryLabel ? (
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: primaryColor }]} />
            <Text style={[styles.legendText, { color: textColor }]}>Primary</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: secondaryColor }]} />
            <Text style={[styles.legendText, { color: textColor }]}>{secondaryLabel}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function AdminBarChart({
  data,
  height = 160,
  barColor = '#830283',
  textColor = '#6B5A70',
  gridColor = '#E6DCE8',
}: {
  data: ChartPoint[];
  height?: number;
  barColor?: string;
  textColor?: string;
  gridColor?: string;
}) {
  const safe = data.slice(-14);
  if (!safe.length) {
    return <Text style={{ color: textColor, fontSize: 12, textAlign: 'center', paddingVertical: 16 }}>No data available yet.</Text>;
  }
  const width = 320;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(1, ...safe.map((d) => Number(d.value) || 0));
  const slotW = plotW / safe.length;
  const barW = Math.max(6, Math.min(24, slotW * 0.62));
  const labelStep = Math.max(1, Math.ceil(safe.length / 6));

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {[0, 0.5, 1].map((frac) => {
        const y = padT + plotH * (1 - frac);
        return (
          <React.Fragment key={frac}>
            <Line x1={padL} y1={y} x2={width - padR} y2={y} stroke={gridColor} strokeWidth="0.8" strokeDasharray="3,3" />
            <SvgText x={padL - 5} y={y + 3} fontSize="9" fill={textColor} textAnchor="end">
              {Math.round(maxVal * frac)}
            </SvgText>
          </React.Fragment>
        );
      })}
      {safe.map((d, i) => {
        const h = (Math.max(0, Number(d.value) || 0) / maxVal) * plotH;
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = padT + plotH - h;
        return (
          <React.Fragment key={i}>
            <Rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="3" fill={barColor} />
            {(i % labelStep === 0 || i === safe.length - 1) && (
              <SvgText x={x + barW / 2} y={height - 6} fontSize="8.5" fill={textColor} textAnchor="middle">
                {String(d.label).slice(0, 6)}
              </SvgText>
            )}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export function AdminHorizontalBars({
  items,
  barColor = '#830283',
  trackColor = '#EFE9F0',
  textPrimary = '#1F1323',
  textSecondary = '#6B5A70',
  formatVal,
}: {
  items: Array<{ label: string; value: number; sub?: string; color?: string }>;
  barColor?: string;
  trackColor?: string;
  textPrimary?: string;
  textSecondary?: string;
  formatVal?: (v: number) => string;
}) {
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  return (
    <View style={{ gap: 10 }}>
      {items.map((it, idx) => {
        const pct = Math.min(100, Math.max(3, ((Number(it.value) || 0) / max) * 100));
        return (
          <View key={`${it.label}-${idx}`} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: textPrimary, fontSize: 12.5, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                {it.label}
              </Text>
              <Text style={{ color: textSecondary, fontSize: 12, fontWeight: '700' }}>
                {formatVal ? formatVal(it.value) : String(it.value)}
              </Text>
            </View>
            <View style={{ height: 8, borderRadius: 999, backgroundColor: trackColor, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', borderRadius: 999, backgroundColor: it.color || barColor }} />
            </View>
            {it.sub ? <Text style={{ color: textSecondary, fontSize: 11 }}>{it.sub}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

export function AdminDonutChart({
  slices,
  size = 132,
  textPrimary = '#1F1323',
  textSecondary = '#6B5A70',
  centerLabel = 'Total',
}: {
  slices: Array<{ label: string; value: number; color?: string }>;
  size?: number;
  textPrimary?: string;
  textSecondary?: string;
  centerLabel?: string;
}) {
  const clean = slices
    .filter((s) => Number(s.value) > 0)
    .map((s, i) => ({ ...s, value: Number(s.value), color: s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length] }));
  const total = clean.reduce((sum, s) => sum + s.value, 0);

  if (total <= 0) {
    return <Text style={{ color: textSecondary, fontSize: 12, textAlign: 'center', paddingVertical: 14 }}>No distribution data yet.</Text>;
  }

  const r = size * 0.36;
  const strokeW = size * 0.16;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {clean.map((s, idx) => {
            const frac = s.value / total;
            const dash = frac * circumference;
            const dashOffset = -offset;
            offset += dash;
            return (
              <Circle
                key={idx}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={strokeW}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            );
          })}
        </Svg>
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: textPrimary, fontSize: 16, fontWeight: '800' }}>{total.toLocaleString()}</Text>
            <Text style={{ color: textSecondary, fontSize: 9.5, fontWeight: '700' }}>{centerLabel}</Text>
          </View>
        </View>
      </View>

      <View style={{ flex: 1, gap: 6 }}>
        {clean.slice(0, 6).map((s, idx) => {
          const pct = ((s.value / total) * 100).toFixed(0);
          return (
            <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[styles.dot, { backgroundColor: s.color }]} />
              <Text style={{ color: textPrimary, fontSize: 12, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                {s.label}
              </Text>
              <Text style={{ color: textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                {s.value.toLocaleString()} ({pct}%)
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: { flexDirection: 'row', gap: 14, justifyContent: 'flex-end', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 11, fontWeight: '600' },
});
