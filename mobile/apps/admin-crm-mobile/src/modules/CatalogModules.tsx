import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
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
  Layers,
  Package,
  Plus,
  Sparkles,
  Star,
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

const QUICK_CATEGORY_EMOJIS = ['✨', '💅', '💄', '🧴', '🌿', '💎', '👑', '🌸', '🦋', '💧', '🧼', '🎀'];

// ─── #5 CATALOG EXPLORER (File-Navigator Folder Tree + Full CRUD + Homepage Featured + Brands + Banners) ────
export function CatalogExplorerModule({ palette }: { palette: AdminPalette }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<'folders' | 'all'>('folders');
  const [currentCatId, setCurrentCatId] = useState<string | null>(null);
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [newCatModal, setNewCatModal] = useState(false);
  const [homepageModal, setHomepageModal] = useState(false);
  const [bannerTarget, setBannerTarget] = useState<any>(null);
  const [editTarget, setEditTarget] = useState<{
    id: string;
    nameEn: string;
    nameBn: string;
    icon: string;
    imageUrl: string;
    showOnHomepage: boolean;
  } | null>(null);
  const [moveProductTarget, setMoveProductTarget] = useState<any>(null);
  const [moveFolderTarget, setMoveFolderTarget] = useState<any>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameBn, setCatNameBn] = useState('');
  const [catIcon, setCatIcon] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catShowOnHomepage, setCatShowOnHomepage] = useState(true);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const contentsQ = useQuery({
    queryKey: ['admin-explorer-contents', currentCatId],
    queryFn: () =>
      currentCatId
        ? adminSdk.categoryContents(currentCatId, { page: 1, size: 120, includeDescendants: 1 })
        : adminSdk.rootContents(),
  });

  const brandsInCatQ = useQuery({
    queryKey: ['admin-explorer-brands', currentCatId],
    queryFn: () => adminSdk.brandsInCategory(currentCatId!),
    enabled: Boolean(currentCatId),
  });

  const brandProductsQ = useQuery({
    queryKey: ['admin-explorer-brand-prods', currentCatId, selectedBrandId],
    queryFn: () => adminSdk.productsByBrandInCategory(currentCatId!, selectedBrandId!),
    enabled: Boolean(currentCatId && selectedBrandId),
  });

  const allCatsQ = useQuery({
    queryKey: ['admin-cats'],
    queryFn: () => adminSdk.categories(),
  });

  const homepageCatsQ = useQuery({
    queryKey: ['admin-homepage-cats'],
    queryFn: () => adminSdk.homepageCategories(),
  });

  const allProductsQ = useQuery({
    queryKey: ['admin-explorer-all-products'],
    queryFn: () => adminSdk.products({ limit: 200 }),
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

  const catBannersQ = useQuery({
    queryKey: ['admin-cat-banners', bannerTarget?.id],
    queryFn: () => adminSdk.banners({ categoryId: String(bannerTarget.id) }),
    enabled: Boolean(bannerTarget?.id),
  });

  const allCategories: any[] = Array.isArray(allCatsQ.data) ? allCatsQ.data : allCatsQ.data?.categories || [];

  const getEffectiveHomepageSet = (): Set<string> => {
    const raw: any = homepageCatsQ.data;
    if (raw?.configured && Array.isArray(raw?.categoryIds)) {
      return new Set(raw.categoryIds.map((x: any) => String(x)));
    }
    return new Set(allCategories.filter((c: any) => Boolean(c.parentId)).map((c: any) => String(c.id)));
  };

  const homepageSet = getEffectiveHomepageSet();

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-explorer-contents'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-brands'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-brand-prods'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-bc'] });
    void qc.invalidateQueries({ queryKey: ['admin-explorer-all-products'] });
    void qc.invalidateQueries({ queryKey: ['admin-homepage-cats'] });
    void qc.invalidateQueries({ queryKey: ['admin-cats'] });
    void qc.invalidateQueries({ queryKey: ['admin-products'] });
    void qc.invalidateQueries({ queryKey: ['admin-cat-banners'] });
  };

  const uploadCategoryImage = async (onUrl: (url: string) => void, folder = 'categories/labels') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow gallery access to upload an image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingIcon(true);
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder,
        mimeType: asset.mimeType || undefined,
        fileName: asset.fileName || undefined,
      });
      if (up.url) onUrl(up.url);
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.message || 'Could not upload image');
    } finally {
      setUploadingIcon(false);
    }
  };

  const saveHomepageIdsMut = useMutation({
    mutationFn: (ids: string[]) => adminSdk.setHomepageCategories(ids),
    onSuccess: invalidate,
    onError: (e: any) => Alert.alert('Update Failed', e?.response?.data?.error || e?.message),
  });

  const toggleCategoryOnHomepage = (catId: string, catName?: string) => {
    const next = getEffectiveHomepageSet();
    const willShow = !next.has(catId);
    if (willShow) next.add(catId);
    else next.delete(catId);
    saveHomepageIdsMut.mutate([...next], {
      onSuccess: () => {
        invalidate();
        if (catName) {
          Alert.alert(
            willShow ? 'Added to Homepage' : 'Removed from Homepage',
            willShow
              ? `"${catName}" is now visible in Storefront Homepage Featured Category.`
              : `"${catName}" was removed from Storefront Homepage Featured Category.`,
          );
        }
      },
    });
  };

  const createCatMut = useMutation({
    mutationFn: async () => {
      const created: any = await adminSdk.createCategory({
        nameEn: catNameEn.trim(),
        nameBn: catNameBn.trim() || catNameEn.trim(),
        parentId: currentCatId || undefined,
        icon: catIcon.trim() || null,
        imageUrl: catImageUrl.trim() || null,
      });
      const cid = created?.category?.id || created?.id;
      if (cid) {
        const next = getEffectiveHomepageSet();
        if (catShowOnHomepage) next.add(String(cid));
        else next.delete(String(cid));
        await adminSdk.setHomepageCategories([...next]);
      }
      return created;
    },
    onSuccess: () => {
      setCatNameEn('');
      setCatNameBn('');
      setCatIcon('');
      setCatImageUrl('');
      setNewCatModal(false);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Create Failed', e?.response?.data?.error || e?.message),
  });

  const editCatMut = useMutation({
    mutationFn: async () => {
      if (!editTarget) return;
      await adminSdk.updateCategory(editTarget.id, {
        nameEn: editTarget.nameEn.trim(),
        nameBn: editTarget.nameBn.trim() || editTarget.nameEn.trim(),
        icon: editTarget.icon.trim() || null,
        imageUrl: editTarget.imageUrl.trim() || null,
      });
      const next = getEffectiveHomepageSet();
      if (editTarget.showOnHomepage) next.add(editTarget.id);
      else next.delete(editTarget.id);
      await adminSdk.setHomepageCategories([...next]);
    },
    onSuccess: () => {
      setEditTarget(null);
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
      Alert.alert('Duplicated', 'Product copy created as draft.');
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const delProdMut = useMutation({
    mutationFn: (id: string) => adminSdk.deleteProduct(id),
    onSuccess: invalidate,
    onError: (e: any) => Alert.alert('Delete Failed', e?.response?.data?.error || e?.message),
  });

  const addCatBanner = async () => {
    if (!bannerTarget?.id) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow gallery access to upload a banner.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingBanner(true);
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder: 'banners',
        mimeType: asset.mimeType || undefined,
        fileName: asset.fileName || undefined,
      });
      if (up.url) {
        await adminSdk.createBanner({
          categoryId: String(bannerTarget.id),
          imageUrl: up.url,
          placement: 'ALL',
          enabled: true,
        });
        invalidate();
      }
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.message || 'Could not upload category banner');
    } finally {
      setUploadingBanner(false);
    }
  };

  const data: any = search.trim().length >= 2 ? searchQ.data || {} : contentsQ.data || {};
  const folders: any[] = data.subfolders || data.categories || data.subcategories || data.folders || [];
  const folderProducts: any[] =
    selectedBrandId && currentCatId
      ? brandProductsQ.data?.products || []
      : data.products || [];
  const brandsInCurrentCat: any[] = Array.isArray(brandsInCatQ.data?.brands)
    ? brandsInCatQ.data.brands
    : Array.isArray(brandsInCatQ.data)
      ? brandsInCatQ.data
      : [];
  const allCatalogProducts: any[] = allProductsQ.data?.products || (Array.isArray(allProductsQ.data) ? allProductsQ.data : []);

  const breadcrumbs: any[] = Array.isArray(breadcrumbQ.data)
    ? breadcrumbQ.data
    : breadcrumbQ.data?.breadcrumb || breadcrumbQ.data?.path || [];

  // At root in Folders mode, if there are no uncategorized root products, show All Store Products so Explorer is NEVER empty!
  const shownProducts =
    search.trim().length >= 2
      ? folderProducts
      : viewMode === 'all'
        ? allCatalogProducts
        : currentCatId
          ? folderProducts
          : folderProducts.length > 0
            ? folderProducts
            : allCatalogProducts;

  const parentBreadcrumbId = breadcrumbs.length >= 2 ? String(breadcrumbs[breadcrumbs.length - 2].id) : null;
  const catBanners: any[] = Array.isArray(catBannersQ.data?.banners)
    ? catBannersQ.data.banners
    : Array.isArray(catBannersQ.data)
      ? catBannersQ.data
      : [];

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Folders Here', value: String(folders.length), accent: palette.gold },
          { label: currentCatId ? 'In This Folder' : 'Catalog Items', value: String(shownProducts.length), accent: palette.plum },
          { label: 'Homepage Featured', value: String(homepageSet.size), accent: palette.success },
          { label: 'All Categories', value: String(allCategories.length), accent: palette.textPrimary },
        ]}
      />

      {/* Big High-Premium New Folder & New Product CTA Row */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          onPress={() => {
            setCatNameEn('');
            setCatNameBn('');
            setCatIcon('');
            setCatImageUrl('');
            setCatShowOnHomepage(Boolean(currentCatId));
            setNewCatModal(true);
          }}
          style={{
            flex: 1,
            minHeight: 48,
            borderRadius: 14,
            backgroundColor: palette.goldTint,
            borderWidth: 1.5,
            borderColor: palette.gold,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 12,
          }}
        >
          <FolderPlus size={18} color={palette.plum} />
          <Text style={{ color: palette.plum, fontSize: 13.5, fontWeight: '800' }}>
            {currentCatId ? 'New Subfolder' : 'New Folder'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            router.push(
              currentCatId
                ? { pathname: '/product-editor', params: { categoryId: currentCatId } }
                : '/product-editor',
            )
          }
          style={{
            flex: 1,
            minHeight: 48,
            borderRadius: 14,
            backgroundColor: palette.plumButton,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 12,
          }}
        >
          <Plus size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }}>New Product</Text>
        </Pressable>
      </View>

      {/* Homepage Featured Categories Quick Manager Button */}
      <Pressable
        onPress={() => setHomepageModal(true)}
        style={{
          minHeight: 42,
          borderRadius: 12,
          backgroundColor: palette.surface,
          borderWidth: 1.5,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingHorizontal: 14,
        }}
      >
        <Star size={15} color={palette.gold} fill={palette.gold} />
        <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '800' }}>
          Manage Homepage Featured Categories ({homepageSet.size})
        </Text>
      </Pressable>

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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 }}>
          {currentCatId && (
            <MiniActionBtn
              label="Up"
              onPress={() => {
                setSelectedBrandId(null);
                setCurrentCatId(parentBreadcrumbId);
              }}
              bg={palette.goldTint}
              fg={palette.plum}
              icon={<ArrowLeft size={12} color={palette.plum} />}
            />
          )}
          <MiniActionBtn
            label="All Catalog"
            onPress={() => {
              setSelectedBrandId(null);
              setCurrentCatId(null);
            }}
            bg={!currentCatId ? palette.plumButton : palette.surface}
            fg={!currentCatId ? '#FFFFFF' : palette.textPrimary}
          />
          {breadcrumbs.map((b: any) => {
            const isCur = String(b.id) === currentCatId;
            return (
              <Pressable
                key={String(b.id)}
                onPress={() => {
                  setSelectedBrandId(null);
                  setCurrentCatId(String(b.id));
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 12,
                  backgroundColor: isCur ? palette.plumButton : palette.surface,
                  borderWidth: 1,
                  borderColor: isCur ? palette.plum : palette.border,
                }}
              >
                {b.imageUrl ? (
                  <View style={{ width: 18, height: 18, borderRadius: 5, backgroundColor: '#FFFFFF', padding: 2, alignItems: 'center', justifyContent: 'center' }}>
                    <Image source={{ uri: normalizeMediaUrl(b.imageUrl) }} style={{ width: 14, height: 14 }} contentFit="contain" />
                  </View>
                ) : b.icon ? (
                  <Text style={{ fontSize: 12 }}>{b.icon}</Text>
                ) : null}
                <Text style={{ color: isCur ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '800' }}>
                  {b.nameEn || b.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {contentsQ.isLoading || (viewMode === 'all' && allProductsQ.isLoading) ? (
        <EmptyOrLoading loading palette={palette} />
      ) : null}

      {/* Luxury 2-Column Category / Subcategory Visual Grid (Identical Brand-Grade White Icon Pedestals) */}
      {(viewMode === 'folders' || search.trim().length >= 2) && folders.length > 0 && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: palette.gold }} />
              <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '900', letterSpacing: 0.6, textTransform: 'uppercase' }}>
                {currentCatId ? 'Subcategories' : 'Primary Categories'}
              </Text>
            </View>
            <BadgePill label={`${folders.length} Folders`} tone="gold" />
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {folders.map((f: any, idx: number) => {
              const pCount = f.productCount ?? f._count?.products ?? 0;
              const cCount = f.childCount ?? f._count?.children ?? (Array.isArray(f.children) ? f.children.length : 0);
              const isOnHomepage = homepageSet.has(String(f.id));
              return (
                <View
                  key={String(f.id || idx)}
                  style={{
                    width: '48.4%',
                    borderRadius: 18,
                    backgroundColor: palette.surface,
                    borderWidth: 1.5,
                    borderColor: isOnHomepage ? palette.gold : palette.border,
                    padding: 11,
                    gap: 8,
                    shadowColor: '#4B004B',
                    shadowOpacity: 0.08,
                    shadowRadius: 10,
                    shadowOffset: { width: 0, height: 4 },
                    elevation: 2,
                  }}
                >
                  {/* Top Quick Controls: Homepage Star + Edit */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                    <Pressable
                      onPress={() => toggleCategoryOnHomepage(String(f.id), f.nameEn || f.name)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 7,
                        paddingVertical: 4,
                        borderRadius: 99,
                        backgroundColor: isOnHomepage ? palette.goldTint : palette.surfaceMuted,
                        borderWidth: 1,
                        borderColor: isOnHomepage ? palette.gold : palette.border,
                      }}
                    >
                      <Star size={10} color={isOnHomepage ? palette.gold : palette.textMuted} fill={isOnHomepage ? palette.gold : 'transparent'} />
                      <Text style={{ fontSize: 9.5, fontWeight: '800', color: isOnHomepage ? palette.plum : palette.textMuted }}>
                        {isOnHomepage ? 'HOME' : 'HIDDEN'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() =>
                        setEditTarget({
                          id: String(f.id),
                          nameEn: f.nameEn || f.name || '',
                          nameBn: f.nameBn || '',
                          icon: f.icon || '',
                          imageUrl: f.imageUrl || '',
                          showOnHomepage: isOnHomepage,
                        })
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        paddingHorizontal: 7,
                        paddingVertical: 4,
                        borderRadius: 99,
                        backgroundColor: palette.surfaceMuted,
                      }}
                    >
                      <Edit3 size={10} color={palette.plum} />
                      <Text style={{ fontSize: 9.5, fontWeight: '800', color: palette.plum }}>Edit</Text>
                    </Pressable>
                  </View>

                  {/* Unified Brand-Grade Luxury White Icon Pedestal */}
                  <Pressable
                    onPress={() => {
                      setSearch('');
                      setSelectedBrandId(null);
                      setViewMode('folders');
                      setCurrentCatId(String(f.id));
                    }}
                    style={{ alignItems: 'center', gap: 7 }}
                  >
                    <View
                      style={{
                        width: '100%',
                        paddingVertical: 12,
                        borderRadius: 14,
                        backgroundColor: palette.surfaceMuted,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: 18,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1.5,
                          borderColor: 'rgba(154, 116, 42, 0.28)',
                          padding: 8,
                          alignItems: 'center',
                          justifyContent: 'center',
                          shadowColor: '#4B004B',
                          shadowOpacity: 0.12,
                          shadowRadius: 8,
                          shadowOffset: { width: 0, height: 3 },
                          elevation: 2,
                        }}
                      >
                        {f.imageUrl ? (
                          <Image
                            source={{ uri: normalizeMediaUrl(f.imageUrl) }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="contain"
                          />
                        ) : f.icon ? (
                          <Text style={{ fontSize: 28 }}>{f.icon}</Text>
                        ) : (
                          <Folder size={26} color={palette.gold} />
                        )}
                      </View>
                    </View>

                    <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '900', textAlign: 'center' }} numberOfLines={1}>
                      {f.nameEn || f.name}
                    </Text>
                    {f.nameBn && f.nameBn !== f.nameEn ? (
                      <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: -4 }} numberOfLines={1}>
                        {f.nameBn}
                      </Text>
                    ) : null}

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
                      {cCount > 0 && (
                        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: palette.goldTint }}>
                          <Text style={{ fontSize: 10, fontWeight: '800', color: palette.plum }}>{cCount} sub</Text>
                        </View>
                      )}
                      <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: palette.surfaceMuted }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: pCount > 0 ? palette.plum : palette.textMuted }}>
                          {pCount > 0 ? `${pCount} items` : 'Empty'}
                        </Text>
                      </View>
                    </View>
                  </Pressable>

                  {/* Compact Utility Footer Row: Banners · Move · Delete */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, borderTopWidth: 1, borderTopColor: palette.border }}>
                    <Pressable onPress={() => setBannerTarget(f)} style={{ paddingHorizontal: 6, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Layers size={11} color={palette.textSecondary} />
                      <Text style={{ fontSize: 10, fontWeight: '700', color: palette.textSecondary }}>Banners</Text>
                    </Pressable>
                    <Pressable onPress={() => setMoveFolderTarget(f)} style={{ paddingHorizontal: 6, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <FolderInput size={11} color={palette.plum} />
                      <Text style={{ fontSize: 10, fontWeight: '700', color: palette.plum }}>Move</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        Alert.alert('Delete Category', `Delete "${f.nameEn || f.name}" and detach its products?`, [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => deleteCatMut.mutate(String(f.id)) },
                        ])
                      }
                      style={{ padding: 5, borderRadius: 8, backgroundColor: palette.dangerSoft }}
                    >
                      <Trash2 size={11} color={palette.danger} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Luxury Brand Showcase Cards inside a Category (Same White Logo Pedestal Frame as Categories!) */}
      {viewMode === 'folders' && currentCatId && brandsInCurrentCat.length > 0 && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 4, height: 15, borderRadius: 2, backgroundColor: palette.plum }} />
              <Text style={{ color: palette.textPrimary, fontSize: 12.5, fontWeight: '900', letterSpacing: 0.6, textTransform: 'uppercase' }}>
                Brands Here ({brandsInCurrentCat.length})
              </Text>
            </View>
            {selectedBrandId ? (
              <Pressable onPress={() => setSelectedBrandId(null)}>
                <Text style={{ color: palette.plum, fontSize: 11.5, fontWeight: '800' }}>Clear Brand ✕</Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
            <Pressable
              onPress={() => setSelectedBrandId(null)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 16,
                backgroundColor: !selectedBrandId ? palette.plumButton : palette.surface,
                borderWidth: 1.5,
                borderColor: !selectedBrandId ? palette.plum : palette.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: !selectedBrandId ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '800' }}>
                All Brands
              </Text>
            </Pressable>
            {brandsInCurrentCat.map((b: any) => {
              const active = selectedBrandId === String(b.id);
              return (
                <Pressable
                  key={String(b.id)}
                  onPress={() => setSelectedBrandId(active ? null : String(b.id))}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 16,
                    backgroundColor: active ? palette.plumButton : palette.surface,
                    borderWidth: 1.5,
                    borderColor: active ? palette.plum : palette.border,
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: 'rgba(154, 116, 42, 0.25)',
                      padding: 4,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {b.logoUrl ? (
                      <Image source={{ uri: normalizeMediaUrl(b.logoUrl) }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
                    ) : (
                      <Text style={{ fontSize: 13, fontWeight: '900', color: palette.plum }}>
                        {String(b.nameEn || 'B').charAt(0).toUpperCase()}
                      </Text>
                    )}
                  </View>
                  <View>
                    <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '800' }}>
                      {b.nameEn}
                    </Text>
                    <Text style={{ color: active ? 'rgba(255,255,255,0.82)' : palette.textMuted, fontSize: 10, fontWeight: '700' }}>
                      {b.productCount ?? 0} items
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* High-Commercial Products Inside Folder (or All Store Products) */}
      <AdminCard palette={palette}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: palette.plum }} />
            <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, marginBottom: 0 }]}>
              {search.trim().length >= 2
                ? `Matching Products (${shownProducts.length})`
                : viewMode === 'all' || !currentCatId
                  ? `Store Products (${shownProducts.length})`
                  : `Products in Folder (${shownProducts.length})`}
            </Text>
          </View>
        </View>
        {shownProducts.length === 0 ? (
          <EmptyOrLoading
            palette={palette}
            message='No products in this folder yet. Tap "New Product" above to add one.'
          />
        ) : (
          shownProducts.map((p: any, idx: number) => {
            const img = p.primaryImage || p.productAssets?.[0]?.url || p.imageUrl || p.image;
            const retailRow = Array.isArray(p.pricing)
              ? p.pricing.find((x: any) => x.customerType === 'retail') ?? p.pricing[0]
              : null;
            const retail = p.retailPrice != null ? Number(p.retailPrice) : (retailRow?.price != null ? Number(retailRow.price) : (p.price != null ? Number(p.price) : null));
            const compareAt = p.compareAtPrice != null ? Number(p.compareAtPrice) : (retailRow?.compareAt != null ? Number(retailRow.compareAt) : null);
            const discountPct = retail != null && compareAt != null && compareAt > retail
              ? Math.round(((compareAt - retail) / compareAt) * 100)
              : 0;
            return (
              <View
                key={String(p.id || idx)}
                style={[
                  { paddingVertical: 11, gap: 9 },
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                ]}
              >
                <Pressable
                  onPress={() => router.push({ pathname: '/product-editor', params: { id: String(p.id) } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}
                >
                  <View
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 14,
                      backgroundColor: '#FAF8F4',
                      borderWidth: 1,
                      borderColor: palette.border,
                      overflow: 'hidden',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {img ? (
                      <Image
                        source={{ uri: normalizeMediaUrl(img) }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : (
                      <Package size={22} color={palette.plum} />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    {p.brand ? (
                      <Text style={{ color: palette.gold, fontSize: 10, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        {p.brand}
                      </Text>
                    ) : null}
                    <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '800' }} numberOfLines={2}>
                      {p.titleEn || p.title || p.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 1 }}>
                      {retail != null ? (
                        <Text style={{ color: palette.plum, fontSize: 13, fontWeight: '900' }}>
                          {formatBdt(retail, 'en')}
                        </Text>
                      ) : null}
                      {compareAt != null && retail != null && compareAt > retail ? (
                        <Text style={{ color: palette.textMuted, fontSize: 11, textDecorationLine: 'line-through' }}>
                          {formatBdt(compareAt, 'en')}
                        </Text>
                      ) : null}
                      {discountPct > 0 ? (
                        <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 99, backgroundColor: palette.plumButton }}>
                          <Text style={{ color: '#FFFFFF', fontSize: 9.5, fontWeight: '900' }}>-{discountPct}%</Text>
                        </View>
                      ) : null}
                      <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>
                        · Stock {Number(p.stock ?? 0)}
                      </Text>
                    </View>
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
        <FieldInput palette={palette} value={catNameEn} onChangeText={setCatNameEn} placeholder="e.g. Sheet Mask" />
        <FieldLabel palette={palette} text="Category Name (বাংলা)" />
        <FieldInput palette={palette} value={catNameBn} onChangeText={setCatNameBn} placeholder="শিট মাস্ক" />
        <FieldLabel palette={palette} text="Emoji Icon (Optional)" />
        <FieldInput palette={palette} value={catIcon} onChangeText={setCatIcon} placeholder="e.g. ✨" />
        <View style={adminUiStyles.rowWrap}>
          {QUICK_CATEGORY_EMOJIS.map((em) => (
            <Pressable
              key={em}
              onPress={() => setCatIcon(em)}
              style={{
                width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                backgroundColor: catIcon === em ? palette.goldTint : palette.surfaceMuted,
                borderWidth: catIcon === em ? 1.5 : 1,
                borderColor: catIcon === em ? palette.plum : palette.border,
              }}
            >
              <Text style={{ fontSize: 17 }}>{em}</Text>
            </Pressable>
          ))}
        </View>
        <MiniActionBtn
          label={uploadingIcon ? 'Uploading Icon…' : catImageUrl ? 'Custom Icon Uploaded ✓ (Change)' : 'Upload Custom Icon Image'}
          onPress={() => void uploadCategoryImage(setCatImageUrl)}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<ImageIcon size={13} color={palette.plum} />}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>Show on Homepage Featured Category</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>Display this folder tile on the Storefront homepage</Text>
          </View>
          <Switch value={catShowOnHomepage} onValueChange={setCatShowOnHomepage} trackColor={{ true: palette.plum, false: palette.border }} />
        </View>
        <LuxuryButton label="Create Folder" loading={createCatMut.isPending} disabled={!catNameEn.trim()} onPress={() => createCatMut.mutate()} />
      </SheetModal>

      {/* Edit Category Modal (English, Bangla, Emoji Icon, Image Icon & Homepage Visibility) */}
      <SheetModal visible={Boolean(editTarget)} title="Edit Category" palette={palette} onClose={() => setEditTarget(null)}>
        <FieldLabel palette={palette} text="English Name *" />
        <FieldInput
          palette={palette}
          value={editTarget?.nameEn || ''}
          onChangeText={(v) => setEditTarget((r) => (r ? { ...r, nameEn: v } : null))}
        />
        <FieldLabel palette={palette} text="Bangla Name (বাংলা)" />
        <FieldInput
          palette={palette}
          value={editTarget?.nameBn || ''}
          onChangeText={(v) => setEditTarget((r) => (r ? { ...r, nameBn: v } : null))}
        />
        <FieldLabel palette={palette} text="Emoji Icon" />
        <FieldInput
          palette={palette}
          value={editTarget?.icon || ''}
          onChangeText={(v) => setEditTarget((r) => (r ? { ...r, icon: v } : null))}
          placeholder="e.g. 💅 or 🧴"
        />
        <View style={adminUiStyles.rowWrap}>
          {QUICK_CATEGORY_EMOJIS.map((em) => (
            <Pressable
              key={em}
              onPress={() => setEditTarget((r) => (r ? { ...r, icon: em } : null))}
              style={{
                width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                backgroundColor: editTarget?.icon === em ? palette.goldTint : palette.surfaceMuted,
                borderWidth: editTarget?.icon === em ? 1.5 : 1,
                borderColor: editTarget?.icon === em ? palette.plum : palette.border,
              }}
            >
              <Text style={{ fontSize: 17 }}>{em}</Text>
            </Pressable>
          ))}
        </View>
        {editTarget?.imageUrl ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={{ uri: normalizeMediaUrl(editTarget.imageUrl) }} style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: '#fff' }} contentFit="contain" />
            <MiniActionBtn
              label="Remove Image"
              onPress={() => setEditTarget((r) => (r ? { ...r, imageUrl: '' } : null))}
              bg={palette.dangerSoft}
              fg={palette.danger}
            />
          </View>
        ) : null}
        <MiniActionBtn
          label={uploadingIcon ? 'Uploading Icon…' : editTarget?.imageUrl ? 'Change Icon Image' : 'Upload Icon Image'}
          onPress={() => void uploadCategoryImage((url) => setEditTarget((r) => (r ? { ...r, imageUrl: url } : null)))}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<ImageIcon size={13} color={palette.plum} />}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>Show on Homepage Featured Category</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>Toggle visibility on Storefront homepage</Text>
          </View>
          <Switch
            value={Boolean(editTarget?.showOnHomepage)}
            onValueChange={(v) => setEditTarget((r) => (r ? { ...r, showOnHomepage: v } : null))}
            trackColor={{ true: palette.plum, false: palette.border }}
          />
        </View>
        <LuxuryButton label="Save Changes" loading={editCatMut.isPending} onPress={() => editCatMut.mutate()} />
      </SheetModal>

      {/* Homepage Featured Categories Quick Manager Sheet */}
      <SheetModal visible={homepageModal} title="Homepage Featured Categories" palette={palette} onClose={() => setHomepageModal(false)}>
        <Text style={{ fontSize: 12, color: palette.textSecondary }}>
          Toggle which categories or subcategories appear in the Storefront Homepage "Featured Category" grid:
        </Text>
        <View style={{ gap: 8 }}>
          {allCategories.map((c: any) => {
            const isOn = homepageSet.has(String(c.id));
            return (
              <View
                key={String(c.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: isOn ? palette.goldTint : palette.canvas,
                  borderWidth: 1,
                  borderColor: isOn ? palette.gold : palette.border,
                }}
              >
                {c.imageUrl ? (
                  <Image source={{ uri: normalizeMediaUrl(c.imageUrl) }} style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#fff' }} contentFit="contain" />
                ) : c.icon ? (
                  <Text style={{ fontSize: 20, width: 32, textAlign: 'center' }}>{c.icon}</Text>
                ) : (
                  <Folder size={18} color={palette.plum} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: palette.textPrimary }}>{c.nameEn || c.name}</Text>
                  <Text style={{ fontSize: 11, color: palette.textMuted }}>
                    {c.parentId ? 'Subcategory' : 'Main Category'}
                    {c.nameBn && c.nameBn !== c.nameEn ? ` · ${c.nameBn}` : ''}
                  </Text>
                </View>
                <Switch
                  value={isOn}
                  onValueChange={() => toggleCategoryOnHomepage(String(c.id))}
                  trackColor={{ true: palette.plum, false: palette.border }}
                />
              </View>
            );
          })}
        </View>
      </SheetModal>

      {/* Category Banners Sheet */}
      <SheetModal visible={Boolean(bannerTarget)} title={`Banners — ${bannerTarget?.nameEn || ''}`} palette={palette} onClose={() => setBannerTarget(null)}>
        <LuxuryButton
          label={uploadingBanner ? 'Uploading Banner…' : '+ Upload Category Banner'}
          loading={uploadingBanner}
          onPress={() => void addCatBanner()}
        />
        {catBanners.length === 0 ? (
          <EmptyOrLoading palette={palette} message="No banners attached to this category yet." />
        ) : (
          catBanners.map((b: any) => (
            <View key={String(b.id)} style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: palette.border }}>
              <Image source={{ uri: normalizeMediaUrl(b.imageUrl) }} style={{ width: '100%', height: 110 }} contentFit="cover" />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8, backgroundColor: palette.surfaceMuted }}>
                <BadgePill label={b.enabled !== false ? 'ACTIVE' : 'DISABLED'} tone={b.enabled !== false ? 'success' : 'gold'} />
                <MiniActionBtn
                  label="Delete"
                  onPress={() => {
                    void adminSdk.deleteBanner(b.id).then(invalidate);
                  }}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                />
              </View>
            </View>
          ))
        )}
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
