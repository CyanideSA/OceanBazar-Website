import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Camera,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FolderTree,
  Minus,
  Plus,
  PlusCircle,
  ScanLine,
  Square,
  Trash2,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, hasAdminPermission } from '@bloomingbuy/shared-core';
import { adminSdk } from '../../src/lib/api';
import { useAdminApp } from '../../src/stores/useAdminApp';
import { useAdminPalette } from '../../src/lib/theme';
import { KpiGrid, MiniActionBtn, PillTabs, SearchBar, adminUiStyles } from '../../src/components/AdminPrimitives';
import { exportCsvReport } from '../../src/components/CsvExportHelper';

type ProductTab = 'all' | 'draft' | 'published' | 'suspended';

export default function AdminCatalogScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const admin = useAdminApp((s) => s.admin);
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [tab, setTab] = useState<ProductTab>('published');
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const canEdit = hasAdminPermission(admin?.role, 'products', 'edit');
  const canDelete = hasAdminPermission(admin?.role, 'products', 'delete');

  const statusParam = tab === 'published' ? 'active' : tab === 'all' ? undefined : tab;

  const productsQuery = useQuery({
    queryKey: ['admin-products', tab, search],
    queryFn: () =>
      adminSdk.products({
        limit: 60,
        ...(statusParam ? { status: statusParam } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-products'] });
    void qc.invalidateQueries({ queryKey: ['admin-overview'] });
  };

  const stockMut = useMutation({
    mutationFn: ({ id, delta }: { id: string; delta: number }) =>
      adminSdk.adjustInventory(id, delta, 'Mobile Admin quick adjust'),
    onSuccess: invalidate,
    onError: (err: any) => Alert.alert('Stock Update Failed', err?.response?.data?.error || err?.message),
  });

  const duplicateMut = useMutation({
    mutationFn: (id: string) => adminSdk.duplicateProduct(id),
    onSuccess: () => {
      Alert.alert('Duplicated', 'Product copied as Draft.');
      invalidate();
    },
    onError: (err: any) => Alert.alert('Duplicate Failed', err?.response?.data?.error || err?.message),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => adminSdk.updateProduct(id, { status }),
    onSuccess: invalidate,
    onError: (err: any) => Alert.alert('Status Update Failed', err?.response?.data?.error || err?.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => adminSdk.deleteProduct(id),
    onSuccess: invalidate,
    onError: (err: any) => Alert.alert('Delete Failed', err?.response?.data?.error || err?.message),
  });

  const bulkRun = async (action: 'active' | 'draft' | 'suspended' | 'delete') => {
    if (!selectedIds.length) return;
    const run = async () => {
      for (const id of selectedIds) {
        if (action === 'delete') await adminSdk.deleteProduct(id).catch(() => {});
        else await adminSdk.updateProduct(id, { status: action }).catch(() => {});
      }
      setSelectedIds([]);
      invalidate();
      Alert.alert('Bulk Update Complete', `Applied "${action}" to ${selectedIds.length} products.`);
    };
    if (action === 'delete') {
      Alert.alert('Delete Selected', `Permanently delete ${selectedIds.length} selected products?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void run() },
      ]);
    } else {
      await run();
    }
  };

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

  const stats = useMemo(() => {
    const lowStock = products.filter((p) => Number(p.stock ?? p.stockQuantity ?? 0) <= 5).length;
    const published = products.filter((p) => String(p.status || '').toLowerCase() === 'active').length;
    return { total: Number(productsQuery.data?.total ?? products.length), published, lowStock };
  }, [products, productsQuery.data]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExport = () => {
    const source = selectedIds.length ? products.filter((p) => selectedIds.includes(String(p.id))) : products;
    void exportCsvReport(
      `bloomingbuy_products_${tab}`,
      ['ID', 'Title', 'SKU', 'Status', 'Stock', 'Retail Price (BDT)'],
      source.map((p) => {
        const retailRow = Array.isArray(p.pricing)
          ? p.pricing.find((r: any) => r.customerType === 'retail') || p.pricing[0]
          : p.pricing?.retail;
        return [
          p.id,
          p.titleEn || p.title || p.name || '',
          p.sku || '',
          p.status || '',
          Number(p.stock ?? p.stockQuantity ?? 0),
          Number(retailRow?.price ?? p.retailPrice ?? p.price ?? 0),
        ];
      }),
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Products</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() => router.push('/module/catalog')}
            style={[styles.iconChip, { backgroundColor: palette.goldTint }]}
          >
            <FolderTree size={14} color={palette.plum} />
            <Text style={{ color: palette.plum, fontSize: 11.5, fontWeight: '700' }}>Explorer</Text>
          </Pressable>
          <Pressable
            onPress={handleExport}
            style={[styles.iconChip, { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }]}
          >
            <Download size={14} color={palette.plum} />
          </Pressable>
          <Pressable onPress={openBarcodeScanner} style={[styles.iconChip, { backgroundColor: palette.plumButton }]}>
            <ScanLine size={14} color="#FFFFFF" />
          </Pressable>
          {canEdit ? (
            <Pressable onPress={() => router.push('/product-editor')} style={[styles.iconChip, { backgroundColor: '#830283' }]}>
              <PlusCircle size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>New</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <KpiGrid
          palette={palette}
          items={[
            { label: 'Total Catalog', value: String(stats.total), accent: palette.textPrimary },
            { label: 'Published', value: String(stats.published), accent: palette.success },
            { label: 'Low Stock (≤5)', value: String(stats.lowStock), accent: palette.danger },
            { label: 'Selected', value: String(selectedIds.length), accent: palette.plum },
          ]}
        />
        <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search title, SKU, tag, brand…" />
        <PillTabs
          palette={palette}
          tabs={[
            { key: 'all', label: 'All' },
            { key: 'published', label: 'Published' },
            { key: 'draft', label: 'Draft' },
            { key: 'suspended', label: 'Suspended' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {selectedIds.length > 0 && canEdit ? (
          <View style={[styles.bulkBar, { backgroundColor: palette.goldTint, borderColor: palette.gold }]}>
            <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 12 }}>
              {selectedIds.length} selected:
            </Text>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="Publish" onPress={() => void bulkRun('active')} bg={palette.success} fg="#FFFFFF" />
              <MiniActionBtn label="Draft" onPress={() => void bulkRun('draft')} bg={palette.surface} fg={palette.textPrimary} />
              <MiniActionBtn label="Suspend" onPress={() => void bulkRun('suspended')} bg={palette.warning} fg="#1F1323" />
              {canDelete ? (
                <MiniActionBtn label="Delete" onPress={() => void bulkRun('delete')} bg={palette.danger} fg="#FFFFFF" />
              ) : null}
            </View>
          </View>
        ) : null}
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={productsQuery.isRefetching} onRefresh={() => void productsQuery.refetch()} tintColor={palette.plum} />
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            {productsQuery.isLoading ? 'Loading products…' : 'No products in this tab.'}
          </Text>
        }
        renderItem={({ item }) => {
          const id = String(item.id);
          const isChecked = selectedIds.includes(id);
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
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: isChecked ? palette.plum : palette.border }]}>
              <View style={styles.row}>
                <Pressable onPress={() => toggleSelect(id)} hitSlop={8} style={{ paddingTop: 2 }}>
                  {isChecked ? <CheckSquare size={18} color={palette.plum} /> : <Square size={18} color={palette.textMuted} />}
                </Pressable>
                <Pressable
                  onPress={() => (canEdit ? router.push({ pathname: '/product-editor', params: { id } }) : null)}
                  style={{ flex: 1, flexDirection: 'row', gap: 10 }}
                >
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" />
                  ) : (
                    <View style={[styles.thumb, { backgroundColor: palette.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}>
                      <Camera size={18} color={palette.textMuted} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[styles.prodTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                      {item.titleEn || item.title || item.name}
                    </Text>
                    <Text style={[styles.sku, { color: palette.textMuted }]}>
                      SKU: {item.sku || id} · {formatBdt(price, 'en')}
                    </Text>
                    <View style={adminUiStyles.rowWrap}>
                      <BadgePill label={stock <= 5 ? `Low: ${stock}` : `Stock: ${stock}`} tone={stock <= 5 ? 'gold' : 'success'} />
                      <BadgePill label={String(item.status || 'active').toUpperCase()} tone="plum" />
                    </View>
                  </View>
                </Pressable>
              </View>

              <View style={styles.controlsRow}>
                <View style={styles.stepper}>
                  <Pressable onPress={() => stockMut.mutate({ id, delta: -1 })} style={[styles.stepBtn, { borderColor: palette.border }]}>
                    <Minus size={14} color={palette.textPrimary} />
                  </Pressable>
                  <Text style={[styles.stockNum, { color: palette.textPrimary }]}>{stock}</Text>
                  <Pressable onPress={() => stockMut.mutate({ id, delta: 1 })} style={[styles.stepBtn, { borderColor: palette.border }]}>
                    <Plus size={14} color={palette.textPrimary} />
                  </Pressable>
                </View>

                {canEdit ? (
                  <View style={adminUiStyles.rowWrap}>
                    <MiniActionBtn
                      label="Edit"
                      onPress={() => router.push({ pathname: '/product-editor', params: { id } })}
                      bg={palette.goldTint}
                      fg={palette.plum}
                      icon={<Edit3 size={12} color={palette.plum} />}
                    />
                    <MiniActionBtn
                      label="Copy"
                      onPress={() => duplicateMut.mutate(id)}
                      bg={palette.surfaceMuted}
                      fg={palette.textPrimary}
                      icon={<Copy size={12} color={palette.plum} />}
                    />
                    <MiniActionBtn
                      label={item.status === 'suspended' ? 'Publish' : 'Suspend'}
                      onPress={() => statusMut.mutate({ id, status: item.status === 'suspended' ? 'active' : 'suspended' })}
                      bg={palette.surfaceMuted}
                      fg={palette.textSecondary}
                      icon={<Archive size={12} color={palette.textSecondary} />}
                    />
                    {canDelete ? (
                      <MiniActionBtn
                        label=""
                        onPress={() =>
                          Alert.alert('Delete Product', `Delete "${item.titleEn || id}" permanently?`, [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Delete', style: 'destructive', onPress: () => deleteMut.mutate(id) },
                          ])
                        }
                        bg={palette.dangerSoft}
                        fg={palette.danger}
                        icon={<Trash2 size={13} color={palette.danger} />}
                      />
                    ) : null}
                  </View>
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
  iconChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  bulkBar: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 12, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  thumb: { width: 64, height: 64, borderRadius: 12 },
  prodTitle: { fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
  sku: { fontSize: 11.5 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stockNum: { fontSize: 14, fontWeight: '800', minWidth: 22, textAlign: 'center' },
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
