import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, CheckSquare, Copy, Plus, Square, Trash2, Upload, X } from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { adminSdk, uploadAdminMediaPhoto } from '../src/lib/api';
import { useAdminApp } from '../src/stores/useAdminApp';
import { useAdminPalette } from '../src/lib/theme';

export default function AdminProductEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [sku, setSku] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [retailPrice, setRetailPrice] = useState('');
  const [compareAt, setCompareAt] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [moq, setMoq] = useState('1');
  const [stock, setStock] = useState('10');
  const [weight, setWeight] = useState('100');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [trustBadgeIds, setTrustBadgeIds] = useState<string[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [status, setStatus] = useState<'active' | 'draft'>('active');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [complianceTicked, setComplianceTicked] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const catsQ = useQuery({ queryKey: ['admin-cats'], queryFn: adminSdk.categories });
  const brandsQ = useQuery({ queryKey: ['admin-brands'], queryFn: adminSdk.brands });
  const badgesQ = useQuery({ queryKey: ['admin-badges'], queryFn: adminSdk.trustBadges });
  const detailQ = useQuery({
    queryKey: ['admin-prod-detail', id],
    queryFn: () => adminSdk.productDetail(String(id)),
    enabled: isEdit,
  });

  useEffect(() => {
    const p = detailQ.data?.product || detailQ.data;
    if (!p || !isEdit) return;
    setTitleEn(String(p.titleEn || p.title || ''));
    setTitleBn(String(p.titleBn || ''));
    setSku(String(p.sku || ''));
    setDescriptionEn(String(p.descriptionEn || p.description || ''));
    setDescriptionBn(String(p.descriptionBn || ''));
    const ret = p.pricing?.retail || (Array.isArray(p.pricing) ? p.pricing.find((x: any) => x.customerType === 'retail') : null);
    const wh = p.pricing?.wholesale || (Array.isArray(p.pricing) ? p.pricing.find((x: any) => x.customerType === 'wholesale') : null);
    setRetailPrice(String(ret?.price ?? p.retailPrice ?? p.price ?? ''));
    setCompareAt(String(ret?.compareAt ?? ''));
    setWholesalePrice(String(wh?.price ?? p.wholesalePrice ?? ''));
    setMoq(String(p.moq ?? 1));
    setStock(String(p.stock ?? 0));
    setWeight(String(p.weight ?? 100));
    setCategoryId(String(p.categoryId || p.category?.id || p.productCategories?.[0]?.categoryId || p.productCategories?.[0]?.category?.id || ''));
    setBrandId(String(p.brandId || p.brandRelation?.id || p.brandDetail?.id || ''));
    const rawTags = Array.isArray(p.productTags)
      ? p.productTags.map((pt: any) => pt.tags?.name_en || pt.tags?.name || pt.name).filter(Boolean)
      : Array.isArray(p.tags)
        ? p.tags.map((t: any) => (typeof t === 'string' ? t : t.name_en || t.name || t.tag)).filter(Boolean)
        : [];
    setTags(rawTags);
    setTrustBadgeIds(Array.isArray(p.trustBadges) ? p.trustBadges.map((b: any) => String(b.id || b.badgeId)) : []);
    const imgs: string[] = [];
    if (Array.isArray(p.productAssets)) imgs.push(...p.productAssets.map((a: any) => a.url).filter(Boolean));
    else if (Array.isArray(p.images)) imgs.push(...p.images.map((i: any) => (typeof i === 'string' ? i : i.url)).filter(Boolean));
    else if (p.primaryImage) imgs.push(p.primaryImage);
    setImages([...new Set(imgs)]);
    setStatus(p.status === 'draft' ? 'draft' : 'active');
    setIsFeatured(Boolean(p.isFeatured));
    setIsBestSeller(Boolean(p.isBestSeller));
  }, [detailQ.data, isEdit]);

  const categories: any[] = Array.isArray(catsQ.data) ? catsQ.data : catsQ.data?.categories || [];
  const brands: any[] = Array.isArray(brandsQ.data) ? brandsQ.data : brandsQ.data?.brands || [];
  const badges: any[] = Array.isArray(badgesQ.data) ? badgesQ.data : badgesQ.data?.badges || [];

  const pickOrTakePhoto = async (fromCamera: boolean) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow camera/photo access to upload product photos.');
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingPhoto(true);
      const url = await uploadAdminMediaPhoto(res.assets[0].uri, 'bloomingbuy/products');
      if (url) setImages((prev) => [...prev, url]);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.error || err?.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const addTag = () => {
    const clean = tagInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!clean.length) return;
    setTags((prev) => [...new Set([...prev, ...clean])]);
    setTagInput('');
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!titleEn.trim() || !retailPrice.trim()) {
        throw new Error('Product Title (EN) and Retail Price are required.');
      }
      if (!complianceTicked) {
        throw new Error('Please tick the Product Compliance Confirmation before saving.');
      }
      const retailPriceNum = Number(retailPrice);
      const compareAtNum = compareAt.trim() ? Number(compareAt) : null;
      const wholesalePriceNum = wholesalePrice.trim() ? Number(wholesalePrice) : null;
      const assetsPayload = images.map((url, idx) => ({
        url,
        assetType: 'image',
        isPrimary: idx === 0,
        sortOrder: idx,
      }));
      const payload: Record<string, unknown> = {
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        sku: sku.trim() || undefined,
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionBn.trim() || descriptionEn.trim(),
        retailPrice: retailPriceNum,
        compareAt: compareAtNum,
        compareAtPrice: compareAtNum ?? undefined,
        wholesalePrice: wholesalePriceNum ?? undefined,
        moq: Math.max(1, Number(moq) || 1),
        stock: Math.max(0, Number(stock) || 0),
        weight: Number(weight) || 100,
        weightUnit: 'g',
        categoryId: categoryId || undefined,
        brandId: brandId || undefined,
        tags,
        trustBadgeIds,
        images,
        productAssets: assetsPayload,
        primaryImage: images[0] || undefined,
        status,
        isFeatured,
        isBestSeller,
        retail: {
          price: retailPriceNum,
          compareAt: compareAtNum,
        },
        ...(wholesalePriceNum != null ? { wholesale: { price: wholesalePriceNum } } : {}),
      };

      if (isEdit) {
        const updated = await adminSdk.updateProduct(String(id), payload);
        if (trustBadgeIds.length >= 0) {
          await adminSdk.setProductTrustBadges(String(id), trustBadgeIds).catch(() => {});
        }
        return updated;
      }
      return adminSdk.createProduct(payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      Alert.alert(isEdit ? 'Product Updated' : 'Product Created', 'Changes are live on Blooming Buy storefront!');
      router.back();
    },
    onError: (err: any) => Alert.alert('Save Failed', err?.response?.data?.error || err?.message),
  });

  const deleteMut = useMutation({
    mutationFn: () => adminSdk.deleteProduct(String(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      Alert.alert('Deleted', 'Product removed.');
      router.back();
    },
    onError: (err: any) => Alert.alert('Delete Failed', err?.response?.data?.error || err?.message),
  });

  const duplicateMut = useMutation({
    mutationFn: () => adminSdk.duplicateProduct(String(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      Alert.alert('Duplicated', 'A copy of this product has been created.');
      router.back();
    },
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.topTitle, { color: palette.textPrimary }]}>
          {isEdit ? 'Edit Product' : 'Add New Product'}
        </Text>
        <BadgePill label={status.toUpperCase()} tone={status === 'active' ? 'success' : 'gold'} />
      </View>

      {isEdit && detailQ.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.plum} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Media Gallery & Cloudinary Upload */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Product Photos (Cloudinary)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {images.map((url, idx) => (
                <View key={`${url}-${idx}`} style={styles.thumbWrap}>
                  <Image source={{ uri: url }} style={styles.thumb} contentFit="cover" />
                  <Pressable
                    onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    style={styles.removeImgBtn}
                  >
                    <X size={12} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            <View style={styles.rowGap}>
              <Pressable
                onPress={() => void pickOrTakePhoto(true)}
                disabled={uploadingPhoto}
                style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}
              >
                <Camera size={15} color={palette.plum} />
                <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                  {uploadingPhoto ? 'Uploading…' : 'Take Photo'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void pickOrTakePhoto(false)}
                disabled={uploadingPhoto}
                style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}
              >
                <Upload size={15} color={palette.plum} />
                <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                  Choose from Gallery
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Core Details */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Product Details (EN + BN)</Text>
            <TextInput
              value={titleEn}
              onChangeText={setTitleEn}
              placeholder="Product Title (English) *"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <TextInput
              value={titleBn}
              onChangeText={setTitleBn}
              placeholder="পণ্যের নাম (বাংলা — ঐচ্ছিক)"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <TextInput
              value={sku}
              onChangeText={setSku}
              placeholder="SKU (auto-generated if empty)"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <TextInput
              value={descriptionEn}
              onChangeText={setDescriptionEn}
              multiline
              placeholder="Description (English)…"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, styles.textArea, { color: palette.textPrimary, borderColor: palette.border }]}
            />
            <TextInput
              value={descriptionBn}
              onChangeText={setDescriptionBn}
              multiline
              placeholder="পণ্যের বিবরণ (বাংলা)…"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, styles.textArea, { color: palette.textPrimary, borderColor: palette.border }]}
            />
          </View>

          {/* Pricing & Inventory */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Pricing, Wholesale & Inventory</Text>
            <View style={styles.twoCol}>
              <TextInput
                value={retailPrice}
                onChangeText={setRetailPrice}
                keyboardType="decimal-pad"
                placeholder="Retail Price (৳) *"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
              <TextInput
                value={compareAt}
                onChangeText={setCompareAt}
                keyboardType="decimal-pad"
                placeholder="Compare-At (৳)"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
            </View>
            <View style={styles.twoCol}>
              <TextInput
                value={wholesalePrice}
                onChangeText={setWholesalePrice}
                keyboardType="decimal-pad"
                placeholder="Wholesale Price (৳)"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
              <TextInput
                value={moq}
                onChangeText={setMoq}
                keyboardType="number-pad"
                placeholder="MOQ"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
            </View>
            <View style={styles.twoCol}>
              <TextInput
                value={stock}
                onChangeText={setStock}
                keyboardType="number-pad"
                placeholder="Stock Qty *"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
              <TextInput
                value={weight}
                onChangeText={setWeight}
                keyboardType="number-pad"
                placeholder="Weight (g)"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
            </View>
          </View>

          {/* Category & Brand Pickers */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {categories.map((c: any) => {
                const active = categoryId === String(c.id);
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategoryId(String(c.id))}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                        borderColor: active ? palette.plumButton : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      {c.nameEn || c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 8 }]}>Brand</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {brands.map((b: any) => {
                const active = brandId === String(b.id);
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => setBrandId(String(b.id))}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                        borderColor: active ? palette.plumButton : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      {b.nameEn || b.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Multiple Search Tags & Trust Badges */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Search Tags (Connected to Storefront Search)</Text>
            <View style={styles.twoCol}>
              <TextInput
                value={tagInput}
                onChangeText={setTagInput}
                onSubmitEditing={addTag}
                placeholder="e.g. skincare, serum, press-on nails"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
              />
              <Pressable onPress={addTag} style={[styles.addTagBtn, { backgroundColor: palette.plumButton }]}>
                <Plus size={18} color="#FFFFFF" />
              </Pressable>
            </View>
            <View style={styles.rowGap}>
              {tags.map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setTags((prev) => prev.filter((x) => x !== t))}
                  style={[styles.chip, { backgroundColor: palette.goldTint, borderColor: palette.gold }]}
                >
                  <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '700' }}>#{t} ×</Text>
                </Pressable>
              ))}
            </View>

            {badges.length > 0 ? (
              <>
                <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 8 }]}>Trust Badges</Text>
                <View style={styles.rowGap}>
                  {badges.map((tb: any) => {
                    const bid = String(tb.id);
                    const active = trustBadgeIds.includes(bid);
                    return (
                      <Pressable
                        key={bid}
                        onPress={() =>
                          setTrustBadgeIds((prev) => (active ? prev.filter((x) => x !== bid) : [...prev, bid]))
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                            borderColor: active ? palette.plumButton : palette.border,
                          },
                        ]}
                      >
                        <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                          {tb.nameEn || tb.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
          </View>

          {/* Visibility & Compliance */}
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>Active & Published on Storefront</Text>
              <Switch
                value={status === 'active'}
                onValueChange={(v) => setStatus(v ? 'active' : 'draft')}
                trackColor={{ false: '#D6C6DC', true: '#4B004B' }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>Featured Product</Text>
              <Switch value={isFeatured} onValueChange={setIsFeatured} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: palette.textPrimary }]}>Best Seller</Text>
              <Switch value={isBestSeller} onValueChange={setIsBestSeller} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
            </View>

            <Pressable onPress={() => setComplianceTicked((c) => !c)} style={styles.complianceRow}>
              {complianceTicked ? (
                <CheckSquare size={20} color={palette.plum} />
              ) : (
                <Square size={20} color={palette.textMuted} />
              )}
              <Text style={[styles.complianceText, { color: palette.textSecondary }]}>
                I confirm this product meets Blooming Buy authenticity, labeling & Bangladesh compliance policies.
              </Text>
            </Pressable>
          </View>

          <LuxuryButton
            label={isEdit ? 'Save Product Changes' : 'Publish New Product'}
            loading={saveMut.isPending}
            onPress={() => saveMut.mutate()}
          />

          {isEdit ? (
            <View style={styles.twoCol}>
              <LuxuryButton
                label="Duplicate"
                variant="outline"
                loading={duplicateMut.isPending}
                onPress={() => duplicateMut.mutate()}
                icon={<Copy size={15} color="#4B004B" />}
                style={{ flex: 1 }}
              />
              <LuxuryButton
                label="Delete"
                variant="outline"
                loading={deleteMut.isPending}
                onPress={() =>
                  Alert.alert('Delete Product', 'Permanently delete this product?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deleteMut.mutate() },
                  ])
                }
                icon={<Trash2 size={15} color="#CF222E" />}
                style={{ flex: 1 }}
              />
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 18, fontWeight: '800', flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  secTitle: { fontSize: 14, fontWeight: '800' },
  thumbWrap: { position: 'relative' },
  thumb: { width: 78, height: 78, borderRadius: 12 },
  removeImgBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  twoCol: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  uploadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  input: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: { minHeight: 86, textAlignVertical: 'top', paddingTop: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  addTagBtn: { width: 46, height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  switchLabel: { fontSize: 13.5, fontWeight: '700' },
  complianceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: 6 },
  complianceText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
