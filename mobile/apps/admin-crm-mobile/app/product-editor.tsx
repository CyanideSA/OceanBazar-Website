import React, { useEffect, useMemo, useState } from 'react';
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
import {
  ArrowLeft,
  ArrowRight,
  Bold,
  Camera,
  Check,
  CheckSquare,
  Copy,
  Film,
  Image as ImageIcon,
  Italic,
  List,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton, RADIUS } from '@bloomingbuy/design-system';
import { formatBdt, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../src/lib/api';
import { useAdminApp } from '../src/stores/useAdminApp';
import { useAdminPalette } from '../src/lib/theme';

const STEPS = [
  { id: 1, label: 'Basic & Tags' },
  { id: 2, label: 'Media' },
  { id: 3, label: 'Pricing' },
  { id: 4, label: 'Inventory' },
  { id: 5, label: 'Variants' },
  { id: 6, label: 'Desc & Specs' },
  { id: 7, label: 'Flags' },
  { id: 8, label: 'Preview' },
] as const;

const WEIGHT_UNITS = ['g', 'kg', 'ml', 'L', 'pcs'] as const;

type TierBandRow = { minQty: string; maxQty: string; discountPct: string };
type KvRow = { key: string; value: string };
type OptionVal = { id?: string; valueEn: string; hex?: string };
type OptionGroup = { id?: string; nameEn: string; kind: 'text' | 'color'; values: OptionVal[] };
type VariantRow = {
  id?: string;
  nameEn: string;
  sku: string;
  priceOverride: string;
  stock: string;
  attributes: Record<string, string>;
};

function generateSmartSku(title: string): string {
  const prefix =
    title
      .replace(/[^a-zA-Z0-9]+/g, '')
      .toUpperCase()
      .slice(0, 4) || 'PROD';
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `BB-${prefix}-${rand}`;
}

function kvToObj(rows: KvRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const k = r.key.trim();
    const v = r.value.trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function objToKv(raw: unknown): KvRow[] {
  if (!raw) return [{ key: '', value: '' }];
  if (Array.isArray(raw)) {
    const list = raw
      .map((x: any) => ({ key: String(x?.key || ''), value: String(x?.value || '') }))
      .filter((x) => x.key || x.value);
    return list.length ? list : [{ key: '', value: '' }];
  }
  if (typeof raw === 'object') {
    const entries = Object.entries(raw as Record<string, unknown>)
      .filter(([k]) => !k.startsWith('__ob_'))
      .map(([k, v]) => ({ key: k, value: String(v ?? '') }));
    return entries.length ? entries : [{ key: '', value: '' }];
  }
  return [{ key: '', value: '' }];
}

export default function AdminProductWizardScreen() {
  const { id, categoryId: initialCatId } = useLocalSearchParams<{ id?: string; categoryId?: string }>();
  const isEdit = Boolean(id);
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useAdminApp((s) => s.theme);
  const palette = useAdminPalette(theme);

  const [step, setStep] = useState<number>(1);

  // Step 1: Basic Info & Tags
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [newTagEn, setNewTagEn] = useState('');
  const [newTagBn, setNewTagBn] = useState('');

  // Step 2: Media Studio (Images, Videos, Banners + URL paste + reorder + multi-upload)
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [banners, setBanners] = useState<string[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [bannerUrlInput, setBannerUrlInput] = useState('');
  const [descMediaLayout, setDescMediaLayout] = useState<'top' | 'left' | 'right' | 'bottom'>('top');

  // Step 3: Pricing (Non-Tiered + Tiered Retail & Wholesale)
  const [pricingMode, setPricingMode] = useState<'non_tiered' | 'tiered'>('non_tiered');
  const [retailPrice, setRetailPrice] = useState('');
  const [compareAt, setCompareAt] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [retailBands, setRetailBands] = useState<TierBandRow[]>([{ minQty: '1', maxQty: '5', discountPct: '0' }]);
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [wholesaleCompareAt, setWholesaleCompareAt] = useState('');
  const [wholesaleBands, setWholesaleBands] = useState<TierBandRow[]>([{ minQty: '6', maxQty: '', discountPct: '10' }]);

  // Step 4: Inventory, SKU, Weight, Category (+ Create), Brand (+ Create)
  const [stock, setStock] = useState('10');
  const [moq, setMoq] = useState('1');
  const [sku, setSku] = useState('');
  const [weight, setWeight] = useState('100');
  const [weightUnit, setWeightUnit] = useState<(typeof WEIGHT_UNITS)[number]>('g');
  const [categoryId, setCategoryId] = useState(initialCatId ? String(initialCatId) : '');
  const [newCatName, setNewCatName] = useState('');
  const [brandId, setBrandId] = useState('');
  const [newBrandName, setNewBrandName] = useState('');

  // Step 5: Options & Variants
  const [optionGroups, setOptionGroups] = useState<OptionGroup[]>([]);
  const [newOptName, setNewOptName] = useState('');
  const [newOptKind, setNewOptKind] = useState<'text' | 'color'>('text');
  const [newOptValuesText, setNewOptValuesText] = useState('');
  const [variants, setVariants] = useState<VariantRow[]>([]);

  // Step 6: Rich Description (EN + BN with inline media upload), SEO, Unlimited Key Attributes & Specifications
  const [descLang, setDescLang] = useState<'en' | 'bn'>('en');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [keyAttributes, setKeyAttributes] = useState<KvRow[]>([{ key: '', value: '' }]);
  const [specifications, setSpecifications] = useState<KvRow[]>([{ key: '', value: '' }]);

  // Step 7: Final Flags, Trust Badges & Compliance
  const [status, setStatus] = useState<'active' | 'draft'>('active');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isBestRated, setIsBestRated] = useState(false);
  const [trustBadgeIds, setTrustBadgeIds] = useState<string[]>([]);
  const [complianceTicked, setComplianceTicked] = useState(true);

  const catsQ = useQuery({ queryKey: ['admin-cats'], queryFn: adminSdk.categories });
  const brandsQ = useQuery({ queryKey: ['admin-brands'], queryFn: adminSdk.brands });
  const tagsQ = useQuery({ queryKey: ['admin-tag-groups'], queryFn: () => adminSdk.tagGroups().catch(() => ({ groups: [], ungrouped: [] })) });
  const badgesQ = useQuery({ queryKey: ['admin-badges'], queryFn: adminSdk.trustBadges });
  const detailQ = useQuery({
    queryKey: ['admin-prod-detail', id],
    queryFn: () => adminSdk.productDetail(String(id)),
    enabled: isEdit,
  });
  const optionsQ = useQuery({
    queryKey: ['admin-prod-opts', id],
    queryFn: () => adminSdk.productOptions(String(id)).catch(() => ({ options: [] })),
    enabled: isEdit,
  });

  // Flatten all existing tags from groups + ungrouped
  const allTags = useMemo(() => {
    const raw = tagsQ.data || {};
    const out: Array<{ id: number; nameEn: string; nameBn?: string }> = [];
    const pushTag = (t: any) => {
      if (!t || !t.id) return;
      out.push({ id: Number(t.id), nameEn: String(t.nameEn || t.name_en || t.name || ''), nameBn: String(t.nameBn || t.name_bn || '') });
    };
    if (Array.isArray(raw.groups)) {
      for (const g of raw.groups) {
        if (Array.isArray(g.tags)) g.tags.forEach(pushTag);
      }
    }
    if (Array.isArray(raw.ungrouped)) raw.ungrouped.forEach(pushTag);
    if (Array.isArray(raw.loose)) raw.loose.forEach(pushTag);
    if (Array.isArray(raw.tags)) raw.tags.forEach(pushTag);
    const seen = new Set<number>();
    return out.filter((t) => {
      if (!t.nameEn || seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }, [tagsQ.data]);

  // Hydrate ALL 8 steps when Editing an existing product
  useEffect(() => {
    const p = detailQ.data?.product || detailQ.data;
    if (!p || !isEdit) return;
    setTitleEn(String(p.titleEn || p.title || ''));
    setTitleBn(String(p.titleBn || ''));
    setSku(String(p.sku || ''));
    setDescriptionEn(String(p.descriptionEn || p.description || ''));
    setDescriptionBn(String(p.descriptionBn || ''));
    setSeoTitle(String(p.seoTitle || ''));
    setSeoDescription(String(p.seoDescription || ''));
    setPricingMode(p.pricingMode === 'tiered' ? 'tiered' : 'non_tiered');

    const ret = Array.isArray(p.pricing)
      ? p.pricing.find((x: any) => x.customerType === 'retail')
      : p.pricing?.retail;
    const wh = Array.isArray(p.pricing)
      ? p.pricing.find((x: any) => x.customerType === 'wholesale')
      : p.pricing?.wholesale;

    setRetailPrice(String(ret?.price ?? p.retailPrice ?? ''));
    setCompareAt(ret?.compareAt != null ? String(ret.compareAt) : '');
    setCostPrice(p.costPrice != null ? String(p.costPrice) : '');
    setLowStockThreshold(String(p.lowStockThreshold ?? 10));
    if (Array.isArray(ret?.tierBands) && ret.tierBands.length) {
      setRetailBands(
        ret.tierBands.map((b: any) => ({
          minQty: String(b.minQty ?? ''),
          maxQty: b.maxQty != null ? String(b.maxQty) : '',
          discountPct: String(b.discountPct ?? b.discount ?? ''),
        })),
      );
    }
    setWholesalePrice(wh?.price != null ? String(wh.price) : '');
    setWholesaleCompareAt(wh?.compareAt != null ? String(wh.compareAt) : '');
    if (Array.isArray(wh?.tierBands) && wh.tierBands.length) {
      setWholesaleBands(
        wh.tierBands.map((b: any) => ({
          minQty: String(b.minQty ?? ''),
          maxQty: b.maxQty != null ? String(b.maxQty) : '',
          discountPct: String(b.discountPct ?? b.discount ?? ''),
        })),
      );
    }

    setMoq(String(p.moq ?? 1));
    setStock(String(p.stock ?? 0));
    setWeight(String(p.weight ?? 100));
    if (WEIGHT_UNITS.includes(p.weightUnit)) setWeightUnit(p.weightUnit);
    setCategoryId(String(p.categoryId || p.productCategories?.[0]?.categoryId || p.productCategories?.[0]?.category?.id || ''));
    setBrandId(String(p.brandId || p.brandRelation?.id || ''));

    if (Array.isArray(p.productTags)) {
      setSelectedTagIds(p.productTags.map((pt: any) => Number(pt.tagId || pt.tags?.id)).filter((n: number) => Number.isFinite(n)));
    }
    if (Array.isArray(p.trustBadges)) {
      setTrustBadgeIds(p.trustBadges.map((b: any) => String(b.badgeId || b.id)));
    }

    const assets: any[] = Array.isArray(p.productAssets) ? p.productAssets : [];
    setImages(assets.filter((a) => a.assetType === 'image' || !a.assetType).map((a) => normalizeMediaUrl(a.url)).filter(Boolean));
    setVideos(assets.filter((a) => a.assetType === 'video').map((a) => normalizeMediaUrl(a.url)).filter(Boolean));
    setBanners(assets.filter((a) => a.assetType === 'banner').map((a) => normalizeMediaUrl(a.url)).filter(Boolean));

    setKeyAttributes(objToKv(p.attributesExtra));
    setSpecifications(objToKv(p.specifications));

    if (Array.isArray(p.variants) && p.variants.length) {
      setVariants(
        p.variants.map((v: any) => ({
          id: v.id,
          nameEn: String(v.nameEn || v.label || ''),
          sku: String(v.sku || ''),
          priceOverride: v.priceOverride != null ? String(v.priceOverride) : '',
          stock: String(v.stock ?? 0),
          attributes: (v.attributes && typeof v.attributes === 'object' ? v.attributes : {}) as Record<string, string>,
        })),
      );
    }

    setStatus(p.status === 'draft' ? 'draft' : 'active');
    setIsFeatured(Boolean(p.isFeatured));
    setIsBestSeller(Boolean(p.isBestSeller));
    setIsBestRated(Boolean(p.isBestRated));
  }, [detailQ.data, isEdit]);

  useEffect(() => {
    const opts = optionsQ.data?.options;
    if (Array.isArray(opts) && opts.length) {
      setOptionGroups(
        opts.map((o: any) => ({
          id: o.id,
          nameEn: String(o.nameEn || ''),
          kind: o.kind === 'color' ? 'color' : 'text',
          values: Array.isArray(o.values)
            ? o.values.map((v: any) => ({ id: v.id, valueEn: String(v.valueEn || ''), hex: v.hex || undefined }))
            : [],
        })),
      );
    }
  }, [optionsQ.data]);

  const categories: any[] = Array.isArray(catsQ.data) ? catsQ.data : catsQ.data?.categories || [];
  const brands: any[] = Array.isArray(brandsQ.data) ? brandsQ.data : brandsQ.data?.brands || [];
  const badges: any[] = Array.isArray(badgesQ.data) ? badgesQ.data : badgesQ.data?.badges || [];

  // Inline create Tag / Category / Brand
  const createTagMut = useMutation({
    mutationFn: () => adminSdk.createTag({ nameEn: newTagEn.trim(), nameBn: newTagBn.trim() || newTagEn.trim() }),
    onSuccess: (res: any) => {
      const tid = Number(res?.tag?.id);
      if (Number.isFinite(tid)) setSelectedTagIds((prev) => [...new Set([...prev, tid])]);
      setNewTagEn('');
      setNewTagBn('');
      void qc.invalidateQueries({ queryKey: ['admin-tag-groups'] });
      Alert.alert('Tag Created', 'New tag added and attached to this product.');
    },
    onError: (e: any) => Alert.alert('Tag Error', e?.response?.data?.error || e?.message),
  });

  const createCatMut = useMutation({
    mutationFn: () => adminSdk.createCategory({ nameEn: newCatName.trim(), nameBn: newCatName.trim() }),
    onSuccess: (res: any) => {
      const cid = String(res?.category?.id || '');
      if (cid) setCategoryId(cid);
      setNewCatName('');
      void qc.invalidateQueries({ queryKey: ['admin-cats'] });
      Alert.alert('Category Created', 'New category selected!');
    },
    onError: (e: any) => Alert.alert('Category Error', e?.response?.data?.error || e?.message),
  });

  const createBrandMut = useMutation({
    mutationFn: () => adminSdk.createBrand({ nameEn: newBrandName.trim(), nameBn: newBrandName.trim() }),
    onSuccess: (res: any) => {
      const bid = String(res?.brand?.id || '');
      if (bid) setBrandId(bid);
      setNewBrandName('');
      void qc.invalidateQueries({ queryKey: ['admin-brands'] });
      Alert.alert('Brand Created', 'New brand selected!');
    },
    onError: (e: any) => Alert.alert('Brand Error', e?.response?.data?.error || e?.message),
  });

  // Cloudinary Upload for Images (multi-select + GIF), Videos, Banners, and Inline Description Media
  const moveItem = (list: string[], idx: number, dir: -1 | 1): string[] => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return list;
    const next = [...list];
    [next[idx], next[target]] = [next[target], next[idx]];
    return next;
  };

  const addMediaUrl = (target: 'image' | 'video' | 'banner') => {
    const raw = (target === 'image' ? imageUrlInput : target === 'video' ? videoUrlInput : bannerUrlInput).trim();
    if (!/^https?:\/\//i.test(raw)) {
      Alert.alert('Invalid URL', 'Enter a valid https:// media URL.');
      return;
    }
    if (target === 'image') {
      setImages((p) => [...p, raw]);
      setImageUrlInput('');
    } else if (target === 'video') {
      setVideos((p) => [...p, raw]);
      setVideoUrlInput('');
    } else {
      setBanners((p) => [...p, raw]);
      setBannerUrlInput('');
    }
  };

  const pickAndUploadMedia = async (
    target: 'image' | 'video' | 'banner' | 'desc',
    fromCamera = false,
  ) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow camera/gallery access to upload media.');
        return;
      }
      const mediaTypes: ImagePicker.MediaType[] =
        target === 'video' ? ['videos'] : target === 'desc' ? ['images', 'videos'] : ['images'];
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.92 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes,
            allowsMultipleSelection: target === 'image' || target === 'banner',
            quality: 1,
          });
      if (res.canceled || !res.assets?.length) return;

      setUploadingMedia(true);
      const assets = res.assets;
      let uploadedCount = 0;
      for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        if (!asset?.uri) continue;
        setUploadStatusText(`Uploading ${i + 1}/${assets.length}…`);
        const isVid = target === 'video' || asset.type === 'video';
        const up = await uploadAdminMediaFile(asset.uri, {
          folder: isVid
            ? 'bloomingbuy/products/videos'
            : target === 'banner'
              ? 'bloomingbuy/products/banners'
              : 'bloomingbuy/products',
          mimeType: asset.mimeType || undefined,
          fileName: asset.fileName || undefined,
          isVideo: isVid,
        });

        if (up.url) {
          uploadedCount++;
          if (target === 'image') setImages((p) => [...p, up.url]);
          else if (target === 'video') setVideos((p) => [...p, up.url]);
          else if (target === 'banner') setBanners((p) => [...p, up.url]);
          else if (target === 'desc') {
            const w = descMediaLayout === 'left' || descMediaLayout === 'right' ? 48 : 100;
            const mType = up.resourceType === 'video' ? 'video' : 'image';
            const inner =
              mType === 'video'
                ? `<div class="bb-media-video-wrap" data-bb-video-wrap="1"><video src="${up.url}" controls="controls" playsinline="playsinline" preload="metadata" class="bb-media-video"></video></div>`
                : `<img src="${up.url}" alt="${titleEn || 'Product'}" loading="lazy" class="bb-media-img" />`;
            const snippet = `\n<figure class="bb-media bb-media--${descMediaLayout} bb-media--${mType}" style="width: ${w}%" data-bb-media="1" data-media-type="${mType}" data-layout="${descMediaLayout}" data-width="${w}" data-src="${up.url}">${inner}</figure>\n`;
            if (descLang === 'en') setDescriptionEn((prev) => `${prev}${snippet}`);
            else setDescriptionBn((prev) => `${prev}${snippet}`);
          }
        }
      }
      if (uploadedCount === 0) {
        Alert.alert('Upload Issue', 'No media URL was returned by the server. Please try again.');
      }
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.response?.data?.error || err?.message || 'Could not upload media');
    } finally {
      setUploadingMedia(false);
      setUploadStatusText('');
    }
  };

  // Rich Text Formatting Helpers
  const insertRichTag = (open: string, close: string, sample: string) => {
    const snippet = `${open}${sample}${close}`;
    if (descLang === 'en') setDescriptionEn((p) => `${p}${p ? '\n' : ''}${snippet}`);
    else setDescriptionBn((p) => `${p}${p ? '\n' : ''}${snippet}`);
  };

  // Option Group & Variant Matrix Builder
  const addOptionGroup = () => {
    const name = newOptName.trim();
    const vals = newOptValuesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((raw) => {
        const [v, hex] = raw.split('#');
        return { valueEn: v.trim(), ...(hex ? { hex: `#${hex.trim()}` } : {}) };
      })
      .filter((x) => x.valueEn);
    if (!name || vals.length === 0) {
      Alert.alert('Add Option', 'Enter option name (e.g. Color or Size) and comma-separated values.');
      return;
    }
    setOptionGroups((prev) => [...prev, { nameEn: name, kind: newOptKind, values: vals }]);
    setNewOptName('');
    setNewOptValuesText('');
  };

  const generateVariantMatrix = () => {
    if (!optionGroups.length) return;
    let combos: Array<Record<string, string>> = [{}];
    for (const grp of optionGroups) {
      const next: Array<Record<string, string>> = [];
      for (const c of combos) {
        for (const v of grp.values) {
          next.push({ ...c, [grp.nameEn]: v.valueEn });
        }
      }
      combos = next;
    }
    const baseSku = sku.trim() || generateSmartSku(titleEn);
    setVariants(
      combos.slice(0, 60).map((attrs, idx) => {
        const label = Object.values(attrs).join(' / ');
        return {
          nameEn: label,
          sku: `${baseSku}-V${idx + 1}`,
          priceOverride: retailPrice || '',
          stock: stock || '10',
          attributes: attrs,
        };
      }),
    );
    Alert.alert('Variants Generated', `${Math.min(combos.length, 60)} variant combinations created!`);
  };

  // Publish / Save Mutation (Full Atomic Sync with Web Stack)
  const saveMut = useMutation({
    mutationFn: async () => {
      if (!titleEn.trim() || !retailPrice.trim()) {
        throw new Error('Product Name (English) and Retail Price are required.');
      }
      if (!complianceTicked) {
        throw new Error('Please confirm Product Compliance before publishing.');
      }

      const retailPriceNum = Number(retailPrice);
      const compareAtNum = compareAt.trim() ? Number(compareAt) : null;
      const wholesalePriceNum = wholesalePrice.trim() ? Number(wholesalePrice) : null;
      const wholesaleCompareNum = wholesaleCompareAt.trim() ? Number(wholesaleCompareAt) : null;

      const parsedRetailBands =
        pricingMode === 'tiered'
          ? retailBands
              .filter((b) => b.minQty && b.discountPct !== '')
              .map((b) => ({
                minQty: Math.max(1, Number(b.minQty)),
                maxQty: b.maxQty.trim() ? Number(b.maxQty) : null,
                discountPct: Number(b.discountPct) || 0,
              }))
          : undefined;

      const parsedWholesaleBands =
        pricingMode === 'tiered'
          ? wholesaleBands
              .filter((b) => b.minQty && b.discountPct !== '')
              .map((b) => ({
                minQty: Math.max(1, Number(b.minQty)),
                maxQty: b.maxQty.trim() ? Number(b.maxQty) : null,
                discountPct: Number(b.discountPct) || 0,
              }))
          : undefined;

      const productAssets = [
        ...images.map((url, idx) => ({ url, assetType: 'image', isPrimary: idx === 0, sortOrder: idx })),
        ...videos.map((url, idx) => ({ url, assetType: 'video', isPrimary: false, sortOrder: images.length + idx })),
        ...banners.map((url, idx) => ({ url, assetType: 'banner', isPrimary: false, sortOrder: images.length + videos.length + idx })),
      ];

      const payload: Record<string, unknown> = {
        titleEn: titleEn.trim(),
        titleBn: titleBn.trim() || titleEn.trim(),
        sku: sku.trim() || generateSmartSku(titleEn),
        descriptionEn: descriptionEn.trim(),
        descriptionBn: descriptionBn.trim() || descriptionEn.trim(),
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined,
        pricingMode,
        retailPrice: retailPriceNum,
        compareAt: compareAtNum,
        ...(costPrice.trim() ? { costPrice: Number(costPrice) } : {}),
        ...(lowStockThreshold.trim() ? { lowStockThreshold: Number(lowStockThreshold) } : {}),
        wholesalePrice: wholesalePriceNum ?? undefined,
        wholesaleCompareAt: wholesaleCompareNum ?? undefined,
        moq: Math.max(1, Number(moq) || 1),
        stock: Math.max(0, Number(stock) || 0),
        weight: Number(weight) || 100,
        weightUnit,
        categoryId: categoryId || undefined,
        brandId: brandId || undefined,
        tagIds: selectedTagIds,
        trustBadgeIds,
        productAssets,
        attributesExtra: kvToObj(keyAttributes),
        specifications: kvToObj(specifications),
        status,
        isFeatured,
        isBestSeller,
        isBestRated,
        retail: {
          price: retailPriceNum,
          compareAt: compareAtNum,
          ...(parsedRetailBands?.length ? { tierBands: parsedRetailBands } : {}),
        },
        ...(wholesalePriceNum != null
          ? {
              wholesale: {
                price: wholesalePriceNum,
                compareAt: wholesaleCompareNum,
                ...(parsedWholesaleBands?.length ? { tierBands: parsedWholesaleBands } : {}),
              },
            }
          : {}),
      };

      let savedId = String(id || '');
      if (isEdit) {
        await adminSdk.updateProduct(savedId, payload);
      } else {
        const created = await adminSdk.createProduct(payload);
        savedId = String(created?.product?.id || created?.id || '');
      }

      if (savedId) {
        await adminSdk.setProductTags(savedId, selectedTagIds).catch(() => {});
        await adminSdk.setProductTrustBadges(savedId, trustBadgeIds).catch(() => {});
        if (optionGroups.length > 0) {
          await adminSdk.replaceProductOptions(savedId, optionGroups).catch(() => {});
        }
        if (variants.length > 0) {
          await adminSdk
            .replaceProductVariants(
              savedId,
              variants.map((v, idx) => ({
                ...(v.id ? { id: v.id } : {}),
                nameEn: v.nameEn,
                nameBn: v.nameEn,
                sku: v.sku || null,
                priceOverride: v.priceOverride.trim() ? Number(v.priceOverride) : null,
                stock: Math.max(0, Number(v.stock) || 0),
                attributes: v.attributes,
                isActive: true,
                sortOrder: idx,
              })),
            )
            .catch(() => {});
        }
      }
      return savedId;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      Alert.alert(
        isEdit ? 'Product Updated!' : 'Product Published!',
        'All details, media, pricing tiers, variants, tags & specs are now live on Blooming Buy!',
      );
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
  });

  const duplicateMut = useMutation({
    mutationFn: () => adminSdk.duplicateProduct(String(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      Alert.alert('Duplicated', 'A copy of this product has been created.');
      router.back();
    },
  });

  const selectedBrandName = brands.find((b) => String(b.id) === brandId)?.nameEn || 'Blooming Buy';
  const selectedCatName = categories.find((c) => String(c.id) === categoryId)?.nameEn || 'Uncategorized';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top', 'bottom']}>
      {/* Top Header */}
      <View style={[styles.topBar, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={palette.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.topTitle, { color: palette.textPrimary }]}>
            {isEdit ? 'Edit Product Studio' : 'New Product Wizard'}
          </Text>
          <Text style={{ fontSize: 11, color: palette.textSecondary }}>
            Step {step} of {STEPS.length} · {STEPS[step - 1].label}
          </Text>
        </View>
        <BadgePill label={status.toUpperCase()} tone={status === 'active' ? 'success' : 'gold'} />
      </View>

      {/* 8-Step Horizontal Progress Stepper (Web Parity!) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.stepperWrap, { borderBottomColor: palette.border, backgroundColor: palette.surface }]}
        contentContainerStyle={{ paddingHorizontal: 12, gap: 6, alignItems: 'center' }}
      >
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <Pressable
              key={s.id}
              onPress={() => setStep(s.id)}
              style={[
                styles.stepChip,
                {
                  backgroundColor: active ? palette.plumButton : done ? palette.goldTint : palette.canvas,
                  borderColor: active ? palette.plumButton : done ? palette.gold : palette.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFFFFF' : palette.plum }}>
                {s.id}. {s.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isEdit && detailQ.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.plum} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* ─── STEP 1: BASIC INFO & TAGS ─── */}
          {step === 1 && (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.secTitle, { color: palette.textPrimary }]}>1. Basic Info (English + বাংলা)</Text>
              <TextInput
                value={titleEn}
                onChangeText={setTitleEn}
                placeholder="Product Name (English) *"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
              />
              <TextInput
                value={titleBn}
                onChangeText={setTitleBn}
                placeholder="পণ্যের নাম (বাংলা)"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
              />

              <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 8 }]}>
                Product Search Tags (Select Existing or Create New)
              </Text>
              <View style={styles.twoCol}>
                <TextInput
                  value={newTagEn}
                  onChangeText={setNewTagEn}
                  placeholder="New tag (EN, e.g. serum)"
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
                />
                <TextInput
                  value={newTagBn}
                  onChangeText={setNewTagBn}
                  placeholder="বাংলা ট্যাগ"
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
                />
              </View>
              <LuxuryButton
                label="Create & Attach New Tag"
                variant="outline"
                loading={createTagMut.isPending}
                disabled={!newTagEn.trim()}
                onPress={() => createTagMut.mutate()}
                icon={<Plus size={15} color={palette.plum} />}
              />

              <Text style={[styles.subLabel, { color: palette.textSecondary }]}>
                Current Store Tags ({selectedTagIds.length} selected):
              </Text>
              <View style={styles.rowGap}>
                {allTags.map((tg) => {
                  const active = selectedTagIds.includes(tg.id);
                  return (
                    <Pressable
                      key={tg.id}
                      onPress={() =>
                        setSelectedTagIds((prev) => (active ? prev.filter((x) => x !== tg.id) : [...prev, tg.id]))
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
                        #{tg.nameEn} {active ? '✓' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* ─── STEP 2: MEDIA STUDIO (IMAGES / GIFs, VIDEOS, BANNERS + FULL REORDER & URL CONTROLS) ─── */}
          {step === 2 && (
            <>
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Product Photos &amp; GIFs ({images.length})</Text>
                  {uploadingMedia ? <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.plum }}>{uploadStatusText || 'Uploading…'}</Text> : null}
                </View>
                <Text style={{ fontSize: 11.5, color: palette.textSecondary }}>
                  First photo is the Primary Cover. Tap ← / → to reorder or Primary to set cover. Supports JPG, PNG, WebP &amp; GIF.
                </Text>
                {images.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
                    {images.map((url, idx) => (
                      <View key={`${url}-${idx}`} style={{ width: 108, gap: 4 }}>
                        <View style={styles.thumbWrap}>
                          <Image source={{ uri: url }} style={{ width: 108, height: 108, borderRadius: 12, backgroundColor: palette.surfaceMuted }} contentFit="cover" />
                          {idx === 0 ? (
                            <View style={styles.primaryBadge}>
                              <Star size={10} color="#FDE047" fill="#FDE047" />
                            </View>
                          ) : (
                            <Pressable
                              onPress={() => setImages((prev) => [url, ...prev.filter((_, i) => i !== idx)])}
                              style={styles.makePrimaryBtn}
                            >
                              <Text style={{ color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' }}>★ Primary</Text>
                            </Pressable>
                          )}
                          <Pressable
                            onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                            style={styles.removeImgBtn}
                          >
                            <X size={12} color="#FFFFFF" />
                          </Pressable>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
                          <Pressable
                            disabled={idx === 0}
                            onPress={() => setImages((p) => moveItem(p, idx, -1))}
                            style={[styles.unitChip, { flex: 1, alignItems: 'center', paddingVertical: 4, opacity: idx === 0 ? 0.35 : 1, backgroundColor: palette.surfaceMuted, borderColor: palette.border }]}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: palette.plum }}>←</Text>
                          </Pressable>
                          <Pressable
                            disabled={idx === images.length - 1}
                            onPress={() => setImages((p) => moveItem(p, idx, 1))}
                            style={[styles.unitChip, { flex: 1, alignItems: 'center', paddingVertical: 4, opacity: idx === images.length - 1 ? 0.35 : 1, backgroundColor: palette.surfaceMuted, borderColor: palette.border }]}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: palette.plum }}>→</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                )}
                <View style={styles.rowGap}>
                  <Pressable onPress={() => void pickAndUploadMedia('image', false)} disabled={uploadingMedia} style={[styles.uploadPill, { backgroundColor: palette.plumButton }]}>
                    <Upload size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                      {uploadingMedia ? (uploadStatusText || 'Uploading…') : 'Upload Photos / GIFs'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => void pickAndUploadMedia('image', true)} disabled={uploadingMedia} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                    <Camera size={15} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Camera</Text>
                  </Pressable>
                </View>
                <View style={styles.twoCol}>
                  <TextInput
                    value={imageUrlInput}
                    onChangeText={setImageUrlInput}
                    placeholder="Or paste direct image / GIF URL…"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
                  />
                  <Pressable onPress={() => addMediaUrl('image')} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Add</Text>
                  </Pressable>
                </View>
              </View>

              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Product Videos ({videos.length})</Text>
                {videos.map((v, i) => (
                  <View key={`${v}-${i}`} style={[styles.mediaRow, { borderColor: palette.border }]}>
                    <Film size={16} color={palette.plum} />
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, color: palette.textPrimary }}>{v}</Text>
                    <Pressable disabled={i === 0} onPress={() => setVideos((p) => moveItem(p, i, -1))} style={{ opacity: i === 0 ? 0.3 : 1 }}>
                      <Text style={{ fontWeight: '800', color: palette.plum, paddingHorizontal: 4 }}>↑</Text>
                    </Pressable>
                    <Pressable disabled={i === videos.length - 1} onPress={() => setVideos((p) => moveItem(p, i, 1))} style={{ opacity: i === videos.length - 1 ? 0.3 : 1 }}>
                      <Text style={{ fontWeight: '800', color: palette.plum, paddingHorizontal: 4 }}>↓</Text>
                    </Pressable>
                    <Pressable onPress={() => setVideos((p) => p.filter((_, idx) => idx !== i))}>
                      <Trash2 size={16} color="#B42318" />
                    </Pressable>
                  </View>
                ))}
                <Pressable onPress={() => void pickAndUploadMedia('video', false)} disabled={uploadingMedia} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                  <Film size={15} color={palette.plum} />
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                    {uploadingMedia ? (uploadStatusText || 'Uploading Video…') : 'Upload Product Video (MP4 / MOV)'}
                  </Text>
                </Pressable>
                <View style={styles.twoCol}>
                  <TextInput
                    value={videoUrlInput}
                    onChangeText={setVideoUrlInput}
                    placeholder="Or paste MP4 / Cloudinary video URL…"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
                  />
                  <Pressable onPress={() => addMediaUrl('video')} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Add</Text>
                  </Pressable>
                </View>
              </View>

              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Promotional Banners ({banners.length})</Text>
                {banners.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {banners.map((url, idx) => (
                      <View key={`${url}-${idx}`} style={{ gap: 4 }}>
                        <View style={{ position: 'relative' }}>
                          <Image source={{ uri: url }} style={{ width: 170, height: 80, borderRadius: 10, backgroundColor: palette.surfaceMuted }} contentFit="cover" />
                          <Pressable onPress={() => setBanners((p) => p.filter((_, i) => i !== idx))} style={styles.removeImgBtn}>
                            <X size={12} color="#FFFFFF" />
                          </Pressable>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          <Pressable disabled={idx === 0} onPress={() => setBanners((p) => moveItem(p, idx, -1))} style={[styles.unitChip, { flex: 1, alignItems: 'center', paddingVertical: 3, opacity: idx === 0 ? 0.35 : 1, backgroundColor: palette.surfaceMuted, borderColor: palette.border }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: palette.plum }}>←</Text>
                          </Pressable>
                          <Pressable disabled={idx === banners.length - 1} onPress={() => setBanners((p) => moveItem(p, idx, 1))} style={[styles.unitChip, { flex: 1, alignItems: 'center', paddingVertical: 3, opacity: idx === banners.length - 1 ? 0.35 : 1, backgroundColor: palette.surfaceMuted, borderColor: palette.border }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: palette.plum }}>→</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                )}
                <Pressable onPress={() => void pickAndUploadMedia('banner', false)} disabled={uploadingMedia} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                  <ImageIcon size={15} color={palette.plum} />
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>
                    {uploadingMedia ? (uploadStatusText || 'Uploading Banner…') : 'Upload Product Banner (Photo / GIF)'}
                  </Text>
                </Pressable>
                <View style={styles.twoCol}>
                  <TextInput
                    value={bannerUrlInput}
                    onChangeText={setBannerUrlInput}
                    placeholder="Or paste direct banner image / GIF URL…"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]}
                  />
                  <Pressable onPress={() => addMediaUrl('banner')} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Add</Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}

          {/* ─── STEP 3: PRICING (NON-TIERED & TIERED) ─── */}
          {step === 3 && (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Pricing Mode (Same as Web Wizard)</Text>
              <View style={styles.twoCol}>
                {(['non_tiered', 'tiered'] as const).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => setPricingMode(m)}
                    style={[
                      styles.modeBtn,
                      {
                        backgroundColor: pricingMode === m ? palette.plumButton : palette.surfaceMuted,
                        borderColor: pricingMode === m ? palette.plumButton : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: pricingMode === m ? '#FFFFFF' : palette.textPrimary, fontWeight: '800', fontSize: 12.5 }}>
                      {m === 'non_tiered' ? 'Non-Tiered (Fixed)' : 'Tiered (Volume Discounts)'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.subLabel, { color: palette.plum }]}>Retail Pricing (BDT ৳)</Text>
              <View style={styles.twoCol}>
                <TextInput value={retailPrice} onChangeText={setRetailPrice} keyboardType="decimal-pad" placeholder="Retail Price (৳) *" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                <TextInput value={compareAt} onChangeText={setCompareAt} keyboardType="decimal-pad" placeholder="Compare-At (৳)" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
              </View>
              <View style={styles.twoCol}>
                <TextInput value={costPrice} onChangeText={setCostPrice} keyboardType="decimal-pad" placeholder="Cost Price (৳) · P&L" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                <TextInput value={lowStockThreshold} onChangeText={setLowStockThreshold} keyboardType="number-pad" placeholder="Low Stock Alert" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
              </View>
              {costPrice.trim() !== '' && Number(retailPrice) > 0 && (
                <Text style={{ fontSize: 12, fontWeight: '800', color: Number(retailPrice) - Number(costPrice) >= 0 ? '#047857' : '#B91C1C' }}>
                  Per-Unit Profit: ৳{(Number(retailPrice) - Number(costPrice)).toLocaleString('en-BD')} ({Math.round(((Number(retailPrice) - Number(costPrice)) / Number(retailPrice)) * 1000) / 10}% margin)
                </Text>
              )}

              {pricingMode === 'tiered' && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.subLabel, { color: palette.textSecondary }]}>Retail Tier Bands</Text>
                  {retailBands.map((b, idx) => (
                    <View key={idx} style={styles.threeCol}>
                      <TextInput value={b.minQty} onChangeText={(v) => setRetailBands((p) => p.map((r, i) => (i === idx ? { ...r, minQty: v } : r)))} keyboardType="number-pad" placeholder="Min Qty" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <TextInput value={b.maxQty} onChangeText={(v) => setRetailBands((p) => p.map((r, i) => (i === idx ? { ...r, maxQty: v } : r)))} keyboardType="number-pad" placeholder="Max Qty" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <TextInput value={b.discountPct} onChangeText={(v) => setRetailBands((p) => p.map((r, i) => (i === idx ? { ...r, discountPct: v } : r)))} keyboardType="decimal-pad" placeholder="Disc %" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <Pressable onPress={() => setRetailBands((p) => p.filter((_, i) => i !== idx))} style={styles.delRowBtn}>
                        <Trash2 size={16} color="#B42318" />
                      </Pressable>
                    </View>
                  ))}
                  <Pressable onPress={() => setRetailBands((p) => [...p, { minQty: '', maxQty: '', discountPct: '' }])} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                    <Plus size={14} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Add Retail Tier</Text>
                  </Pressable>
                </View>
              )}

              <Text style={[styles.subLabel, { color: palette.plum, marginTop: 8 }]}>Wholesale Partner Pricing (Optional)</Text>
              <View style={styles.twoCol}>
                <TextInput value={wholesalePrice} onChangeText={setWholesalePrice} keyboardType="decimal-pad" placeholder="Wholesale Price (৳)" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                <TextInput value={wholesaleCompareAt} onChangeText={setWholesaleCompareAt} keyboardType="decimal-pad" placeholder="Wholesale Compare-At" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
              </View>

              {pricingMode === 'tiered' && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.subLabel, { color: palette.textSecondary }]}>Wholesale Tier Bands</Text>
                  {wholesaleBands.map((b, idx) => (
                    <View key={idx} style={styles.threeCol}>
                      <TextInput value={b.minQty} onChangeText={(v) => setWholesaleBands((p) => p.map((r, i) => (i === idx ? { ...r, minQty: v } : r)))} keyboardType="number-pad" placeholder="Min Qty" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <TextInput value={b.maxQty} onChangeText={(v) => setWholesaleBands((p) => p.map((r, i) => (i === idx ? { ...r, maxQty: v } : r)))} keyboardType="number-pad" placeholder="Max (opt)" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <TextInput value={b.discountPct} onChangeText={(v) => setWholesaleBands((p) => p.map((r, i) => (i === idx ? { ...r, discountPct: v } : r)))} keyboardType="decimal-pad" placeholder="Disc %" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                      <Pressable onPress={() => setWholesaleBands((p) => p.filter((_, i) => i !== idx))} style={styles.delRowBtn}>
                        <Trash2 size={16} color="#B42318" />
                      </Pressable>
                    </View>
                  ))}
                  <Pressable onPress={() => setWholesaleBands((p) => [...p, { minQty: '', maxQty: '', discountPct: '' }])} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                    <Plus size={14} color={palette.plum} />
                    <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Add Wholesale Tier</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* ─── STEP 4: INVENTORY, SKU AUTO-GEN, WEIGHT, CATEGORY (+CREATE) & BRAND (+CREATE) ─── */}
          {step === 4 && (
            <>
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Inventory, SKU & Shipping Weight</Text>
                <View style={styles.twoCol}>
                  <TextInput value={stock} onChangeText={setStock} keyboardType="number-pad" placeholder="Stock Count *" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                  <TextInput value={moq} onChangeText={setMoq} keyboardType="number-pad" placeholder="MOQ (Default 1)" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                </View>
                <View style={styles.twoCol}>
                  <TextInput value={sku} onChangeText={setSku} placeholder="Product SKU" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                  <Pressable onPress={() => setSku(generateSmartSku(titleEn))} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <RefreshCw size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Auto SKU</Text>
                  </Pressable>
                </View>
                <View style={styles.twoCol}>
                  <TextInput value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="Weight" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                  <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
                    {WEIGHT_UNITS.map((u) => (
                      <Pressable
                        key={u}
                        onPress={() => setWeightUnit(u)}
                        style={[
                          styles.unitChip,
                          { backgroundColor: weightUnit === u ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border },
                        ]}
                      >
                        <Text style={{ color: weightUnit === u ? '#FFFFFF' : palette.textPrimary, fontSize: 11.5, fontWeight: '700' }}>{u}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Category (Select or Create New)</Text>
                <View style={styles.twoCol}>
                  <TextInput value={newCatName} onChangeText={setNewCatName} placeholder="Create new category…" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                  <Pressable onPress={() => newCatName.trim() && createCatMut.mutate()} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <Plus size={16} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Create</Text>
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  {categories.map((c: any) => {
                    const active = categoryId === String(c.id);
                    return (
                      <Pressable key={c.id} onPress={() => setCategoryId(String(c.id))} style={[styles.chip, { backgroundColor: active ? palette.plumButton : palette.surfaceMuted, borderColor: active ? palette.plumButton : palette.border }]}>
                        <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>{c.nameEn || c.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 10 }]}>Brand (Select or Create New)</Text>
                <View style={styles.twoCol}>
                  <TextInput value={newBrandName} onChangeText={setNewBrandName} placeholder="Create new brand…" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                  <Pressable onPress={() => newBrandName.trim() && createBrandMut.mutate()} style={[styles.autoSkuBtn, { backgroundColor: palette.plumButton }]}>
                    <Plus size={16} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Create</Text>
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  {brands.map((b: any) => {
                    const active = brandId === String(b.id);
                    return (
                      <Pressable key={b.id} onPress={() => setBrandId(String(b.id))} style={[styles.chip, { backgroundColor: active ? palette.plumButton : palette.surfaceMuted, borderColor: active ? palette.plumButton : palette.border }]}>
                        <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>{b.nameEn || b.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          )}

          {/* ─── STEP 5: OPTIONS & VARIANTS MATRIX ─── */}
          {step === 5 && (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Options & Variants (Color, Size, Shade)</Text>
              <View style={styles.twoCol}>
                <TextInput value={newOptName} onChangeText={setNewOptName} placeholder="Option Name (e.g. Color, Size)" placeholderTextColor={palette.textMuted} style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                <Pressable onPress={() => setNewOptKind((k) => (k === 'text' ? 'color' : 'text'))} style={[styles.autoSkuBtn, { backgroundColor: palette.goldTint }]}>
                  <Text style={{ color: palette.plum, fontWeight: '800', fontSize: 12 }}>{newOptKind.toUpperCase()}</Text>
                </Pressable>
              </View>
              <TextInput
                value={newOptValuesText}
                onChangeText={setNewOptValuesText}
                placeholder="Values comma-separated (e.g. Ruby Red #9B111E, Rose Pink #E75480)"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
              />
              <View style={styles.twoCol}>
                <LuxuryButton label="Add Option Group" variant="outline" onPress={addOptionGroup} style={{ flex: 1 }} />
                <LuxuryButton label="Generate Variants" disabled={!optionGroups.length} onPress={generateVariantMatrix} style={{ flex: 1 }} />
              </View>

              {optionGroups.map((og, idx) => (
                <View key={idx} style={[styles.mediaRow, { borderColor: palette.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', color: palette.textPrimary }}>{og.nameEn} ({og.kind})</Text>
                    <Text style={{ fontSize: 12, color: palette.textSecondary }}>{og.values.map((v) => v.valueEn).join(', ')}</Text>
                  </View>
                  <Pressable onPress={() => setOptionGroups((p) => p.filter((_, i) => i !== idx))}>
                    <Trash2 size={16} color="#B42318" />
                  </Pressable>
                </View>
              ))}

              {variants.length > 0 && (
                <View style={{ gap: 8, marginTop: 8 }}>
                  <Text style={[styles.subLabel, { color: palette.plum }]}>Generated Variants ({variants.length})</Text>
                  {variants.map((v, idx) => (
                    <View key={idx} style={[styles.variantCard, { borderColor: palette.border }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontWeight: '800', color: palette.textPrimary }}>{v.nameEn}</Text>
                        <Pressable onPress={() => setVariants((p) => p.filter((_, i) => i !== idx))}>
                          <X size={15} color="#B42318" />
                        </Pressable>
                      </View>
                      <View style={styles.threeCol}>
                        <TextInput value={v.sku} onChangeText={(val) => setVariants((p) => p.map((r, i) => (i === idx ? { ...r, sku: val } : r)))} placeholder="SKU" style={[styles.input, { flex: 1.4, color: palette.textPrimary, borderColor: palette.border }]} />
                        <TextInput value={v.priceOverride} onChangeText={(val) => setVariants((p) => p.map((r, i) => (i === idx ? { ...r, priceOverride: val } : r)))} keyboardType="decimal-pad" placeholder="Price ৳" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                        <TextInput value={v.stock} onChangeText={(val) => setVariants((p) => p.map((r, i) => (i === idx ? { ...r, stock: val } : r)))} keyboardType="number-pad" placeholder="Stock" style={[styles.input, { flex: 0.8, color: palette.textPrimary, borderColor: palette.border }]} />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* ─── STEP 6: RICH DESCRIPTION (EN + BN + INLINE MEDIA), SEO, UNLIMITED ATTRIBUTES & SPECS ─── */}
          {step === 6 && (
            <>
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Professional Description (EN + বাংলা)</Text>
                <View style={styles.twoCol}>
                  {(['en', 'bn'] as const).map((lng) => (
                    <Pressable key={lng} onPress={() => setDescLang(lng)} style={[styles.modeBtn, { backgroundColor: descLang === lng ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border }]}>
                      <Text style={{ color: descLang === lng ? '#FFFFFF' : palette.textPrimary, fontWeight: '800', fontSize: 12 }}>
                        {lng === 'en' ? 'English Description' : 'বাংলা বিবরণ'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Media Position Selector for inline description uploads */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.textSecondary }}>Media Position:</Text>
                  {(['top', 'left', 'right', 'bottom'] as const).map((pos) => (
                    <Pressable
                      key={pos}
                      onPress={() => setDescMediaLayout(pos)}
                      style={[
                        styles.unitChip,
                        {
                          paddingVertical: 4,
                          backgroundColor: descMediaLayout === pos ? palette.plumButton : palette.surfaceMuted,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10.5, fontWeight: '800', color: descMediaLayout === pos ? '#FFFFFF' : palette.textPrimary }}>
                        {pos.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Rich Formatting Toolbar + Inline Photo/GIF/Video Upload */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <Pressable onPress={() => insertRichTag('<h3>', '</h3>', 'Heading')} style={[styles.toolBtn, { borderColor: palette.border }]}>
                    <Type size={14} color={palette.plum} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: palette.plum }}>H3</Text>
                  </Pressable>
                  <Pressable onPress={() => insertRichTag('<strong>', '</strong>', 'Bold text')} style={[styles.toolBtn, { borderColor: palette.border }]}>
                    <Bold size={14} color={palette.plum} />
                  </Pressable>
                  <Pressable onPress={() => insertRichTag('<em>', '</em>', 'Italic text')} style={[styles.toolBtn, { borderColor: palette.border }]}>
                    <Italic size={14} color={palette.plum} />
                  </Pressable>
                  <Pressable onPress={() => insertRichTag('<ul><li>', '</li></ul>', 'Bullet highlight')} style={[styles.toolBtn, { borderColor: palette.border }]}>
                    <List size={14} color={palette.plum} />
                  </Pressable>
                  <Pressable onPress={() => void pickAndUploadMedia('desc', false)} disabled={uploadingMedia} style={[styles.toolBtn, { backgroundColor: palette.goldTint, borderColor: palette.gold }]}>
                    <ImageIcon size={14} color={palette.plum} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: palette.plum }}>
                      {uploadingMedia ? (uploadStatusText || 'Uploading…') : `+ Photo/GIF/Video (${descMediaLayout})`}
                    </Text>
                  </Pressable>
                </ScrollView>

                <TextInput
                  value={descLang === 'en' ? descriptionEn : descriptionBn}
                  onChangeText={descLang === 'en' ? setDescriptionEn : setDescriptionBn}
                  multiline
                  placeholder={descLang === 'en' ? 'Write rich product story, usage & ingredients…' : 'পণ্যের বিস্তারিত বিবরণ ও ব্যবহারবিধি লিখুন…'}
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, styles.textArea, { color: palette.textPrimary, borderColor: palette.border }]}
                />

                <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 8 }]}>SEO Metadata</Text>
                <TextInput value={seoTitle} onChangeText={setSeoTitle} placeholder="SEO Title (Google Search headline)" placeholderTextColor={palette.textMuted} style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]} />
                <TextInput value={seoDescription} onChangeText={setSeoDescription} multiline placeholder="SEO Meta Description (155 chars)" placeholderTextColor={palette.textMuted} style={[styles.input, { minHeight: 68, textAlignVertical: 'top', paddingTop: 10, color: palette.textPrimary, borderColor: palette.border }]} />
              </View>

              {/* Unlimited Key Attributes */}
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Key Attributes (Unlimited)</Text>
                {keyAttributes.map((row, idx) => (
                  <View key={idx} style={styles.threeCol}>
                    <TextInput value={row.key} onChangeText={(v) => setKeyAttributes((p) => p.map((r, i) => (i === idx ? { ...r, key: v } : r)))} placeholder="Attribute (e.g. Skin Type)" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                    <TextInput value={row.value} onChangeText={(v) => setKeyAttributes((p) => p.map((r, i) => (i === idx ? { ...r, value: v } : r)))} placeholder="Value (e.g. All Skin)" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                    <Pressable onPress={() => setKeyAttributes((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : [{ key: '', value: '' }]))} style={styles.delRowBtn}>
                      <Trash2 size={16} color="#B42318" />
                    </Pressable>
                  </View>
                ))}
                <Pressable onPress={() => setKeyAttributes((p) => [...p, { key: '', value: '' }])} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                  <Plus size={14} color={palette.plum} />
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Add Key Attribute</Text>
                </Pressable>
              </View>

              {/* Unlimited Specifications */}
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Specifications (Unlimited)</Text>
                {specifications.map((row, idx) => (
                  <View key={idx} style={styles.threeCol}>
                    <TextInput value={row.key} onChangeText={(v) => setSpecifications((p) => p.map((r, i) => (i === idx ? { ...r, key: v } : r)))} placeholder="Spec (e.g. Origin)" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                    <TextInput value={row.value} onChangeText={(v) => setSpecifications((p) => p.map((r, i) => (i === idx ? { ...r, value: v } : r)))} placeholder="Value (e.g. South Korea)" style={[styles.input, { flex: 1, color: palette.textPrimary, borderColor: palette.border }]} />
                    <Pressable onPress={() => setSpecifications((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : [{ key: '', value: '' }]))} style={styles.delRowBtn}>
                      <Trash2 size={16} color="#B42318" />
                    </Pressable>
                  </View>
                ))}
                <Pressable onPress={() => setSpecifications((p) => [...p, { key: '', value: '' }])} style={[styles.uploadPill, { backgroundColor: palette.goldTint }]}>
                  <Plus size={14} color={palette.plum} />
                  <Text style={{ color: palette.plum, fontWeight: '700', fontSize: 12 }}>Add Specification</Text>
                </Pressable>
              </View>
            </>
          )}

          {/* ─── STEP 7: FINAL FLAGS, TRUST BADGES & COMPLIANCE ─── */}
          {step === 7 && (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Final Merchandising Flags</Text>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Publish as Active (Live on Storefront)</Text>
                <Switch value={status === 'active'} onValueChange={(v) => setStatus(v ? 'active' : 'draft')} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.textPrimary, fontWeight: '600' }}>Featured Collection</Text>
                <Switch value={isFeatured} onValueChange={setIsFeatured} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.textPrimary, fontWeight: '600' }}>Best Seller</Text>
                <Switch value={isBestSeller} onValueChange={setIsBestSeller} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.textPrimary, fontWeight: '600' }}>Best Rated</Text>
                <Switch value={isBestRated} onValueChange={setIsBestRated} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>

              {badges.length > 0 && (
                <>
                  <Text style={[styles.secTitle, { color: palette.textPrimary, marginTop: 8 }]}>Link Trust Badges</Text>
                  <View style={styles.rowGap}>
                    {badges.map((tb: any) => {
                      const bid = String(tb.id);
                      const active = trustBadgeIds.includes(bid);
                      return (
                        <Pressable
                          key={bid}
                          onPress={() => setTrustBadgeIds((p) => (active ? p.filter((x) => x !== bid) : [...p, bid]))}
                          style={[styles.chip, { backgroundColor: active ? palette.plumButton : palette.surfaceMuted, borderColor: palette.border }]}
                        >
                          <ShieldCheck size={13} color={active ? '#FFFFFF' : palette.plum} />
                          <Text style={{ color: active ? '#FFFFFF' : palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                            {tb.nameEn || tb.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              <Pressable onPress={() => setComplianceTicked((v) => !v)} style={styles.complianceRow}>
                {complianceTicked ? <CheckSquare size={22} color={palette.plum} /> : <Square size={22} color={palette.textMuted} />}
                <Text style={{ flex: 1, fontSize: 12.5, color: palette.textPrimary, lineHeight: 18 }}>
                  I confirm this product complies with Blooming Buy authenticity, safety, pricing, and Bangladesh e-commerce policies.
                </Text>
              </Pressable>
            </View>
          )}

          {/* ─── STEP 8: LIVE STOREFRONT PREVIEW & PUBLISH ─── */}
          {step === 8 && (
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.secTitle, { color: palette.textPrimary }]}>Live Storefront Preview</Text>
              {images[0] ? (
                <Image source={{ uri: images[0] }} style={{ width: '100%', height: 220, borderRadius: 14 }} contentFit="cover" />
              ) : (
                <View style={{ width: '100%', height: 140, borderRadius: 14, backgroundColor: palette.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: palette.textMuted }}>No primary photo uploaded yet</Text>
                </View>
              )}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309', textTransform: 'uppercase' }}>
                {selectedBrandName} · {selectedCatName}
              </Text>
              <Text style={{ fontSize: 18, fontWeight: '800', color: palette.textPrimary }}>
                {titleEn || 'Untitled Product'}
              </Text>
              {titleBn ? <Text style={{ fontSize: 14, color: palette.textSecondary }}>{titleBn}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: palette.plum }}>
                  {formatBdt(Number(retailPrice || 0), 'en')}
                </Text>
                {compareAt ? (
                  <Text style={{ fontSize: 14, color: palette.textMuted, textDecorationLine: 'line-through' }}>
                    {formatBdt(Number(compareAt), 'en')}
                  </Text>
                ) : null}
                <BadgePill label={pricingMode === 'tiered' ? 'TIERED' : 'FIXED'} tone="gold" />
              </View>
              <Text style={{ fontSize: 12, color: palette.textSecondary }}>
                Stock: {stock} · MOQ: {moq} · SKU: {sku || 'Auto-Generated'} · Weight: {weight}{weightUnit}
              </Text>
              <Text style={{ fontSize: 12, color: palette.textSecondary }}>
                Media: {images.length} Photos · {videos.length} Videos · {banners.length} Banners · {variants.length} Variants · {selectedTagIds.length} Tags · {Object.keys(kvToObj(keyAttributes)).length} Attributes · {Object.keys(kvToObj(specifications)).length} Specs
              </Text>

              <LuxuryButton
                label={isEdit ? 'Save All Changes to Live Store' : 'Confirm & Publish Product Live'}
                loading={saveMut.isPending}
                onPress={() => saveMut.mutate()}
                icon={<Check size={17} color="#FFFFFF" />}
              />

              {isEdit && (
                <View style={styles.twoCol}>
                  <LuxuryButton
                    label="Duplicate"
                    variant="outline"
                    loading={duplicateMut.isPending}
                    onPress={() => duplicateMut.mutate()}
                    icon={<Copy size={15} color={palette.plum} />}
                    style={{ flex: 1 }}
                  />
                  <LuxuryButton
                    label="Delete"
                    variant="outline"
                    loading={deleteMut.isPending}
                    onPress={() =>
                      Alert.alert('Delete Product', 'Remove this product permanently?', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => deleteMut.mutate() },
                      ])
                    }
                    icon={<Trash2 size={15} color="#B42318" />}
                    style={{ flex: 1, borderColor: '#B42318' }}
                  />
                </View>
              )}
            </View>
          )}

          {/* Wizard Prev / Next Navigation Footer */}
          <View style={styles.twoCol}>
            {step > 1 ? (
              <LuxuryButton
                label="Previous"
                variant="outline"
                onPress={() => setStep((s) => Math.max(1, s - 1))}
                icon={<ArrowLeft size={16} color={palette.plum} />}
                style={{ flex: 1 }}
              />
            ) : null}
            {step < STEPS.length ? (
              <LuxuryButton
                label={`Next: ${STEPS[step].label}`}
                onPress={() => setStep((s) => Math.min(STEPS.length, s + 1))}
                icon={<ArrowRight size={16} color="#FFFFFF" />}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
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
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  stepperWrap: { maxHeight: 50, borderBottomWidth: 1 },
  stepChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  scroll: { padding: 14, gap: 14, paddingBottom: 42 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  secTitle: { fontSize: 15, fontWeight: '800' },
  subLabel: { fontSize: 12, fontWeight: '700' },
  input: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13.5 },
  textArea: { minHeight: 130, textAlignVertical: 'top', paddingTop: 10 },
  twoCol: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  threeCol: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumbWrap: { position: 'relative' },
  thumb: { width: 84, height: 84, borderRadius: 12 },
  primaryBadge: { position: 'absolute', bottom: 4, left: 4, backgroundColor: '#4B004B', padding: 4, borderRadius: 8 },
  makePrimaryBtn: { position: 'absolute', bottom: 4, left: 4, backgroundColor: 'rgba(75,0,75,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  removeImgBtn: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' },
  uploadPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, alignSelf: 'flex-start' },
  mediaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1 },
  modeBtn: { flex: 1, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  autoSkuBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 44, borderRadius: 10 },
  unitChip: { paddingHorizontal: 8, paddingVertical: 10, borderRadius: 8, borderWidth: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  delRowBtn: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
  variantCard: { padding: 10, borderRadius: 10, borderWidth: 1, gap: 6 },
  toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  complianceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 8 },
});
