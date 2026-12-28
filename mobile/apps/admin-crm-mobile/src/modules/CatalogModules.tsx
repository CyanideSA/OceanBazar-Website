import React, { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Copy,
  Edit3,
  Folder,
  FolderInput,
  FolderPlus,
  Image as ImageIcon,
  Package,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../lib/api';
import { AdminAreaChart, AdminHorizontalBars } from '../components/AdminCharts';
import { BloomingBlogModule } from '../components/BloomingBlogModule';
import {
  AdminCard,
  EmptyOrLoading,
  FieldInput,
  FieldLabel,
  KpiGrid,
  MiniActionBtn,
  PillTabs,
  SearchBar,
  SheetModal,
  adminUiStyles,
  formatShortDate,
  type AdminPalette,
} from '../components/AdminPrimitives';

// ─── #5 CATALOG EXPLORER (File-Navigator Folder Tree + Full CRUD + Move) ────
export function CatalogExplorerModule({ palette }: { palette: AdminPalette }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<'folders' | 'all'>('folders');
  const [currentCatId, setCurrentCatId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [newCatModal, setNewCatModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ id: string; nameEn: string; nameBn: string; imageUrl: string } | null>(null);
  const [moveProductTarget, setMoveProductTarget] = useState<any>(null);
  const [moveFolderTarget, setMoveFolderTarget] = useState<any>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameBn, setCatNameBn] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [uploadingIcon, setUploadingIcon] = useState(false);

  const contentsQ = useQuery({
    queryKey: ['admin-explorer-contents', currentCatId],
    queryFn: () => (currentCatId ? adminSdk.categoryContents(currentCatId, { page: 1, size: 100 }) : adminSdk.rootContents()),
  });

  const allCatsQ = useQuery({
    queryKey: ['admin-cats'],
    queryFn: () => adminSdk.categories(),
  });

  const allProductsQ = useQuery({
    queryKey: ['admin-explorer-all-products'],
    queryFn: () => adminSdk.products({ limit: 150 }),
  });

  const breadcrumbQ = useQuery({
    queryKey: ['admin-explorer-bc', currentCatId],
    queryFn: () => adminSdk.categoryBreadcrumb(currentCatId!),
    enabled: Boolean(currentCatId),
  });

  const searchQ = useQuery({
    queryKey: ['admin-explorer-search', search],
    queryFn: () => adminSdk.catalogSearch(search.trim()),
    enabled: search.trim().length >= 2,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-explorer-contents'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-bc'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-all-products'] });
    void qc.invalidateQueries({ queryKey: ['admin-cats'] });
    void qc.invalidateQueries({ queryKey: ['admin-products'] });
  };

  const uploadCategoryImage = async (onUrl: (url: string) => void) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow gallery access to upload a category icon.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingIcon(true);
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder: 'categories',
        mimeType: asset.mimeType || undefined,
        fileName: asset.fileName || undefined,
      });
      if (up.url) onUrl(up.url);
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.message || 'Could not upload category image');
    } finally {
      setUploadingIcon(false);
    }
  };

  const createCatMut = useMutation({
    mutationFn: () =>
      adminSdk.createCategory({
        nameEn: catNameEn.trim(),
        nameBn: catNameBn.trim() || catNameEn.trim(),
        parentId: currentCatId || undefined,
        imageUrl: catImageUrl.trim() || undefined,
      }),
    onSuccess: () => {
      setCatNameEn('');
      setCatNameBn('');
      setCatImageUrl('');
      setNewCatModal(false);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Create Failed', e?.response?.data?.error || e?.message),
  });

  const renameCatMut = useMutation({
    mutationFn: () =>
      adminSdk.updateCategory(renameTarget!.id, {
        nameEn: renameTarget!.nameEn.trim(),
        nameBn: renameTarget!.nameBn.trim() || renameTarget!.nameEn.trim(),
        imageUrl: renameTarget!.imageUrl.trim() || null,
      }),
    onSuccess: () => {
      setRenameTarget(null);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Update Failed', e?.response?.data?.error || e?.message),
  });

  const deleteCatMut = useMutation({
    mutationFn: (id: string) => adminSdk.deleteCategory(id, true),
    onSuccess: invalidate,
    onError: (e: any) => Alert.alert('Delete Failed', e?.response?.data?.error || e?.message),
  });

  const moveProdMut = useMutation({
    mutationFn: ({ productId, categoryId }: { productId: string; categoryId: string }) =>
      adminSdk.moveProduct(productId, categoryId),
    onSuccess: () => {
      setMoveProductTarget(null);
      invalidate();
      Alert.alert('Moved!', 'Product moved to the selected category folder.');
    },
    onError: (e: any) => Alert.alert('Move Failed', e?.response?.data?.error || e?.message),
  });

  const moveFolderMut = useMutation({
    mutationFn: ({ id, newParentId }: { id: string; newParentId: string | null }) =>
      adminSdk.moveCategory(id, newParentId),
    onSuccess: () => {
      setMoveFolderTarget(null);
      invalidate();
      Alert.alert('Moved!', 'Folder moved cleanly.');
    },
    onError: (e: any) => Alert.alert('Move Failed', e?.response?.data?.error || e?.message),
  });

  const dupProdMut = useMutation({
    mutationFn: (id: string) => adminSdk.duplicateProduct(id),
    onSuccess: () => {
      invalidate();
      Alert.alert('Duplicated', 'Product copy created.');
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const delProdMut = useMutation({
    mutationFn: (id: string) => adminSdk.deleteProduct(id),
    onSuccess: invalidate,
    onError: (e: any) => Alert.alert('Delete Failed', e?.response?.data?.error || e?.message),
  });

  const data: any = search.trim().length >= 2 ? searchQ.data || {} : contentsQ.data || {};
  // Backend returns `{ subfolders, products, brands }`! Always read `subfolders` first!
  const folders: any[] = data.subfolders || data.categories || data.subcategories || data.folders || [];
  const folderProducts: any[] = data.products || [];
  const allCatalogProducts: any[] = allProductsQ.data?.products || (Array.isArray(allProductsQ.data) ? allProductsQ.data : []);
  const allCategories: any[] = Array.isArray(allCatsQ.data) ? allCatsQ.data : allCatsQ.data?.categories || [];

  const breadcrumbs: any[] = Array.isArray(breadcrumbQ.data)
    ? breadcrumbQ.data
    : breadcrumbQ.data?.breadcrumb || breadcrumbQ.data?.path || [];

  const shownProducts =
    viewMode === 'all' && search.trim().length < 2
      ? allCatalogProducts
      : folderProducts;

  const parentBreadcrumbId = breadcrumbs.length >= 2 ? String(breadcrumbs[breadcrumbs.length - 2].id) : null;

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Folders Here', value: String(folders.length), accent: palette.gold },
          { label: currentCatId ? 'In This Folder' : 'Uncategorized', value: String(folderProducts.length), accent: palette.plum },
          { label: 'Total Catalog', value: String(allCatalogProducts.length), accent: palette.success },
          { label: 'All Categories', value: String(allCategories.length), accent: palette.textPrimary },
        ]}
      />

      <PillTabs
        palette={palette}
        value={viewMode}
        onChange={setViewMode}
        tabs={[
          { key: 'folders', label: 'Folder Explorer', badge: folders.length },
          { key: 'all', label: 'All Store Products', badge: allCatalogProducts.length },
        ]}
      />

      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search categories & products in Explorer…" />

      {viewMode === 'folders' && (
        <>
          {/* Breadcrumb Bar */}
          <View style={adminUiStyles.rowWrap}>
            {currentCatId && (
              <MiniActionBtn
                label="Up"
                onPress={() => setCurrentCatId(parentBreadcrumbId)}
                bg={palette.goldTint}
                fg={palette.plum}
                icon={<ArrowLeft size={12} color={palette.plum} />}
              />
            )}
            <MiniActionBtn
              label="Root Catalog"
              onPress={() => setCurrentCatId(null)}
              bg={!currentCatId ? palette.plumButton : palette.surfaceMuted}
              fg={!currentCatId ? '#FFFFFF' : palette.textPrimary}
            />
            {breadcrumbs.map((b: any) => (
              <MiniActionBtn
                key={String(b.id)}
                label={`/ ${b.nameEn || b.name}`}
                onPress={() => setCurrentCatId(String(b.id))}
                bg={String(b.id) === currentCatId ? palette.plumButton : palette.surfaceMuted}
                fg={String(b.id) === currentCatId ? '#FFFFFF' : palette.textPrimary}
              />
            ))}
          </View>
        </>
      )}

      {/* Toolbar Actions */}
      <View style={adminUiStyles.rowWrap}>
        <MiniActionBtn
          label={currentCatId ? 'New Subfolder' : 'New Folder'}
          onPress={() => {
            setCatNameEn('');
            setCatNameBn('');
            setCatImageUrl('');
            setNewCatModal(true);
          }}
          bg={palette.plumButton}
          fg="#FFFFFF"
          icon={<FolderPlus size={13} color="#FFFFFF" />}
        />
        <MiniActionBtn
          label="New Product Here"
          onPress={() =>
            router.push(
              currentCatId
                ? { pathname: '/product-editor', params: { categoryId: currentCatId } }
                : '/product-editor',
            )
          }
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Plus size={13} color={palette.plum} />}
        />
      </View>

      {contentsQ.isLoading || (viewMode === 'all' && allProductsQ.isLoading) ? (
        <EmptyOrLoading loading palette={palette} />
      ) : null}

      {/* Folders / Categories (shown in Folder Explorer mode or search) */}
      {(viewMode === 'folders' || search.trim().length >= 2) && folders.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
            {currentCatId ? `Subfolders (${folders.length})` : `Category Folders (${folders.length})`}
          </Text>
          {folders.map((f: any, idx: number) => {
            const pCount = f.productCount ?? f._count?.products ?? 0;
            const cCount = f.childCount ?? f._count?.children ?? (Array.isArray(f.children) ? f.children.length : 0);
            return (
              <View
                key={String(f.id || idx)}
                style={[
                  { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                ]}
              >
                <Pressable
                  onPress={() => {
                    setSearch('');
                    setViewMode('folders');
                    setCurrentCatId(String(f.id));
                  }}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  {f.imageUrl ? (
                    <Image
                      source={{ uri: normalizeMediaUrl(f.imageUrl) }}
                      style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: palette.surfaceMuted }}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: palette.goldTint, alignItems: 'center', justifyContent: 'center' }}>
                      <Folder size={20} color={palette.plum} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '800' }}>{f.nameEn || f.name}</Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                      {f.nameBn ? `${f.nameBn} · ` : ''}
                      {cCount > 0 ? `${cCount} subfolders · ` : ''}
                      {pCount} direct products
                    </Text>
                  </View>
                  <ChevronRight size={16} color={palette.textMuted} />
                </Pressable>
                <MiniActionBtn
                  label=""
                  onPress={() =>
                    setRenameTarget({
                      id: String(f.id),
                      nameEn: f.nameEn || f.name || '',
                      nameBn: f.nameBn || '',
                      imageUrl: f.imageUrl || '',
                    })
                  }
                  bg={palette.surfaceMuted}
                  fg={palette.plum}
                  icon={<Edit3 size={13} color={palette.plum} />}
                />
                <MiniActionBtn
                  label=""
                  onPress={() => setMoveFolderTarget(f)}
                  bg={palette.goldTint}
                  fg={palette.plum}
                  icon={<FolderInput size={13} color={palette.plum} />}
                />
                <MiniActionBtn
                  label=""
                  onPress={() =>
                    Alert.alert('Delete Category', `Delete "${f.nameEn || f.name}" and detach its products?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteCatMut.mutate(String(f.id)) },
                    ])
                  }
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              </View>
            );
          })}
        </AdminCard>
      )}

      {/* Products Inside Folder (or All Store Products) */}
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>
          {viewMode === 'all' && search.trim().length < 2
            ? `All Store Products (${shownProducts.length})`
            : currentCatId
              ? `Products in Folder (${shownProducts.length})`
              : `Uncategorized Root Products (${shownProducts.length})`}
        </Text>
        {shownProducts.length === 0 ? (
          <EmptyOrLoading
            palette={palette}
            message={
              !currentCatId && viewMode === 'folders' && folders.length > 0
                ? 'All products are organized inside the category folders above — tap any folder to browse, or switch to "All Store Products".'
                : 'No products in this folder yet. Tap "New Product Here" to add one.'
            }
          />
        ) : (
          shownProducts.map((p: any, idx: number) => {
            const img = p.productAssets?.[0]?.url || p.imageUrl || p.image;
            const retail = Array.isArray(p.pricing)
              ? p.pricing.find((x: any) => x.customerType === 'retail')?.price ?? p.pricing[0]?.price
              : p.retailPrice ?? p.price;
            return (
              <View
                key={String(p.id || idx)}
                style={[
                  { paddingVertical: 10, gap: 8 },
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                ]}
              >
                <Pressable
                  onPress={() => router.push({ pathname: '/product-editor', params: { id: String(p.id) } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  {img ? (
                    <Image
                      source={{ uri: normalizeMediaUrl(img) }}
                      style={{ width: 46, height: 46, borderRadius: 10, backgroundColor: palette.surfaceMuted }}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={{ width: 46, height: 46, borderRadius: 10, backgroundColor: palette.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
                      <Package size={18} color={palette.plum} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                      {p.titleEn || p.title || p.name}
                    </Text>
                    <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>
                      {retail != null ? `${formatBdt(Number(retail), 'en')} · ` : ''}
                      SKU: {p.sku || p.id} · Stock: {Number(p.stock ?? 0)}
                    </Text>
                  </View>
                  <BadgePill label={String(p.status || 'active').toUpperCase()} tone={p.status === 'active' ? 'success' : 'gold'} />
                </Pressable>

                <View style={adminUiStyles.rowWrap}>
                  <MiniActionBtn
                    label="Edit"
                    onPress={() => router.push({ pathname: '/product-editor', params: { id: String(p.id) } })}
                    bg={palette.goldTint}
                    fg={palette.plum}
                    icon={<Edit3 size={12} color={palette.plum} />}
                  />
                  <MiniActionBtn
                    label="Move Folder"
                    onPress={() => setMoveProductTarget(p)}
                    bg={palette.surfaceMuted}
                    fg={palette.plum}
                    icon={<FolderInput size={12} color={palette.plum} />}
                  />
                  <MiniActionBtn
                    label="Duplicate"
                    onPress={() => dupProdMut.mutate(String(p.id))}
                    bg={palette.surfaceMuted}
                    fg={palette.textPrimary}
                    icon={<Copy size={12} color={palette.textPrimary} />}
                  />
                  <MiniActionBtn
                    label=""
                    onPress={() =>
                      Alert.alert('Delete Product', `Delete "${p.titleEn || p.title}"?`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => delProdMut.mutate(String(p.id)) },
                      ])
                    }
                    bg={palette.dangerSoft}
                    fg={palette.danger}
                    icon={<Trash2 size={12} color={palette.danger} />}
                  />
                </View>
              </View>
            );
          })
        )}
      </AdminCard>

      {/* Create Folder Modal */}
      <SheetModal visible={newCatModal} title={currentCatId ? 'Create Subfolder' : 'Create Category Folder'} palette={palette} onClose={() => setNewCatModal(false)}>
        <FieldLabel palette={palette} text="Category Name (English) *" />
        <FieldInput palette={palette} value={catNameEn} onChangeText={setCatNameEn} placeholder="e.g. Korean Skincare" />
        <FieldLabel palette={palette} text="Category Name (বাংলা)" />
        <FieldInput palette={palette} value={catNameBn} onChangeText={setCatNameBn} placeholder="কোরিয়ান স্কিনকেয়ার" />
        <MiniActionBtn
          label={uploadingIcon ? 'Uploading Icon…' : catImageUrl ? 'Icon Uploaded ✓ (Change)' : 'Upload Folder Icon'}
          onPress={() => void uploadCategoryImage(setCatImageUrl)}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<ImageIcon size={13} color={palette.plum} />}
        />
        <LuxuryButton label="Create Folder" loading={createCatMut.isPending} disabled={!catNameEn.trim()} onPress={() => createCatMut.mutate()} />
      </SheetModal>

      {/* Edit / Rename Folder Modal */}
      <SheetModal visible={Boolean(renameTarget)} title="Edit Category Folder" palette={palette} onClose={() => setRenameTarget(null)}>
        <FieldLabel palette={palette} text="English Name *" />
        <FieldInput
          palette={palette}
          value={renameTarget?.nameEn || ''}
          onChangeText={(v) => setRenameTarget((r) => (r ? { ...r, nameEn: v } : null))}
        />
        <FieldLabel palette={palette} text="Bangla Name" />
        <FieldInput
          palette={palette}
          value={renameTarget?.nameBn || ''}
          onChangeText={(v) => setRenameTarget((r) => (r ? { ...r, nameBn: v } : null))}
        />
        <MiniActionBtn
          label={uploadingIcon ? 'Uploading Icon…' : renameTarget?.imageUrl ? 'Icon Set ✓ (Change)' : 'Upload Folder Icon'}
          onPress={() => void uploadCategoryImage((url) => setRenameTarget((r) => (r ? { ...r, imageUrl: url } : null)))}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<ImageIcon size={13} color={palette.plum} />}
        />
        <LuxuryButton label="Save Changes" loading={renameCatMut.isPending} onPress={() => renameCatMut.mutate()} />
      </SheetModal>

      {/* Move Product to Folder Modal */}
      <SheetModal visible={Boolean(moveProductTarget)} title={`Move "${moveProductTarget?.titleEn || ''}"`} palette={palette} onClose={() => setMoveProductTarget(null)}>
        <Text style={{ fontSize: 12, color: palette.textSecondary }}>Select the destination category folder:</Text>
        <View style={{ gap: 6 }}>
          {allCategories.map((c: any) => (
            <Pressable
              key={String(c.id)}
              onPress={() => moveProdMut.mutate({ productId: String(moveProductTarget.id), categoryId: String(c.id) })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 10,
                borderRadius: 10,
                backgroundColor: palette.canvas,
                borderWidth: 1,
                borderColor: palette.border,
              }}
            >
              <Folder size={16} color={palette.plum} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: palette.textPrimary }}>{c.nameEn || c.name}</Text>
              <ChevronRight size={14} color={palette.textMuted} />
            </Pressable>
          ))}
        </View>
      </SheetModal>

      {/* Move Folder (Reparent) Modal */}
      <SheetModal visible={Boolean(moveFolderTarget)} title={`Move Folder "${moveFolderTarget?.nameEn || ''}"`} palette={palette} onClose={() => setMoveFolderTarget(null)}>
        <Text style={{ fontSize: 12, color: palette.textSecondary }}>Select new parent folder:</Text>
        <View style={{ gap: 6 }}>
          <Pressable
            onPress={() => moveFolderMut.mutate({ id: String(moveFolderTarget.id), newParentId: null })}
            style={{ padding: 10, borderRadius: 10, backgroundColor: palette.goldTint, borderWidth: 1, borderColor: palette.gold }}
          >
            <Text style={{ fontSize: 13, fontWeight: '800', color: palette.plum }}>Move to Root Catalog (Top Level)</Text>
          </Pressable>
          {allCategories
            .filter((c: any) => String(c.id) !== String(moveFolderTarget?.id))
            .map((c: any) => (
              <Pressable
                key={String(c.id)}
                onPress={() => moveFolderMut.mutate({ id: String(moveFolderTarget.id), newParentId: String(c.id) })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: palette.canvas,
                  borderWidth: 1,
                  borderColor: palette.border,
                }}
              >
                <Folder size={16} color={palette.plum} />
                <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: palette.textPrimary }}>{c.nameEn || c.name}</Text>
              </Pressable>
            ))}
        </View>
      </SheetModal>
    </View>
  );
}

// ─── #6 BRANDS MODULE (Create, Rename Cascade, Logo Upload, Active Toggle) ──
export function BrandsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  const q = useQuery({ queryKey: ['admin-brands'], queryFn: () => adminSdk.brands() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-brands'] });

  const saveMut = useMutation({
    mutationFn: () =>
      editing
        ? adminSdk.updateBrand(String(editing.id), { nameEn: nameEn.trim(), nameBn: nameBn.trim() || nameEn.trim(), logoUrl: logoUrl.trim() || null })
        : adminSdk.createBrand({ nameEn: nameEn.trim(), nameBn: nameBn.trim() || nameEn.trim(), logoUrl: logoUrl.trim() || null, active: true }),
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      Alert.alert('Brand Saved', 'Brand updated across catalog and storefront.');
      invalidate();
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => adminSdk.updateBrand(id, { active }),
    onSuccess: invalidate,
  });

  const uploadLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setUploading(true);
    try {
      const up = await uploadAdminMediaFile(res.assets[0].uri, { folder: 'brands' });
      if (up.url) setLogoUrl(up.url);
    } finally {
      setUploading(false);
    }
  };

  const openEditor = (b?: any) => {
    setEditing(b || null);
    setNameEn(b?.nameEn || b?.name || '');
    setNameBn(b?.nameBn || '');
    setLogoUrl(b?.logoUrl || '');
    setModalOpen(true);
  };

  const raw: any[] = Array.isArray(q.data) ? q.data : q.data?.brands || [];
  const filtered = search.trim()
    ? raw.filter((b) => JSON.stringify(b).toLowerCase().includes(search.trim().toLowerCase()))
    : raw;

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowBetween}>
        <Text style={[adminUiStyles.sectionTitle, { color: palette.textPrimary }]}>Brands ({filtered.length})</Text>
        <MiniActionBtn label="New Brand" onPress={() => openEditor()} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
      </View>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search brands (EN / BN / slug)…" />

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {filtered.map((b, idx) => (
        <AdminCard key={String(b.id || idx)} palette={palette}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {b.logoUrl ? (
              <Image source={{ uri: normalizeMediaUrl(b.logoUrl) }} style={{ width: 44, height: 44, borderRadius: 10 }} contentFit="contain" />
            ) : (
              <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: palette.goldTint, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: palette.plum, fontWeight: '800' }}>{String(b.nameEn || b.name || 'B').charAt(0)}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{b.nameEn || b.name}</Text>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                {b.nameBn ? `${b.nameBn} · ` : ''}{b._count?.products ?? 0} products
              </Text>
            </View>
            <Switch
              value={b.active !== false}
              onValueChange={(v) => toggleActive.mutate({ id: String(b.id), active: v })}
              trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
            />
          </View>
          <View style={adminUiStyles.rowWrap}>
            <MiniActionBtn label="Rename / Logo" onPress={() => openEditor(b)} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
          </View>
        </AdminCard>
      ))}

      <SheetModal visible={modalOpen} title={editing ? 'Edit / Rename Brand' : 'Create Brand'} palette={palette} onClose={() => setModalOpen(false)}>
        <FieldLabel palette={palette} text="Brand Name (English) *" />
        <FieldInput palette={palette} value={nameEn} onChangeText={setNameEn} placeholder="e.g. Blooming Buy" />
        <FieldLabel palette={palette} text="Brand Name (Bangla)" />
        <FieldInput palette={palette} value={nameBn} onChangeText={setNameBn} placeholder="ব্লুমিং বাই" />
        <MiniActionBtn
          label={uploading ? 'Uploading Logo…' : logoUrl ? 'Logo Uploaded ✓ (Change)' : 'Upload Brand Logo'}
          onPress={() => void uploadLogo()}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<ImageIcon size={13} color={palette.plum} />}
        />
        <LuxuryButton label="Save Brand" loading={saveMut.isPending} disabled={!nameEn.trim()} onPress={() => saveMut.mutate()} />
      </SheetModal>
    </View>
  );
}

// ─── #7 TAGS MODULE (Tag Groups + Tags CRUD) ────────────────────────────────
export function TagsModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [groupEn, setGroupEn] = useState('');
  const [groupBn, setGroupBn] = useState('');
  const [tagEn, setTagEn] = useState('');
  const [tagBn, setTagBn] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [editingTag, setEditingTag] = useState<any>(null);

  const q = useQuery({ queryKey: ['admin-tag-groups'], queryFn: () => adminSdk.tagGroups() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-tag-groups'] });

  const createGroupMut = useMutation({
    mutationFn: () => adminSdk.createTagGroup({ nameEn: groupEn.trim(), nameBn: groupBn.trim() || groupEn.trim() }),
    onSuccess: () => { setGroupEn(''); setGroupBn(''); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const createTagMut = useMutation({
    mutationFn: () =>
      adminSdk.createTag({
        nameEn: tagEn.trim(),
        nameBn: tagBn.trim() || tagEn.trim(),
        groupId: selectedGroupId ? Number(selectedGroupId) : undefined,
      }),
    onSuccess: () => { setTagEn(''); setTagBn(''); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const updateTagMut = useMutation({
    mutationFn: () => adminSdk.updateTag(editingTag.id, { nameEn: editingTag.nameEn, nameBn: editingTag.nameBn }),
    onSuccess: () => { setEditingTag(null); invalidate(); },
  });

  const deleteTagMut = useMutation({
    mutationFn: (id: string | number) => adminSdk.deleteTag(id),
    onSuccess: invalidate,
  });

  const groups: any[] = Array.isArray(q.data) ? q.data : q.data?.groups || q.data?.tagGroups || [];
  const allTags: any[] = groups.flatMap((g) => (g.tags || []).map((t: any) => ({ ...t, groupName: g.nameEn || g.name })));

  return (
    <View style={{ gap: 12 }}>
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Create Tag Group</Text>
        <FieldInput palette={palette} value={groupEn} onChangeText={setGroupEn} placeholder="Group Name (EN)" />
        <FieldInput palette={palette} value={groupBn} onChangeText={setGroupBn} placeholder="Group Name (BN)" />
        <LuxuryButton label="Add Tag Group" loading={createGroupMut.isPending} disabled={!groupEn.trim()} onPress={() => createGroupMut.mutate()} />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Create Searchable Product Tag</Text>
        <FieldInput palette={palette} value={tagEn} onChangeText={setTagEn} placeholder="Tag Name (EN) *" />
        <FieldInput palette={palette} value={tagBn} onChangeText={setTagBn} placeholder="Tag Name (BN)" />
        {groups.length > 0 && (
          <PillTabs
            palette={palette}
            value={selectedGroupId}
            onChange={setSelectedGroupId}
            tabs={[{ key: '', label: 'No Group' }, ...groups.map((g) => ({ key: String(g.id), label: g.nameEn || g.name }))]}
          />
        )}
        <LuxuryButton label="Add Tag" loading={createTagMut.isPending} disabled={!tagEn.trim()} onPress={() => createTagMut.mutate()} />
      </AdminCard>

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>All Tags ({allTags.length})</Text>
        {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
        {allTags.map((t, idx) => (
          <View
            key={String(t.id || idx)}
            style={[adminUiStyles.rowBetween, { paddingVertical: 8 }, idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 13.5 }}>{t.nameEn || t.name}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                {t.nameBn || '—'} · Group: {t.groupName || 'General'}
              </Text>
            </View>
            <View style={adminUiStyles.rowWrap}>
              <MiniActionBtn label="" onPress={() => setEditingTag({ ...t })} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={13} color={palette.plum} />} />
              <MiniActionBtn label="" onPress={() => deleteTagMut.mutate(t.id)} bg={palette.dangerSoft} fg={palette.danger} icon={<Trash2 size={13} color={palette.danger} />} />
            </View>
          </View>
        ))}
      </AdminCard>

      <SheetModal visible={Boolean(editingTag)} title="Edit Tag" palette={palette} onClose={() => setEditingTag(null)}>
        <FieldInput palette={palette} value={editingTag?.nameEn || ''} onChangeText={(v) => setEditingTag((t: any) => ({ ...t, nameEn: v }))} placeholder="EN" />
        <FieldInput palette={palette} value={editingTag?.nameBn || ''} onChangeText={(v) => setEditingTag((t: any) => ({ ...t, nameBn: v }))} placeholder="BN" />
        <LuxuryButton label="Save Tag" loading={updateTagMut.isPending} onPress={() => updateTagMut.mutate()} />
      </SheetModal>
    </View>
  );
}

// ─── #8 TRUST BADGES MODULE (CRUD + Reorder + Seed Demo) ───────────────────
export function TrustBadgesModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [descEn, setDescEn] = useState('');
  const [showOnHome, setShowOnHome] = useState(true);

  const q = useQuery({ queryKey: ['admin-trust-badges'], queryFn: () => adminSdk.trustBadges() });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['admin-trust-badges'] });

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        nameEn: nameEn.trim(),
        nameBn: nameBn.trim() || nameEn.trim(),
        descriptionEn: descEn.trim(),
        iconType: 'preset',
        iconKey: editing?.iconKey || 'ShieldCheck',
        active: true,
        showOnHome,
      };
      return editing ? adminSdk.updateTrustBadge(String(editing.id), payload) : adminSdk.createTrustBadge(payload);
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); invalidate(); },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const seedMut = useMutation({
    mutationFn: () => adminSdk.seedDemoTrustBadges(),
    onSuccess: () => { Alert.alert('Demo Badges Seeded'); invalidate(); },
  });

  const badges: any[] = Array.isArray(q.data) ? q.data : q.data?.badges || [];

  const move = async (idx: number, dir: -1 | 1) => {
    const next = [...badges];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    await adminSdk.reorderTrustBadges(next.map((b) => String(b.id)));
    invalidate();
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={adminUiStyles.rowWrap}>
        <MiniActionBtn
          label="New Badge"
          onPress={() => { setEditing(null); setNameEn(''); setNameBn(''); setDescEn(''); setShowOnHome(true); setModalOpen(true); }}
          bg={palette.plumButton}
          fg="#FFFFFF"
          icon={<Plus size={13} color="#FFFFFF" />}
        />
        <MiniActionBtn
          label="Seed Demo Badges"
          onPress={() => seedMut.mutate()}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Sparkles size={13} color={palette.plum} />}
        />
      </View>

      {q.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
      {badges.map((b, idx) => (
        <AdminCard key={String(b.id || idx)} palette={palette}>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{b.nameEn || b.name}</Text>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{b.descriptionEn || b.nameBn || 'Product-linked trust badge'}</Text>
            </View>
            <BadgePill label={b.showOnHome !== false ? 'HOME' : 'PDP'} tone="gold" />
          </View>
          <View style={adminUiStyles.rowWrap}>
            <MiniActionBtn label="Edit" onPress={() => { setEditing(b); setNameEn(b.nameEn || ''); setNameBn(b.nameBn || ''); setDescEn(b.descriptionEn || ''); setShowOnHome(b.showOnHome !== false); setModalOpen(true); }} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
            <MiniActionBtn label="" onPress={() => void move(idx, -1)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<ArrowUp size={13} color={palette.textPrimary} />} />
            <MiniActionBtn label="" onPress={() => void move(idx, 1)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<ArrowDown size={13} color={palette.textPrimary} />} />
            <MiniActionBtn
              label=""
              onPress={() =>
                Alert.alert('Delete Badge', `Delete "${b.nameEn}"?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => void adminSdk.deleteTrustBadge(String(b.id)).then(invalidate) },
                ])
              }
              bg={palette.dangerSoft}
              fg={palette.danger}
              icon={<Trash2 size={13} color={palette.danger} />}
            />
          </View>
        </AdminCard>
      ))}

      <SheetModal visible={modalOpen} title={editing ? 'Edit Trust Badge' : 'Create Trust Badge'} palette={palette} onClose={() => setModalOpen(false)}>
        <FieldLabel palette={palette} text="Name (English) *" />
        <FieldInput palette={palette} value={nameEn} onChangeText={setNameEn} placeholder="e.g. 100% Authentic Product" />
        <FieldLabel palette={palette} text="Name (Bangla)" />
        <FieldInput palette={palette} value={nameBn} onChangeText={setNameBn} placeholder="১০০% আসল পণ্য" />
        <FieldLabel palette={palette} text="Description" />
        <FieldInput palette={palette} value={descEn} onChangeText={setDescEn} multiline placeholder="Verified by Blooming Buy quality assurance" />
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Show on Homepage Strip</Text>
          <Switch value={showOnHome} onValueChange={setShowOnHome} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <LuxuryButton label="Save Trust Badge" loading={saveMut.isPending} disabled={!nameEn.trim()} onPress={() => saveMut.mutate()} />
      </SheetModal>
    </View>
  );
}

