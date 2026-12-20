import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircle2, ChevronDown, MapPin, Search, X } from 'lucide-react-native';
import { RADIUS, STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import type { Locale } from '@bloomingbuy/shared-core';
import { storefrontApi } from '../lib/api';

export interface VerifiedAddressSelection {
  line1: string;
  line2?: string;
  postalCode?: string;
  city: string;
  district: string;
  area?: string;
  pathaoCityId: number | null;
  pathaoZoneId: number | null;
  pathaoAreaId: number | null;
}

interface Props {
  value: VerifiedAddressSelection;
  onChange: (next: VerifiedAddressSelection) => void;
  locale: Locale;
}

type PickerStep = 'city' | 'zone' | 'area' | null;

export function PathaoAddressPicker({ value, onChange, locale }: Props) {
  const isBn = locale === 'bn';
  const [cities, setCities] = useState<Array<{ city_id: number; city_name: string; search_tags?: string | null }>>([]);
  const [zones, setZones] = useState<Array<{ zone_id: number; zone_name: string; search_tags?: string | null }>>([]);
  const [areas, setAreas] = useState<Array<{ area_id: number; area_name: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [modalStep, setModalStep] = useState<PickerStep>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    storefrontApi
      .pathaoCities()
      .then((r) => {
        if (Array.isArray(r?.cities)) setCities(r.cities);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!value.pathaoCityId) {
      setZones([]);
      setAreas([]);
      return;
    }
    setLoading(true);
    storefrontApi
      .pathaoZones(value.pathaoCityId)
      .then((r) => {
        if (Array.isArray(r?.zones)) setZones(r.zones);
      })
      .catch(() => setZones([]))
      .finally(() => setLoading(false));
  }, [value.pathaoCityId]);

  useEffect(() => {
    if (!value.pathaoZoneId) {
      setAreas([]);
      return;
    }
    storefrontApi
      .pathaoAreas(value.pathaoZoneId)
      .then((r) => {
        if (Array.isArray(r?.areas)) setAreas(r.areas);
      })
      .catch(() => setAreas([]));
  }, [value.pathaoZoneId]);

  const modalItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (modalStep === 'city') {
      return cities
        .filter((c) => !q || c.city_name.toLowerCase().includes(q) || String(c.search_tags || '').toLowerCase().includes(q))
        .map((c) => ({ id: c.city_id, name: c.city_name }));
    }
    if (modalStep === 'zone') {
      return zones
        .filter((z) => !q || z.zone_name.toLowerCase().includes(q) || String(z.search_tags || '').toLowerCase().includes(q))
        .map((z) => ({ id: z.zone_id, name: z.zone_name }));
    }
    if (modalStep === 'area') {
      return areas
        .filter((a) => !q || a.area_name.toLowerCase().includes(q))
        .map((a) => ({ id: a.area_id, name: a.area_name }));
    }
    return [];
  }, [areas, cities, modalStep, search, zones]);

  const isVerified = Boolean(value.pathaoCityId && value.pathaoZoneId);

  return (
    <View style={styles.wrap}>
      <TextInput
        value={value.line1}
        onChangeText={(t) => onChange({ ...value, line1: t })}
        placeholder={isBn ? 'বাড়ি, রোড, ব্লক / সম্পূর্ণ ঠিকানা *' : 'House, Road, Block / Full Street Address *'}
        placeholderTextColor={STOREFRONT_COLORS.textMuted}
        style={styles.input}
      />

      {/* City Picker */}
      {cities.length > 0 ? (
        <Pressable
          onPress={() => {
            setSearch('');
            setModalStep('city');
          }}
          style={styles.selector}
        >
          <MapPin size={16} color={STOREFRONT_COLORS.plum} />
          <Text style={[styles.selectorText, !value.city && { color: STOREFRONT_COLORS.textMuted }]}>
            {value.city || (isBn ? 'জেলা / শহর নির্বাচন করুন (Steadfast) *' : 'Select District / City (Steadfast) *')}
          </Text>
          <ChevronDown size={16} color={STOREFRONT_COLORS.textMuted} />
        </Pressable>
      ) : (
        <TextInput
          value={value.city}
          onChangeText={(t) => onChange({ ...value, city: t, pathaoCityId: null })}
          placeholder={isBn ? 'শহর (যেমন: Dhaka) *' : 'City (e.g. Dhaka) *'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
        />
      )}

      {/* Zone Picker */}
      {value.pathaoCityId && zones.length > 0 ? (
        <Pressable
          onPress={() => {
            setSearch('');
            setModalStep('zone');
          }}
          style={styles.selector}
        >
          <MapPin size={16} color={STOREFRONT_COLORS.plum} />
          <Text style={[styles.selectorText, !value.district && { color: STOREFRONT_COLORS.textMuted }]}>
            {value.district || (isBn ? 'থানা / পুলিশ স্টেশন নির্বাচন করুন *' : 'Select Police Station / Thana *')}
          </Text>
          {loading ? (
            <ActivityIndicator size="small" color={STOREFRONT_COLORS.plum} />
          ) : (
            <ChevronDown size={16} color={STOREFRONT_COLORS.textMuted} />
          )}
        </Pressable>
      ) : (
        <TextInput
          value={value.district}
          onChangeText={(t) => onChange({ ...value, district: t, pathaoZoneId: null })}
          placeholder={isBn ? 'থানা / জোন (যেমন: Dhanmondi) *' : 'Zone / Thana (e.g. Dhanmondi) *'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
        />
      )}

      {/* Optional Area Picker */}
      {value.pathaoZoneId && areas.length > 0 ? (
        <Pressable
          onPress={() => {
            setSearch('');
            setModalStep('area');
          }}
          style={styles.selector}
        >
          <MapPin size={16} color={STOREFRONT_COLORS.goldInk} />
          <Text style={[styles.selectorText, !value.area && { color: STOREFRONT_COLORS.textMuted }]}>
            {value.area || (isBn ? 'এলাকা (ঐচ্ছিক)' : 'Area (optional)')}
          </Text>
          <ChevronDown size={16} color={STOREFRONT_COLORS.textMuted} />
        </Pressable>
      ) : null}

      {isVerified ? (
        <View style={styles.verifiedBanner}>
          <CheckCircle2 size={16} color={STOREFRONT_COLORS.success} />
          <Text style={styles.verifiedText}>
            {isBn
              ? `Steadfast কুরিয়ার ঠিকানা যাচাই হয়েছে (${value.city} · ${value.district})`
              : `Steadfast Courier verified (${value.city} · ${value.district})`}
          </Text>
        </View>
      ) : null}

      {/* Searchable Geo Picker Modal */}
      <Modal visible={modalStep !== null} animationType="slide">
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {modalStep === 'city'
                ? isBn ? 'শহর নির্বাচন করুন' : 'Select City'
                : modalStep === 'zone'
                ? isBn ? 'থানা / জোন নির্বাচন করুন' : 'Select Zone / Thana'
                : isBn ? 'এলাকা নির্বাচন করুন' : 'Select Area'}
            </Text>
            <Pressable onPress={() => setModalStep(null)} style={styles.closeBtn}>
              <X size={20} color={STOREFRONT_COLORS.plum} />
            </Pressable>
          </View>

          <View style={styles.searchBar}>
            <Search size={16} color={STOREFRONT_COLORS.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={isBn ? 'খুঁজুন…' : 'Search…'}
              placeholderTextColor={STOREFRONT_COLORS.textMuted}
              style={styles.searchInput}
              autoFocus
            />
          </View>

          <FlatList
            data={modalItems}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  if (modalStep === 'city') {
                    onChange({
                      ...value,
                      city: item.name,
                      pathaoCityId: item.id,
                      district: '',
                      pathaoZoneId: null,
                      area: '',
                      pathaoAreaId: null,
                    });
                  } else if (modalStep === 'zone') {
                    onChange({
                      ...value,
                      district: item.name,
                      pathaoZoneId: item.id,
                      area: '',
                      pathaoAreaId: null,
                    });
                  } else if (modalStep === 'area') {
                    onChange({
                      ...value,
                      area: item.name,
                      pathaoAreaId: item.id,
                    });
                  }
                  setModalStep(null);
                }}
                style={styles.optionRow}
              >
                <Text style={styles.optionText}>{item.name}</Text>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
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
  selector: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectorText: {
    flex: 1,
    fontSize: 14,
    color: STOREFRONT_COLORS.textPrimary,
    fontWeight: '600',
  },
  verifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: STOREFRONT_COLORS.successBg,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  verifiedText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: STOREFRONT_COLORS.success,
  },
  modalSafe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 14,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  searchInput: { flex: 1, fontSize: 14, color: STOREFRONT_COLORS.textPrimary },
  optionRow: {
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: STOREFRONT_COLORS.border,
  },
  optionText: { fontSize: 15, color: STOREFRONT_COLORS.textPrimary, fontWeight: '600' },
});
