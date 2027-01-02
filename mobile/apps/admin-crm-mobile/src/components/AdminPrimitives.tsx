import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { Search, X } from 'lucide-react-native';
import { RADIUS } from '@bloomingbuy/design-system';
import type { useAdminPalette } from '../lib/theme';

export type AdminPalette = ReturnType<typeof useAdminPalette>;

export function AdminCard({
  palette,
  children,
  style,
}: {
  palette: AdminPalette;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }, style]}>
      {children}
    </View>
  );
}

export function KpiGrid({
  palette,
  items,
}: {
  palette: AdminPalette;
  items: Array<{ label: string; value: string; sub?: string; accent?: string; onPress?: () => void }>;
}) {
  return (
    <View style={styles.kpiGrid}>
      {items.map((it, i) => (
        <Pressable
          key={`${it.label}-${i}`}
          disabled={!it.onPress}
          onPress={it.onPress}
          style={[
            styles.kpiTile,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]} numberOfLines={1}>
            {it.label}
          </Text>
          <Text style={[styles.kpiVal, { color: it.accent || palette.textPrimary }]} numberOfLines={1}>
            {it.value}
          </Text>
          {it.sub ? (
            <Text style={[styles.kpiSub, { color: palette.textMuted }]} numberOfLines={1}>
              {it.sub}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

export function PillTabs<T extends string>({
  palette,
  tabs,
  value,
  onChange,
}: {
  palette: AdminPalette;
  tabs: Array<{ key: T; label: string; badge?: number }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={[
              styles.tabPill,
              {
                backgroundColor: active ? palette.plumButton : palette.surface,
                borderColor: active ? palette.plumButton : palette.border,
              },
            ]}
          >
            <Text style={{ color: active ? '#FFFFFF' : palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
              {t.label}
              {t.badge != null && t.badge > 0 ? ` (${t.badge})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SearchBar({
  palette,
  value,
  onChangeText,
  placeholder = 'Search…',
}: {
  palette: AdminPalette;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Search size={15} color={palette.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        style={[styles.searchInput, { color: palette.textPrimary }]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={8}>
          <X size={15} color={palette.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function MiniActionBtn({
  label,
  onPress,
  bg,
  fg,
  icon,
  disabled,
}: {
  label: string;
  onPress: () => void;
  bg: string;
  fg: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.miniBtn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }]}
    >
      {icon}
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export function SheetModal({
  visible,
  title,
  palette,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  palette: AdminPalette;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={18} color={palette.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function EmptyOrLoading({
  loading,
  palette,
  message = 'No records found.',
}: {
  loading?: boolean;
  palette: AdminPalette;
  message?: string;
}) {
  if (loading) {
    return (
      <View style={{ paddingVertical: 32, alignItems: 'center', gap: 8 }}>
        <ActivityIndicator color={palette.plum} />
        <Text style={{ color: palette.textSecondary, fontSize: 12 }}>Loading live data…</Text>
      </View>
    );
  }
  return (
    <View style={{ paddingVertical: 28, alignItems: 'center' }}>
      <Text style={{ color: palette.textSecondary, fontSize: 13 }}>{message}</Text>
    </View>
  );
}

export function FieldLabel({ palette, text }: { palette: AdminPalette; text: string }) {
  return <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>{text}</Text>;
}

export function FieldInput({
  palette,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  secureTextEntry,
  autoCapitalize,
}: {
  palette: AdminPalette;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'email-address' | 'phone-pad' | 'number-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={palette.textMuted}
      multiline={multiline}
      keyboardType={keyboardType}
      secureTextEntry={secureTextEntry}
      autoCapitalize={autoCapitalize}
      style={[
        styles.input,
        {
          color: palette.textPrimary,
          borderColor: palette.border,
          backgroundColor: palette.canvas,
        },
        multiline && { minHeight: 86, textAlignVertical: 'top', paddingTop: 10 },
      ]}
    />
  );
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const adminUiStyles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  cardTitle: { fontSize: 14.5, fontWeight: '800' },
  subText: { fontSize: 12, lineHeight: 17.5 },
  divider: { height: 1, marginVertical: 4 },
});

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiTile: { width: '48.2%', borderRadius: RADIUS.lg, borderWidth: 1, padding: 12, gap: 3 },
  kpiLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  kpiVal: { fontSize: 18, fontWeight: '800' },
  kpiSub: { fontSize: 11 },
  tabRow: { gap: 8, paddingVertical: 2 },
  tabPill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 13.5 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    minHeight: 36,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(18,8,22,0.72)', justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', flex: 1 },
  closeBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  modalBody: { padding: 18, gap: 12, paddingBottom: 34 },
  fieldLabel: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  input: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5 },
});