// ─── #9 BLOOMING BLOG (Full Web-Parity Studio: EN+BN, Cover, Media Position, Groups, Products) ───
export function BlogModule({ palette }: { palette: AdminPalette }) {
  return <BloomingBlogModule palette={palette} />;
}

// ─── #10 SEARCH ANALYTICS MODULE ────────────────────────────────────────────
export function SearchAnalyticsModule({ palette }: { palette: AdminPalette }) {
  const [filter, setFilter] = useState('');
  const q = useQuery({ queryKey: ['admin-search-analytics'], queryFn: () => adminSdk.searchAnalytics() });

  if (q.isLoading) return <EmptyOrLoading loading palette={palette} />;

  const d: any = q.data || {};
  const topTerms: any[] = d.topTerms || d.terms || [];
  const zeroResults: any[] = d.zeroResultTerms || d.zeroResults || [];
  const volume: any[] = d.dailyVolume || d.volume || [];
  const recent: any[] = d.recentSearches || d.recent || [];
  const filteredTerms = filter.trim()
    ? topTerms.filter((t) => String(t.term || t.query || '').toLowerCase().includes(filter.trim().toLowerCase()))
    : topTerms;

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Distinct Terms', value: String(d.distinctTerms ?? topTerms.length), accent: palette.plum },
          { label: 'Top Terms', value: String(topTerms.length), accent: palette.textPrimary },
          { label: 'Guest Searches', value: String(d.guestSearches ?? d.byType?.guest ?? 0), accent: palette.gold },
          { label: 'Member Searches', value: String(d.memberSearches ?? d.byType?.member ?? 0), accent: palette.success },
        ]}
      />

      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Top Search Terms</Text>
        <AdminHorizontalBars
          items={topTerms.slice(0, 12).map((t) => ({
            label: t.term || t.query || '—',
            value: Number(t.count ?? t.searches ?? 0),
          }))}
          barColor={palette.plum}
          trackColor={palette.surfaceMuted}
          textPrimary={palette.textPrimary}
          textSecondary={palette.textSecondary}
        />
      </AdminCard>

      {volume.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Search Volume (30d)</Text>
          <AdminAreaChart
            data={volume.map((v) => ({ label: String(v.date || v.day || '').slice(5, 10), value: Number(v.count ?? v.searches ?? 0) }))}
            primaryColor={palette.plum}
            textColor={palette.textSecondary}
            gridColor={palette.border}
          />
        </AdminCard>
      )}

      {zeroResults.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.danger }]}>Zero-Result Searches (Catalog Gaps)</Text>
          <View style={adminUiStyles.rowWrap}>
            {zeroResults.slice(0, 20).map((z, i) => (
              <BadgePill key={i} label={`${z.term || z.query} (${z.count ?? 1})`} tone="gold" />
            ))}
          </View>
        </AdminCard>
      )}

      <SearchBar palette={palette} value={filter} onChangeText={setFilter} placeholder="Filter search terms…" />
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>All Terms ({filteredTerms.length})</Text>
        {filteredTerms.slice(0, 50).map((t, i) => (
          <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
            <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 13 }}>{t.term || t.query}</Text>
            <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 12.5 }}>{t.count ?? t.searches ?? 0}×</Text>
          </View>
        ))}
      </AdminCard>

      {recent.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Recent Searches</Text>
          {recent.slice(0, 15).map((r, i) => (
            <View key={i} style={[adminUiStyles.rowBetween, { paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 13 }}>{r.query || r.term}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatShortDate(r.createdAt)}</Text>
              </View>
              <BadgePill label={r.userId ? 'MEMBER' : 'GUEST'} tone={r.userId ? 'success' : 'neutral'} />
            </View>
          ))}
        </AdminCard>
      )}
    </View>
  );
}
