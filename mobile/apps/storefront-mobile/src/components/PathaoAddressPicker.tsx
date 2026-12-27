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

type PickerStep = 'city' | 'zone' | null;

export function PathaoAddressPicker({ value, onChange, locale }: Props) {
  const isBn = locale === 'bn';
  const [cities, setCities] = useState<Array<{ city_id: number; city_name: string; search_tags?: string | null }>>([]);
  const [zones, setZones] = useState<Array<{ zone_id: number; zone_name: string; search_tags?: string | null }>>([]);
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
    return [];
  }, [cities, modalStep, search, zones]);

  const isVerified = Boolean(value.pathaoCityId && value.pathaoZoneId);

  return (
    <View style={styles.wrap}>
      {/* Full Address */}
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>{isBn ? 'সম্পূর্ণ ঠিকানা *' : 'Full Address *'}</Text>
        <Text style={styles.fieldHelper}>
          {isBn
            ? 'বাসা, রোড, ব্লক ও পরিচিত জায়গা লিখুন (যেমন: বাসা ১৪, রোড ৭, সেক্টর ৪, উত্তরা)'
            : 'House, road, flat/block & landmark (e.g. House 14, Road 7, Sector 4, Uttara)'}
        </Text>
        <TextInput
          value={value.line1}
          onChangeText={(t) => onChange({ ...value, line1: t, line2: '' })}
          placeholder={isBn ? 'যেমন: বাসা ১৪, রোড ৭, সেক্টর ৪, উত্তরা' : 'e.g. House 14, Road 7, Sector 4, Uttara'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
        />
      </View>

      {/* District */}
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>{isBn ? 'জেলা (District) *' : 'District *'}</Text>
        <Text style={styles.fieldHelper}>
          {isBn
            ? 'আপনার ডেলিভারি জেলা বাছুন (যেমন: Dhaka, Chattogram, Sylhet)'
            : 'Select your delivery district (e.g. Dhaka, Chattogram, Sylhet)'}
        </Text>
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
              {value.city || (isBn ? 'জেলা নির্বাচন করুন' : 'Select District')}
            </Text>
            <ChevronDown size={16} color={STOREFRONT_COLORS.textMuted} />
          </Pressable>
        ) : (
          <TextInput
            value={value.city}
            onChangeText={(t) => onChange({ ...value, city: t, pathaoCityId: null })}
            placeholder={isBn ? 'যেমন: Dhaka' : 'e.g. Dhaka'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
        )}
      </View>

      {/* City / Thana */}
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>{isBn ? 'শহর / থানা (City) *' : 'City / Thana *'}</Text>
        <Text style={styles.fieldHelper}>
          {isBn
            ? 'আপনার শহর, থানা বা উপজেলা বাছুন (যেমন: Dhanmondi, Uttara, Mirpur)'
            : 'Select your city, thana or upazila (e.g. Dhanmondi, Uttara, Mirpur)'}
        </Text>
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
              {value.district || (isBn ? 'শহর / থানা নির্বাচন করুন' : 'Select City / Thana')}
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
            placeholder={isBn ? 'যেমন: Dhanmondi, Uttara' : 'e.g. Dhanmondi, Uttara'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
        )}
      </View>

      {/* Optional Postal Code (Area & Line 2 removed) */}
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>{isBn ? 'পোস্টাল কোড (ঐচ্ছিক)' : 'Postal Code (Optional)'}</Text>
        <Text style={styles.fieldHelper}>
          {isBn
            ? 'জানা থাকলে ৪ সংখ্যার পোস্ট কোড দিন — না দিলেও চলবে (যেমন: 1230)'
            : '4-digit area post code if known — optional (e.g. 1230)'}
        </Text>
        <TextInput
          value={value.postalCode || ''}
          onChangeText={(t) => onChange({ ...value, postalCode: t })}
          keyboardType="number-pad"
          placeholder={isBn ? 'যেমন: 1230 (ঐচ্ছিক)' : 'e.g. 1230 (Optional)'}
          placeholderTextColor={STOREFRONT_COLORS.textMuted}
          style={styles.input}
        />
      </View>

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
                ? isBn ? 'জেলা নির্বাচন করুন' : 'Select District'
                : isBn ? 'শহর / থানা নির্বাচন করুন' : 'Select City / Thana'}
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
  wrap: { gap: 12 },
  fieldBlock: { gap: 3 },
  fieldLabel: { fontSize: 13.5, fontWeight: '800', color: STOREFRONT_COLORS.plum },
  fieldHelper: { fontSize: 11.5, color: STOREFRONT_COLORS.textSecondary, lineHeight: 17, marginBottom: 3 },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: STOREFRONT_COLORS.textPrimary,
  },
  selector: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectorText: {
    flex: 1,
    fontSize: 14.5,
    color: STOREFRONT_COLORS.textPrimary,
    fontWeight: '700',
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
