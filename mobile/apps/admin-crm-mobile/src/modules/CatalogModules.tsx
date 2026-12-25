import React, { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Package,
  Pin,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../lib/api';
import { AdminAreaChart, AdminHorizontalBars } from '../components/AdminCharts';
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

// ─── #5 CATALOG EXPLORER (File-Navigator Folder Tree + CRUD + Banners) ──────
export function CatalogExplorerModule({ palette }: { palette: AdminPalette }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [currentCatId, setCurrentCatId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [newCatModal, setNewCatModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ id: string; nameEn: string; nameBn: string } | null>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameBn, setCatNameBn] = useState('');

  const contentsQ = useQuery({
    queryKey: ['admin-explorer-contents', currentCatId],
    queryFn: () => (currentCatId ? adminSdk.categoryContents(currentCatId, { page: 1, size: 60 }) : adminSdk.rootContents()),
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
  };

  const createCatMut = useMutation({
    mutationFn: () =>
      adminSdk.createCategory({
        nameEn: catNameEn.trim(),
        nameBn: catNameBn.trim() || catNameEn.trim(),
        parentId: currentCatId || undefined,
      }),
    onSuccess: () => {
      setCatNameEn('');
      setCatNameBn('');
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
      }),
    onSuccess: () => {
      setRenameTarget(null);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Rename Failed', e?.response?.data?.error || e?.message),
  });

  const deleteCatMut = useMutation({
    mutationFn: (id: string) => adminSdk.deleteCategory(id, true),
    onSuccess: invalidate,
    onError: (e: any) => Alert.alert('Delete Failed', e?.response?.data?.error || e?.message),
  });

  const data: any = search.trim().length >= 2 ? searchQ.data || {} : contentsQ.data || {};
  const folders: any[] = data.categories || data.subcategories || data.folders || [];
  const products: any[] = data.products || [];
  const breadcrumbs: any[] = Array.isArray(breadcrumbQ.data)
    ? breadcrumbQ.data
    : breadcrumbQ.data?.breadcrumb || breadcrumbQ.data?.path || [];

  return (
    <View style={{ gap: 12 }}>
      <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search categories & products in Explorer…" />

      {/* Breadcrumb Bar */}
      <View style={adminUiStyles.rowWrap}>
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

      {/* Toolbar Actions */}
      <View style={adminUiStyles.rowWrap}>
        <MiniActionBtn
          label="New Folder"
          onPress={() => setNewCatModal(true)}
          bg={palette.plumButton}
          fg="#FFFFFF"
          icon={<FolderPlus size={13} color="#FFFFFF" />}
        />
        <MiniActionBtn
          label="New Product Here"
          onPress={() => router.push('/product-editor')}
          bg={palette.goldTint}
          fg={palette.plum}
          icon={<Plus size={13} color={palette.plum} />}
        />
      </View>

      {contentsQ.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}

      {/* Folders / Categories */}
      {folders.length > 0 && (
        <AdminCard palette={palette}>
          <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Folders ({folders.length})</Text>
          {folders.map((f: any, idx: number) => (
            <View
              key={String(f.id || idx)}
              style={[
                { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
                idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
              ]}
            >
              <Pressable onPress={() => setCurrentCatId(String(f.id))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Folder size={20} color={palette.gold} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '700' }}>{f.nameEn || f.name}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                    {f.nameBn || ''} {f._count?.products != null ? `· ${f._count.products} products` : ''}
                  </Text>
                </View>
                <ChevronRight size={16} color={palette.textMuted} />
              </Pressable>
              <MiniActionBtn
                label=""
                onPress={() => setRenameTarget({ id: String(f.id), nameEn: f.nameEn || f.name || '', nameBn: f.nameBn || '' })}
                bg={palette.surfaceMuted}
                fg={palette.plum}
                icon={<Edit3 size={13} color={palette.plum} />}
              />
              <MiniActionBtn
                label=""
                onPress={() =>
                  Alert.alert('Delete Category', `Delete "${f.nameEn || f.name}"?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deleteCatMut.mutate(String(f.id)) },
                  ])
                }
                bg={palette.dangerSoft}
                fg={palette.danger}
                icon={<Trash2 size={13} color={palette.danger} />}
              />
            </View>
          ))}
        </AdminCard>
      )}

      {/* Products Inside Folder */}
      <AdminCard palette={palette}>
        <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>Products ({products.length})</Text>
        {products.length === 0 ? (
          <EmptyOrLoading palette={palette} message="No products in this folder." />
        ) : (
          products.map((p: any, idx: number) => (
            <Pressable
              key={String(p.id || idx)}
              onPress={() => router.push({ pathname: '/product-editor', params: { id: String(p.id) } })}
              style={[
                { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
                idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
              ]}
            >
              <Package size={18} color={palette.plum} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.textPrimary, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                  {p.titleEn || p.title || p.name}
                </Text>
                <Text style={{ color: palette.textSecondary, fontSize: 11.5 }}>
                  SKU: {p.sku || p.id} · Stock: {Number(p.stock ?? 0)}
                </Text>
              </View>
              <BadgePill label={String(p.status || 'active').toUpperCase()} tone="plum" />
            </Pressable>
          ))
        )}
      </AdminCard>

      <SheetModal visible={newCatModal} title="Create Category Folder" palette={palette} onClose={() => setNewCatModal(false)}>
        <FieldLabel palette={palette} text="Category Name (English) *" />
        <FieldInput palette={palette} value={catNameEn} onChangeText={setCatNameEn} placeholder="e.g. Korean Skincare" />
        <FieldLabel palette={palette} text="Category Name (Bangla)" />
        <FieldInput palette={palette} value={catNameBn} onChangeText={setCatNameBn} placeholder="কোরিয়ান স্কিনকেয়ার" />
        <LuxuryButton label="Create Folder" loading={createCatMut.isPending} disabled={!catNameEn.trim()} onPress={() => createCatMut.mutate()} />
      </SheetModal>

      <SheetModal visible={Boolean(renameTarget)} title="Rename Category" palette={palette} onClose={() => setRenameTarget(null)}>
        <FieldLabel palette={palette} text="English Name" />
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
        <LuxuryButton label="Save Name" loading={renameCatMut.isPending} onPress={() => renameCatMut.mutate()} />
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

// ─── #9 BLOOMING BLOG (6 KPIs, Posts/Groups/Comments Tabs, Full CRUD) ───────
export function BlogModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'posts' | 'groups' | 'comments'>('posts');
  const [search, setSearch] = useState('');
  const [postModal, setPostModal] = useState(false);
  const [editingPost, setEditingPost] = useState<any>(null);
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [showSlideshow, setShowSlideshow] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [groupModal, setGroupModal] = useState(false);
  const [groupNameEn, setGroupNameEn] = useState('');
  const [groupNameBn, setGroupNameBn] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const postsQ = useQuery({ queryKey: ['admin-blog-posts'], queryFn: () => adminSdk.blogPosts({ limit: 60 }) });
  const groupsQ = useQuery({ queryKey: ['admin-blog-groups'], queryFn: () => adminSdk.blogGroups() });
  const commentsQ = useQuery({ queryKey: ['admin-blog-comments'], queryFn: () => adminSdk.blogComments({ limit: 50 }) });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-blog-posts'] });
    void qc.invalidateQueries({ queryKey: ['admin-blog-groups'] });
    void qc.invalidateQueries({ queryKey: ['admin-blog-comments'] });
  };

  const posts: any[] = postsQ.data?.posts || (Array.isArray(postsQ.data) ? postsQ.data : []);
  const groups: any[] = groupsQ.data?.groups || (Array.isArray(groupsQ.data) ? groupsQ.data : []);
  const comments: any[] = commentsQ.data?.comments || (Array.isArray(commentsQ.data) ? commentsQ.data : []);

  const uploadMedia = async (asCover: boolean) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 1 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setUploading(true);
    try {
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder: asCover ? 'blog/covers' : 'blog/images',
        mimeType: asset.mimeType || undefined,
        isVideo: asset.type === 'video',
      });
      if (up.url) {
        if (asCover) setCoverUrl(up.url);
        else setBodyHtml((prev) => `${prev}\n${up.resourceType === 'video' ? `<video src="${up.url}" controls></video>` : `<img src="${up.url}" alt="Blooming Blog" />`}\n`);
      }
    } finally {
      setUploading(false);
    }
  };

  const savePostMut = useMutation({
    mutationFn: () => {
      const payload = {
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        coverImageUrl: coverUrl.trim() || undefined,
        excerptEn: bodyHtml.replace(/<[^>]+>/g, '').trim().slice(0, 140),
        contentHtml: bodyHtml.includes('<') ? bodyHtml : `<p>${bodyHtml.trim().replace(/\n/g, '</p><p>')}</p>`,
        status: 'published',
        showInSlideshow: showSlideshow,
      };
      return editingPost ? adminSdk.updateBlogPost(String(editingPost.id), payload) : adminSdk.createBlogPost(payload);
    },
    onSuccess: () => { setPostModal(false); setEditingPost(null); invalidate(); },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const createGroupMut = useMutation({
    mutationFn: () => adminSdk.createBlogGroup({ nameEn: groupNameEn.trim(), nameBn: groupNameBn.trim() || groupNameEn.trim(), active: true, showOnBlog: true }),
    onSuccess: () => { setGroupModal(false); setGroupNameEn(''); setGroupNameBn(''); invalidate(); },
  });

  const openPostEditor = (p?: any) => {
    setEditingPost(p || null);
    setTitleEn(p?.titleEn || '');
    setTitleBn(p?.titleBn || '');
    setCoverUrl(p?.coverImageUrl || '');
    setBodyHtml(p?.contentHtml || p?.excerptEn || '');
    setShowSlideshow(p?.showInSlideshow !== false);
    setPostModal(true);
  };

  const filteredPosts = search.trim()
    ? posts.filter((p) => JSON.stringify(p).toLowerCase().includes(search.trim().toLowerCase()))
    : posts;

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Posts', value: String(posts.length), accent: palette.plum },
          { label: 'Published', value: String(posts.filter((p) => p.status === 'published').length), accent: palette.success },
          { label: 'Pinned', value: String(posts.filter((p) => p.isPinned).length), accent: palette.gold },
          { label: 'Groups / Comments', value: `${groups.length} / ${comments.length}`, accent: palette.textPrimary },
        ]}
      />

      <PillTabs
        palette={palette}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'posts', label: 'Posts', badge: posts.length },
          { key: 'groups', label: 'Groups / Libraries', badge: groups.length },
          { key: 'comments', label: 'Comments', badge: comments.length },
        ]}
      />

      {tab === 'posts' && (
        <>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search blog posts…" />
            </View>
            <MiniActionBtn label="New Post" onPress={() => openPostEditor()} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
          </View>
          {filteredPosts.map((p, idx) => (
            <AdminCard key={String(p.id || idx)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]}>{p.titleEn || p.title}</Text>
                <BadgePill label={p.isPinned ? 'PINNED' : String(p.status || 'draft').toUpperCase()} tone={p.isPinned ? 'gold' : 'plum'} />
              </View>
              <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]} numberOfLines={2}>
                {p.excerptEn || 'Blooming Blog article'}
              </Text>
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn label="Edit" onPress={() => openPostEditor(p)} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
                <MiniActionBtn label={p.isPinned ? 'Unpin' : 'Pin'} onPress={() => void adminSdk.toggleBlogPin(String(p.id), !p.isPinned).then(invalidate)} bg={palette.surfaceMuted} fg={palette.plum} icon={<Pin size={12} color={palette.plum} />} />
                <MiniActionBtn label="Duplicate" onPress={() => void adminSdk.duplicateBlogPost(String(p.id)).then(invalidate)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<Copy size={12} color={palette.textPrimary} />} />
                <MiniActionBtn
                  label=""
                  onPress={() =>
                    Alert.alert('Delete Post', `Delete "${p.titleEn}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => void adminSdk.deleteBlogPost(String(p.id)).then(invalidate) },
                    ])
                  }
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              </View>
            </AdminCard>
          ))}
        </>
      )}

      {tab === 'groups' && (
        <>
          <MiniActionBtn label="Create Post Group / Library" onPress={() => setGroupModal(true)} bg={palette.plumButton} fg="#FFFFFF" icon={<Plus size={13} color="#FFFFFF" />} />
          {groups.map((g, idx) => (
            <AdminCard key={String(g.id || idx)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{g.nameEn || g.name}</Text>
                  <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                    {g.nameBn || '—'} · {g._count?.posts ?? g.postCount ?? 0} posts
                  </Text>
                </View>
                <MiniActionBtn
                  label=""
                  onPress={() => void adminSdk.deleteBlogGroup(String(g.id)).then(invalidate)}
                  bg={palette.dangerSoft}
                  fg={palette.danger}
                  icon={<Trash2 size={13} color={palette.danger} />}
                />
              </View>
            </AdminCard>
          ))}
        </>
      )}

      {tab === 'comments' && (
        <>
          {comments.map((c, idx) => {
            const id = String(c.id || idx);
            const isHidden = c.status === 'hidden';
            return (
              <AdminCard key={id} palette={palette}>
                <View style={adminUiStyles.rowBetween}>
                  <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{c.authorName || c.user?.name || 'Customer'}</Text>
                  <BadgePill label={isHidden ? 'HIDDEN' : 'VISIBLE'} tone={isHidden ? 'gold' : 'success'} />
                </View>
                <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>{c.body}</Text>
                <FieldInput
                  palette={palette}
                  value={replyDrafts[id] || ''}
                  onChangeText={(v) => setReplyDrafts((prev) => ({ ...prev, [id]: v }))}
                  placeholder="Write official Blooming Buy reply…"
                />
                <View style={adminUiStyles.rowWrap}>
                  <MiniActionBtn
                    label="Reply"
                    onPress={() => {
                      const body = (replyDrafts[id] || '').trim();
                      if (!body) return;
                      void adminSdk.replyBlogComment(id, body).then(() => {
                        setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
                        invalidate();
                      });
                    }}
                    bg={palette.plumButton}
                    fg="#FFFFFF"
                  />
                  <MiniActionBtn
                    label={isHidden ? 'Unhide' : 'Hide'}
                    onPress={() => void adminSdk.setBlogCommentStatus(id, isHidden ? 'visible' : 'hidden').then(invalidate)}
                    bg={palette.surfaceMuted}
                    fg={palette.textPrimary}
                    icon={isHidden ? <Eye size={12} color={palette.success} /> : <EyeOff size={12} color={palette.danger} />}
                  />
                  <MiniActionBtn
                    label=""
                    onPress={() => void adminSdk.deleteBlogComment(id).then(invalidate)}
                    bg={palette.dangerSoft}
                    fg={palette.danger}
                    icon={<Trash2 size={13} color={palette.danger} />}
                  />
                </View>
              </AdminCard>
            );
          })}
        </>
      )}

      <SheetModal visible={postModal} title={editingPost ? 'Edit Blog Post' : 'New Blooming Blog Post'} palette={palette} onClose={() => setPostModal(false)}>
        <FieldLabel palette={palette} text="Title (English) *" />
        <FieldInput palette={palette} value={titleEn} onChangeText={setTitleEn} placeholder="Post title" />
        <FieldLabel palette={palette} text="Title (Bangla)" />
        <FieldInput palette={palette} value={titleBn} onChangeText={setTitleBn} placeholder="বাংলা শিরোনাম" />
        <View style={adminUiStyles.rowWrap}>
          <MiniActionBtn label={uploading ? 'Uploading…' : coverUrl ? 'Cover Uploaded ✓' : 'Upload Cover'} onPress={() => void uploadMedia(true)} bg={palette.goldTint} fg={palette.plum} icon={<ImageIcon size={13} color={palette.plum} />} />
          <MiniActionBtn label="Insert Photo / Video" onPress={() => void uploadMedia(false)} bg={palette.surfaceMuted} fg={palette.plum} icon={<Plus size={13} color={palette.plum} />} />
        </View>
        <FieldLabel palette={palette} text="Content (HTML or Text)" />
        <FieldInput palette={palette} value={bodyHtml} onChangeText={setBodyHtml} multiline placeholder="Write post content…" />
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Show in Homepage Slideshow</Text>
          <Switch value={showSlideshow} onValueChange={setShowSlideshow} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <LuxuryButton label="Publish Post" loading={savePostMut.isPending} disabled={!titleEn.trim() || !bodyHtml.trim()} onPress={() => savePostMut.mutate()} />
      </SheetModal>

      <SheetModal visible={groupModal} title="Create Post Group / Library" palette={palette} onClose={() => setGroupModal(false)}>
        <FieldLabel palette={palette} text="Group Name (English) *" />
        <FieldInput palette={palette} value={groupNameEn} onChangeText={setGroupNameEn} placeholder="e.g. Skincare Routines" />
        <FieldLabel palette={palette} text="Group Name (Bangla)" />
        <FieldInput palette={palette} value={groupNameBn} onChangeText={setGroupNameBn} placeholder="স্কিনকেয়ার রুটিন" />
        <LuxuryButton label="Create Group" loading={createGroupMut.isPending} disabled={!groupNameEn.trim()} onPress={() => createGroupMut.mutate()} />
      </SheetModal>
    </View>
  );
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
