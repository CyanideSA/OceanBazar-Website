import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Edit3, Minus, Plus, PlusCircle, ScanLine, Search } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';

export default function AdminCatalogScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const canEdit = hasAdminPermission(admin?.role, 'products', 'edit');

  const productsQuery = useQuery({
    queryKey: ['admin-products', search],
    queryFn: () =>
      adminSdk.products({
        limit: 50,
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const stockMut = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      adminSdk.adjustInventory(id, delta, 'Mobile Admin quick adjust'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err: any) => Alert.alert('Stock Update Failed', err?.response?.data?.error || err?.message),
  });

  const openBarcodeScanner = async () => {
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        Alert.alert('Camera Permission', 'Camera access is needed to scan product SKU barcodes.');
        return;
      }
    }
    setScannerOpen(true);
  };

  const products: Array<Record<string, any>> = Array.isArray(productsQuery.data)
    ? productsQuery.data
    : productsQuery.data?.products || productsQuery.data?.data || [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Catalog & Stock</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canEdit ? (
            <Pressable
              onPress={() => router.push('/product-editor')}
              style={[styles.scanBtn, { backgroundColor: '#830283' }]}
            >
              <PlusCircle size={16} color="#FFFFFF" />
              <Text style={styles.scanBtnText}>Add</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={openBarcodeScanner}
            style={[styles.scanBtn, { backgroundColor: palette.plumButton }]}
          >
            <ScanLine size={16} color="#FFFFFF" />
            <Text style={styles.scanBtnText}>Scan</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Search size={16} color={palette.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search product, SKU, tag, brand…"
          placeholderTextColor={palette.textMuted}
          style={[styles.searchInput, { color: palette.textPrimary }]}
        />
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={productsQuery.isRefetching}
            onRefresh={() => void productsQuery.refetch()}
            tintColor={palette.plum}
          />
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            {productsQuery.isLoading ? 'Loading products…' : 'No products matched your search.'}
          </Text>
        }
        renderItem={({ item }) => {
          const thumb =
            item.primaryImage ||
            item.productAssets?.find((a: any) => a.isPrimary && a.assetType !== 'video')?.url ||
            item.productAssets?.[0]?.url ||
            (typeof item.images?.[0] === 'string' ? item.images[0] : item.images?.[0]?.url) ||
            item.imageUrl;
          const stock = Number(item.stock ?? item.stockQuantity ?? 0);
          const retailRow = Array.isArray(item.pricing)
            ? item.pricing.find((p: any) => p.customerType === 'retail') || item.pricing[0]
            : item.pricing?.retail;
          const price = Number(retailRow?.price ?? item.retailPrice ?? item.salePrice ?? item.price ?? 0);

          return (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Pressable
                onPress={() => (canEdit ? router.push({ pathname: '/product-editor', params: { id: String(item.id) } }) : null)}
                style={styles.row}
              >
                {thumb ? (
                  <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" />
                ) : (
                  <View style={[styles.thumb, { backgroundColor: palette.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}>
                    <Camera size={20} color={palette.textMuted} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.prodTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                    {item.titleEn || item.title || item.name}
                  </Text>
                  <Text style={[styles.sku, { color: palette.textMuted }]}>
                    SKU: {item.sku || item.id} · {formatBdt(price, 'en')}
                  </Text>
                  <View style={styles.badgeRow}>
                    <BadgePill
                      label={stock <= 5 ? `Low Stock: ${stock}` : `In Stock: ${stock}`}
                      tone={stock <= 5 ? 'gold' : 'success'}
                    />
                    {item.status === 'draft' ? <BadgePill label="DRAFT" tone="neutral" /> : null}
                  </View>
                </View>
              </Pressable>

              <View style={styles.controlsRow}>
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() => stockMut.mutate({ id: String(item.id), delta: -1 })}
                    style={[styles.stepBtn, { borderColor: palette.border }]}
                  >
                    <Minus size={15} color={palette.textPrimary} />
                  </Pressable>
                  <Text style={[styles.stockNum, { color: palette.textPrimary }]}>{stock}</Text>
                  <Pressable
                    onPress={() => stockMut.mutate({ id: String(item.id), delta: 1 })}
                    style={[styles.stepBtn, { borderColor: palette.border }]}
                  >
                    <Plus size={15} color={palette.textPrimary} />
                  </Pressable>
                </View>

                {canEdit ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/product-editor', params: { id: String(item.id) } })}
                    style={[styles.uploadBtn, { backgroundColor: palette.goldTint }]}
                  >
                    <Edit3 size={14} color={palette.plum} />
                    <Text style={[styles.uploadText, { color: palette.plum }]}>Edit Product</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={scannerOpen} animationType="slide">
        <View style={styles.scannerWrap}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'qr'] }}
            onBarcodeScanned={(res) => {
              setScannerOpen(false);
              if (res?.data) setSearch(String(res.data));
            }}
          />
          <View style={styles.scannerFooter}>
            <Text style={styles.scannerHint}>Point camera at a Blooming Buy SKU barcode</Text>
            <LuxuryButton label="Close Scanner" onPress={() => setScannerOpen(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: { fontSize: 22, fontWeight: '800' },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  scanBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 12, gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  thumb: { width: 68, height: 68, borderRadius: 12 },
  prodTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  sku: { fontSize: 12 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 2 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockNum: { fontSize: 15, fontWeight: '800', minWidth: 26, textAlign: 'center' },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  uploadText: { fontSize: 12, fontWeight: '700' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  scannerWrap: { flex: 1, backgroundColor: '#000' },
  scannerFooter: { position: 'absolute', left: 20, right: 20, bottom: 40, gap: 12 },
  scannerHint: {
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 10,
    borderRadius: 10,
  },
});
