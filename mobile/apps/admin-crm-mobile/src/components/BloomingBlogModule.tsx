import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Code,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  List,
  Package,
  Pin,
  Plus,
  Quote,
  Trash2,
  Type,
  Upload,
  X,
  Youtube,
} from 'lucide-react-native';
import { BadgePill, LuxuryButton } from '@bloomingbuy/design-system';
import { formatBdt, normalizeMediaUrl } from '@bloomingbuy/shared-core';
import { adminSdk, uploadAdminMediaFile } from '../lib/api';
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
  type AdminPalette,
} from './AdminPrimitives';

type MediaLayout = 'left' | 'right' | 'top' | 'bottom';
type MediaWidth = 35 | 48 | 65 | 100;

interface BlogBlock {
  id: string;
  kind: 'paragraph' | 'heading' | 'quote' | 'list' | 'image' | 'video' | 'youtube';
  text?: string;
  src?: string;
  publicId?: string;
  youtubeId?: string;
  caption?: string;
  alt?: string;
  layout?: MediaLayout;
  width?: MediaWidth;
}

const GROUP_COLORS = ['#4B004B', '#830283', '#C2185B', '#9A742A', '#059669', '#2563EB', '#EA580C'] as const;

function uid() {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unescapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function extractYouTubeId(raw: string): string | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  const m =
    input.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|v\/|watch\?.*?v=))([A-Za-z0-9_-]{11})/) ||
    null;
  return m ? m[1] : null;
}

function deriveCloudinaryPoster(url: string): string {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) return '';
  return url
    .replace('/video/upload/', '/video/upload/so_1,f_jpg,q_auto/')
    .replace(/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i, '.jpg$2');
}

/**
 * Serialize mobile visual blocks into the EXACT HTML produced by Web Tiptap `BlogMediaExtension.js`
 * so Storefront renders mobile-authored posts identically (including Left / Right / Top / Bottom media wrapping!).
 */
function serializeBlocksToHtml(blocks: BlogBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'heading') {
      const txt = (b.text || '').trim();
      if (txt) parts.push(`<h2>${escapeHtml(txt)}</h2>`);
    } else if (b.kind === 'paragraph') {
      const txt = (b.text || '').trim();
      if (txt) {
        for (const para of txt.split(/\n{2,}/)) {
          const clean = para.trim();
          if (clean) parts.push(`<p>${escapeHtml(clean).replace(/\n/g, '<br>')}</p>`);
        }
      }
    } else if (b.kind === 'quote') {
      const txt = (b.text || '').trim();
      if (txt) parts.push(`<blockquote><p>${escapeHtml(txt).replace(/\n/g, '<br>')}</p></blockquote>`);
    } else if (b.kind === 'list') {
      const items = (b.text || '')
        .split('\n')
        .map((s) => s.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
      if (items.length) {
        parts.push(`<ul>${items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`);
      }
    } else if (b.kind === 'image' || b.kind === 'video' || b.kind === 'youtube') {
      const layout: MediaLayout = b.layout || 'top';
      const defaultW: MediaWidth = layout === 'left' || layout === 'right' ? 48 : 100;
      const width = b.width || defaultW;
      const caption = (b.caption || '').trim();
      const alt = (b.alt || caption || 'Blooming Blog media').trim();
      const src = (b.src || '').trim();
      const ytId = b.kind === 'youtube' ? b.youtubeId || extractYouTubeId(src) || '' : '';
      const poster = b.kind === 'video' ? deriveCloudinaryPoster(src) : '';

      const attrs = [
        `class="bb-media bb-media--${layout} bb-media--${b.kind}"`,
        `style="width: ${width}%"`,
        `data-bb-media="1"`,
        `data-media-type="${b.kind}"`,
        `data-layout="${layout}"`,
        `data-width="${width}"`,
        b.publicId ? `data-public-id="${escapeHtml(b.publicId)}"` : '',
        ytId ? `data-youtube-id="${escapeHtml(ytId)}"` : '',
        src ? `data-src="${escapeHtml(src)}"` : '',
        poster ? `data-poster="${escapeHtml(poster)}"` : '',
      ]
        .filter(Boolean)
        .join(' ');

      let inner = '';
      if (b.kind === 'youtube' && ytId) {
        const embedUrl = `https://www.youtube-nocookie.com/embed/${ytId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`;
        inner = `<div class="bb-media-yt-wrap" data-youtube-id="${escapeHtml(ytId)}"><iframe src="${embedUrl}" title="${escapeHtml(caption || 'YouTube video player')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen="allowfullscreen" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" class="bb-media-yt-iframe" data-bb-yt-embed="1" data-youtube-id="${escapeHtml(ytId)}"></iframe></div>`;
      } else if (b.kind === 'video' && src) {
        inner = `<div class="bb-media-video-wrap" data-bb-video-wrap="1"><video src="${escapeHtml(src)}"${poster ? ` poster="${escapeHtml(poster)}"` : ''} controls="controls" playsinline="playsinline" preload="metadata" data-bb-autoplay="1" class="bb-media-video"></video></div>`;
      } else if (src) {
        inner = `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" class="bb-media-img" />`;
      }

      if (inner) {
        const capHtml = caption ? `<figcaption class="bb-media-caption">${escapeHtml(caption)}</figcaption>` : '';
        parts.push(`<figure ${attrs}>${inner}${capHtml}</figure>`);
      }
    }
  }
  return parts.join('\n');
}

/**
 * Parse existing blog HTML (authored on Web or Mobile) into editable visual blocks.
 */
function parseHtmlToBlocks(htmlRaw: string): BlogBlock[] {
  const html = String(htmlRaw || '').trim();
  if (!html) return [{ id: uid(), kind: 'paragraph', text: '' }];

  const tokenRe =
    /(<figure\b[^>]*>[\s\S]*?<\/figure>|<h[1-4]\b[^>]*>[\s\S]*?<\/h[1-4]>|<blockquote\b[^>]*>[\s\S]*?<\/blockquote>|<ul\b[^>]*>[\s\S]*?<\/ul>|<ol\b[^>]*>[\s\S]*?<\/ol>|<p\b[^>]*>[\s\S]*?<\/p>|<img\b[^>]*\/?>|<video\b[^>]*>[\s\S]*?<\/video>)/gi;

  const blocks: BlogBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html)) !== null) {
    const chunk = match[0];
    const lower = chunk.toLowerCase();

    if (lower.startsWith('<figure')) {
      const mType = chunk.match(/data-media-type="([^"]+)"/i)?.[1] ||
        (lower.includes('<iframe') ? 'youtube' : lower.includes('<video') ? 'video' : 'image');
      const layoutRaw = chunk.match(/data-layout="([^"]+)"/i)?.[1] || 'top';
      const layout: MediaLayout = (['left', 'right', 'top', 'bottom'].includes(layoutRaw) ? layoutRaw : 'top') as MediaLayout;
      const widthNum = Number(chunk.match(/data-width="(\d+)"/i)?.[1] || (layout === 'left' || layout === 'right' ? 48 : 100));
      const width: MediaWidth = widthNum <= 40 ? 35 : widthNum <= 55 ? 48 : widthNum <= 80 ? 65 : 100;
      const src = unescapeHtml(
        chunk.match(/data-src="([^"]+)"/i)?.[1] ||
          chunk.match(/<img[^>]+src="([^"]+)"/i)?.[1] ||
          chunk.match(/<video[^>]+src="([^"]+)"/i)?.[1] ||
          chunk.match(/<iframe[^>]+src="([^"]+)"/i)?.[1] ||
          '',
      );
      const ytId = chunk.match(/data-youtube-id="([^"]+)"/i)?.[1] || extractYouTubeId(src) || '';
      const caption = unescapeHtml(chunk.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]?.replace(/<[^>]+>/g, '') || '').trim();
      const alt = unescapeHtml(chunk.match(/<img[^>]+alt="([^"]+)"/i)?.[1] || '').trim();
      const publicId = chunk.match(/data-public-id="([^"]+)"/i)?.[1] || undefined;

      blocks.push({
        id: uid(),
        kind: mType === 'youtube' ? 'youtube' : mType === 'video' ? 'video' : 'image',
        src,
        youtubeId: ytId || undefined,
        publicId,
        caption,
        alt,
        layout,
        width,
      });
    } else if (/^<h[1-4]/i.test(chunk)) {
      const txt = unescapeHtml(chunk.replace(/<[^>]+>/g, '')).trim();
      if (txt) blocks.push({ id: uid(), kind: 'heading', text: txt });
    } else if (lower.startsWith('<blockquote')) {
      const txt = unescapeHtml(chunk.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
      if (txt) blocks.push({ id: uid(), kind: 'quote', text: txt });
    } else if (lower.startsWith('<ul') || lower.startsWith('<ol')) {
      const lis = [...chunk.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
        .map((m) => unescapeHtml(m[1].replace(/<[^>]+>/g, '')).trim())
        .filter(Boolean);
      if (lis.length) blocks.push({ id: uid(), kind: 'list', text: lis.join('\n') });
    } else if (lower.startsWith('<img')) {
      const src = unescapeHtml(chunk.match(/src="([^"]+)"/i)?.[1] || '');
      if (src) blocks.push({ id: uid(), kind: 'image', src, layout: 'top', width: 100 });
    } else if (lower.startsWith('<video')) {
      const src = unescapeHtml(chunk.match(/src="([^"]+)"/i)?.[1] || '');
      if (src) blocks.push({ id: uid(), kind: 'video', src, layout: 'top', width: 100 });
    } else if (lower.startsWith('<p')) {
      // Check if paragraph wraps a bare img/video
      const innerImg = chunk.match(/<img[^>]+src="([^"]+)"/i)?.[1];
      const txt = unescapeHtml(chunk.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
      if (innerImg) blocks.push({ id: uid(), kind: 'image', src: unescapeHtml(innerImg), layout: 'top', width: 100 });
      if (txt) blocks.push({ id: uid(), kind: 'paragraph', text: txt });
    }
  }

  if (blocks.length === 0) {
    const plain = unescapeHtml(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
    return [{ id: uid(), kind: 'paragraph', text: plain }];
  }
  return blocks;
}

export function BloomingBlogModule({ palette }: { palette: AdminPalette }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'posts' | 'groups' | 'comments'>('posts');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived' | 'pinned'>('all');

  // Post Editor Modal State (Full Web Parity)
  const [postModal, setPostModal] = useState(false);
  const [loadingPostDetail, setLoadingPostDetail] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'en' | 'bn' | 'preview'>('en');
  const [rawHtmlMode, setRawHtmlMode] = useState(false);

  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [slug, setSlug] = useState('');
  const [excerptEn, setExcerptEn] = useState('');
  const [excerptBn, setExcerptBn] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverPasteUrl, setCoverPasteUrl] = useState('');
  const [showCoverInPost, setShowCoverInPost] = useState(true);
  const [postStatus, setPostStatus] = useState<'draft' | 'published' | 'archived'>('published');
  const [isPinned, setIsPinned] = useState(false);
  const [showSlideshow, setShowSlideshow] = useState(true);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  const [blocksEn, setBlocksEn] = useState<BlogBlock[]>([{ id: uid(), kind: 'paragraph', text: '' }]);
  const [blocksBn, setBlocksBn] = useState<BlogBlock[]>([{ id: uid(), kind: 'paragraph', text: '' }]);
  const [rawHtmlEn, setRawHtmlEn] = useState('');
  const [rawHtmlBn, setRawHtmlBn] = useState('');

  // Quick media insert states
  const [insertLayout, setInsertLayout] = useState<MediaLayout>('top');
  const [insertWidth, setInsertWidth] = useState<MediaWidth>(100);
  const [youtubeUrlDraft, setYoutubeUrlDraft] = useState('');
  const [mediaUrlDraft, setMediaUrlDraft] = useState('');
  const [uploadingLabel, setUploadingLabel] = useState('');

  // Linked Groups & Linked Products
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [quickGroupEn, setQuickGroupEn] = useState('');

  // Group / Library Manager Modal State
  const [groupModal, setGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<any>(null);
  const [groupNameEn, setGroupNameEn] = useState('');
  const [groupNameBn, setGroupNameBn] = useState('');
  const [groupDescEn, setGroupDescEn] = useState('');
  const [groupColor, setGroupColor] = useState<string>('#4B004B');
  const [groupActive, setGroupActive] = useState(true);
  const [groupShowOnBlog, setGroupShowOnBlog] = useState(true);

  // Assign Posts to Group Modal
  const [assignGroup, setAssignGroup] = useState<any>(null);
  const [assignPostIds, setAssignPostIds] = useState<string[]>([]);

  // Comments reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const postsQ = useQuery({ queryKey: ['admin-blog-posts'], queryFn: () => adminSdk.blogPosts({ limit: 100 }) });
  const groupsQ = useQuery({ queryKey: ['admin-blog-groups'], queryFn: () => adminSdk.blogGroups() });
  const commentsQ = useQuery({ queryKey: ['admin-blog-comments'], queryFn: () => adminSdk.blogComments({ limit: 60 }) });
  const productsQ = useQuery({
    queryKey: ['admin-blog-product-picker'],
    queryFn: () => adminSdk.products({ limit: 150 }),
    enabled: postModal,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin-blog-posts'] });
    void qc.invalidateQueries({ queryKey: ['admin-blog-groups'] });
    void qc.invalidateQueries({ queryKey: ['admin-blog-comments'] });
  };

  const posts: any[] = postsQ.data?.posts || (Array.isArray(postsQ.data) ? postsQ.data : []);
  const groups: any[] = groupsQ.data?.groups || (Array.isArray(groupsQ.data) ? groupsQ.data : []);
  const comments: any[] = commentsQ.data?.comments || (Array.isArray(commentsQ.data) ? commentsQ.data : []);
  const allProducts: any[] = productsQ.data?.products || (Array.isArray(productsQ.data) ? productsQ.data : []);

  const currentBlocks = editorTab === 'bn' ? blocksBn : blocksEn;
  const setCurrentBlocks = editorTab === 'bn' ? setBlocksBn : setBlocksEn;

  const toggleRawHtmlMode = () => {
    if (!rawHtmlMode) {
      setRawHtmlEn(serializeBlocksToHtml(blocksEn));
      setRawHtmlBn(serializeBlocksToHtml(blocksBn));
      setRawHtmlMode(true);
    } else {
      setBlocksEn(parseHtmlToBlocks(rawHtmlEn));
      setBlocksBn(parseHtmlToBlocks(rawHtmlBn));
      setRawHtmlMode(false);
    }
  };

  const updateBlock = (blockId: string, patch: Partial<BlogBlock>) => {
    setCurrentBlocks((prev) => prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    setCurrentBlocks((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const deleteBlock = (blockId: string) => {
    setCurrentBlocks((prev) => {
      const next = prev.filter((b) => b.id !== blockId);
      return next.length ? next : [{ id: uid(), kind: 'paragraph', text: '' }];
    });
  };

  const addTextBlock = (kind: 'paragraph' | 'heading' | 'quote' | 'list') => {
    setCurrentBlocks((prev) => [...prev, { id: uid(), kind, text: '' }]);
  };

  const uploadCoverImage = async (fromCamera = false) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Allow gallery/camera access to upload cover photo.');
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.92 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingLabel('Uploading cover…');
      const asset = res.assets[0];
      const up = await uploadAdminMediaFile(asset.uri, {
        folder: 'blog/covers',
        mimeType: asset.mimeType || undefined,
        fileName: asset.fileName || undefined,
      });
      if (up.url) setCoverUrl(up.url);
    } catch (e: any) {
      Alert.alert('Cover Upload Failed', e?.message || 'Could not upload cover image');
    } finally {
      setUploadingLabel('');
    }
  };

  const uploadInlineMedia = async (kind: 'image' | 'video', fromCamera = false) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Allow gallery/camera access to upload media.');
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.92 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: kind === 'video' ? ['videos'] : ['images'],
            allowsMultipleSelection: kind === 'image',
            quality: 1,
          });
      if (res.canceled || !res.assets?.length) return;

      const assets = res.assets;
      const defaultW: MediaWidth = insertLayout === 'left' || insertLayout === 'right' ? 48 : insertWidth;
      const newBlocks: BlogBlock[] = [];
      for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        setUploadingLabel(`Uploading ${i + 1}/${assets.length}…`);
        const isVid = kind === 'video' || asset.type === 'video';
        const up = await uploadAdminMediaFile(asset.uri, {
          folder: isVid ? 'blog/videos' : 'blog/images',
          mimeType: asset.mimeType || undefined,
          fileName: asset.fileName || undefined,
          isVideo: isVid,
        });
        if (up.url) {
          newBlocks.push({
            id: uid(),
            kind: up.resourceType === 'video' ? 'video' : 'image',
            src: up.url,
            publicId: up.publicId,
            layout: insertLayout,
            width: defaultW,
            caption: '',
            alt: titleEn || 'Blooming Blog media',
          });
        }
      }
      if (newBlocks.length) {
        if (rawHtmlMode) {
          const html = serializeBlocksToHtml(newBlocks);
          if (editorTab === 'bn') setRawHtmlBn((prev) => `${prev}\n${html}`);
          else setRawHtmlEn((prev) => `${prev}\n${html}`);
        } else {
          setCurrentBlocks((prev) => [...prev, ...newBlocks]);
        }
      }
    } catch (e: any) {
      Alert.alert('Media Upload Failed', e?.message || 'Could not upload media');
    } finally {
      setUploadingLabel('');
    }
  };

  const addYouTubeBlock = () => {
    const ytId = extractYouTubeId(youtubeUrlDraft);
    if (!ytId) {
      Alert.alert('Invalid YouTube URL', 'Paste a valid YouTube, Shorts, or youtu.be link.');
      return;
    }
    const defaultW: MediaWidth = insertLayout === 'left' || insertLayout === 'right' ? 48 : insertWidth;
    const block: BlogBlock = {
      id: uid(),
      kind: 'youtube',
      src: youtubeUrlDraft.trim(),
      youtubeId: ytId,
      layout: insertLayout,
      width: defaultW,
      caption: '',
    };
    if (rawHtmlMode) {
      const html = serializeBlocksToHtml([block]);
      if (editorTab === 'bn') setRawHtmlBn((p) => `${p}\n${html}`);
      else setRawHtmlEn((p) => `${p}\n${html}`);
    } else {
      setCurrentBlocks((prev) => [...prev, block]);
    }
    setYoutubeUrlDraft('');
  };

  const addDirectMediaUrlBlock = () => {
    const url = mediaUrlDraft.trim();
    if (!/^https?:\/\//i.test(url)) {
      Alert.alert('Invalid URL', 'Enter a valid https:// image, GIF, or MP4 video URL.');
      return;
    }
    const isVid = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
    const defaultW: MediaWidth = insertLayout === 'left' || insertLayout === 'right' ? 48 : insertWidth;
    const block: BlogBlock = {
      id: uid(),
      kind: isVid ? 'video' : 'image',
      src: url,
      layout: insertLayout,
      width: defaultW,
      caption: '',
    };
    if (rawHtmlMode) {
      const html = serializeBlocksToHtml([block]);
      if (editorTab === 'bn') setRawHtmlBn((p) => `${p}\n${html}`);
      else setRawHtmlEn((p) => `${p}\n${html}`);
    } else {
      setCurrentBlocks((prev) => [...prev, block]);
    }
    setMediaUrlDraft('');
  };

  const openPostEditor = async (postSummary?: any) => {
    setEditorTab('en');
    setRawHtmlMode(false);
    setYoutubeUrlDraft('');
    setMediaUrlDraft('');
    setCoverPasteUrl('');
    setProductSearch('');

    if (!postSummary) {
      setEditingPostId(null);
      setTitleEn('');
      setTitleBn('');
      setSlug('');
      setExcerptEn('');
      setExcerptBn('');
      setCoverUrl('');
      setShowCoverInPost(true);
      setPostStatus('published');
      setIsPinned(false);
      setShowSlideshow(true);
      setCommentsEnabled(true);
      setSeoTitle('');
      setSeoDescription('');
      setBlocksEn([{ id: uid(), kind: 'paragraph', text: '' }]);
      setBlocksBn([{ id: uid(), kind: 'paragraph', text: '' }]);
      setRawHtmlEn('');
      setRawHtmlBn('');
      setSelectedGroupIds([]);
      setSelectedProductIds([]);
      setPostModal(true);
      return;
    }

    setEditingPostId(String(postSummary.id));
    setPostModal(true);
    setLoadingPostDetail(true);
    try {
      const res = await adminSdk.blogPostDetail(String(postSummary.id));
      const p = res?.post || postSummary;
      setTitleEn(String(p.titleEn || ''));
      setTitleBn(String(p.titleBn || ''));
      setSlug(String(p.slug || ''));
      setExcerptEn(String(p.excerptEn || ''));
      setExcerptBn(String(p.excerptBn || ''));
      setCoverUrl(p.coverImageUrl ? normalizeMediaUrl(String(p.coverImageUrl)) : '');
      setShowCoverInPost(p.showCoverInPost !== false);
      setPostStatus(p.status === 'draft' ? 'draft' : p.status === 'archived' ? 'archived' : 'published');
      setIsPinned(Boolean(p.isPinned));
      setShowSlideshow(p.showInSlideshow !== false);
      setCommentsEnabled(p.commentsEnabled !== false);
      setSeoTitle(String(p.seoTitle || ''));
      setSeoDescription(String(p.seoDescription || ''));

      const htmlEn = String(p.contentHtmlEn || '');
      const htmlBn = String(p.contentHtmlBn || '');
      setRawHtmlEn(htmlEn);
      setRawHtmlBn(htmlBn);
      setBlocksEn(parseHtmlToBlocks(htmlEn));
      setBlocksBn(parseHtmlToBlocks(htmlBn));

      const gIds: string[] = Array.isArray(p.groupIds)
        ? p.groupIds.map(String)
        : Array.isArray(p.groups)
          ? p.groups.map((g: any) => String(g.id || g.groupId))
          : [];
      const pIds: string[] = Array.isArray(p.productIds)
        ? p.productIds.map(String)
        : Array.isArray(p.products)
          ? p.products.map((pr: any) => String(pr.id || pr.productId))
          : [];
      setSelectedGroupIds(gIds);
      setSelectedProductIds(pIds);
    } catch (e: any) {
      Alert.alert('Load Error', e?.response?.data?.error || e?.message || 'Could not load full blog post');
    } finally {
      setLoadingPostDetail(false);
    }
  };

  const savePostMut = useMutation({
    mutationFn: () => {
      const finalHtmlEn = rawHtmlMode ? rawHtmlEn.trim() : serializeBlocksToHtml(blocksEn);
      const finalHtmlBn = rawHtmlMode ? rawHtmlBn.trim() : serializeBlocksToHtml(blocksBn);
      if (!titleEn.trim() && !titleBn.trim()) {
        throw new Error('Enter at least an English or Bangla post title.');
      }
      const payload: Record<string, unknown> = {
        titleEn: (titleEn.trim() || titleBn.trim()),
        titleBn: titleBn.trim() || undefined,
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        coverImageUrl: coverUrl.trim() || null,
        showCoverInPost,
        excerptEn: excerptEn.trim() || undefined,
        excerptBn: excerptBn.trim() || undefined,
        contentHtmlEn: finalHtmlEn || undefined,
        contentHtmlBn: finalHtmlBn || undefined,
        status: postStatus,
        isPinned,
        showInSlideshow: showSlideshow,
        commentsEnabled,
        groupIds: selectedGroupIds,
        productIds: selectedProductIds,
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined,
      };
      return editingPostId
        ? adminSdk.updateBlogPost(editingPostId, payload)
        : adminSdk.createBlogPost(payload);
    },
    onSuccess: () => {
      setPostModal(false);
      setEditingPostId(null);
      invalidate();
      Alert.alert('Saved!', 'Blooming Blog post synced live to Storefront & connected product pages.');
    },
    onError: (e: any) => Alert.alert('Save Failed', e?.response?.data?.error || e?.message),
  });

  const quickCreateGroupMut = useMutation({
    mutationFn: () =>
      adminSdk.createBlogGroup({
        nameEn: quickGroupEn.trim(),
        nameBn: quickGroupEn.trim(),
        color: '#4B004B',
        active: true,
        showOnBlog: true,
      }),
    onSuccess: (res: any) => {
      const gid = String(res?.group?.id || '');
      if (gid) setSelectedGroupIds((prev) => [...new Set([...prev, gid])]);
      setQuickGroupEn('');
      invalidate();
    },
    onError: (e: any) => Alert.alert('Group Error', e?.response?.data?.error || e?.message),
  });

  const saveGroupMut = useMutation({
    mutationFn: () => {
      const payload = {
        nameEn: groupNameEn.trim(),
        nameBn: groupNameBn.trim() || groupNameEn.trim(),
        descriptionEn: groupDescEn.trim() || undefined,
        color: groupColor,
        active: groupActive,
        showOnBlog: groupShowOnBlog,
      };
      return editingGroup
        ? adminSdk.updateBlogGroup(String(editingGroup.id), payload)
        : adminSdk.createBlogGroup(payload);
    },
    onSuccess: () => {
      setGroupModal(false);
      setEditingGroup(null);
      invalidate();
    },
    onError: (e: any) => Alert.alert('Group Error', e?.response?.data?.error || e?.message),
  });

  const saveGroupPostsMut = useMutation({
    mutationFn: () => adminSdk.setBlogGroupPosts(String(assignGroup.id), assignPostIds),
    onSuccess: () => {
      setAssignGroup(null);
      invalidate();
      Alert.alert('Updated', 'Library posts updated.');
    },
    onError: (e: any) => Alert.alert('Error', e?.response?.data?.error || e?.message),
  });

  const openGroupEditor = (g?: any) => {
    setEditingGroup(g || null);
    setGroupNameEn(g?.nameEn || g?.name || '');
    setGroupNameBn(g?.nameBn || '');
    setGroupDescEn(g?.descriptionEn || '');
    setGroupColor(g?.color || '#4B004B');
    setGroupActive(g?.active !== false);
    setGroupShowOnBlog(g?.showOnBlog !== false);
    setGroupModal(true);
  };

  const openAssignGroupPosts = (g: any) => {
    setAssignGroup(g);
    const linked = posts
      .filter((p) => (p.groupIds || []).includes(String(g.id)) || (p.groups || []).some((x: any) => String(x.id) === String(g.id)))
      .map((p) => String(p.id));
    setAssignPostIds(linked);
  };

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (statusFilter === 'pinned' && !p.isPinned) return false;
      if (['published', 'draft', 'archived'].includes(statusFilter) && p.status !== statusFilter) return false;
      if (search.trim()) {
        const hay = `${p.titleEn || ''} ${p.titleBn || ''} ${p.slug || ''} ${p.excerptEn || ''}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [posts, statusFilter, search]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return allProducts.slice(0, 30);
    return allProducts
      .filter((p) => `${p.titleEn || ''} ${p.titleBn || ''} ${p.sku || ''} ${p.id || ''}`.toLowerCase().includes(q))
      .slice(0, 30);
  }, [allProducts, productSearch]);

  return (
    <View style={{ gap: 12 }}>
      <KpiGrid
        palette={palette}
        items={[
          { label: 'Total Posts', value: String(posts.length), accent: palette.plum },
          { label: 'Published', value: String(posts.filter((p) => p.status === 'published').length), accent: palette.success },
          { label: 'Pinned', value: String(posts.filter((p) => p.isPinned).length), accent: palette.gold },
          { label: 'Libraries / Comments', value: `${groups.length} / ${comments.length}`, accent: palette.textPrimary },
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

      {/* ─── POSTS TAB ─── */}
      {tab === 'posts' && (
        <>
          <View style={adminUiStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <SearchBar palette={palette} value={search} onChangeText={setSearch} placeholder="Search blog posts (EN / BN)…" />
            </View>
            <MiniActionBtn
              label="New Post"
              onPress={() => void openPostEditor()}
              bg={palette.plumButton}
              fg="#FFFFFF"
              icon={<Plus size={13} color="#FFFFFF" />}
            />
          </View>

          <PillTabs
            palette={palette}
            value={statusFilter}
            onChange={setStatusFilter}
            tabs={[
              { key: 'all', label: 'All' },
              { key: 'published', label: 'Published' },
              { key: 'draft', label: 'Drafts' },
              { key: 'pinned', label: 'Pinned' },
              { key: 'archived', label: 'Archived' },
            ]}
          />

          {postsQ.isLoading ? <EmptyOrLoading loading palette={palette} /> : null}
          {!postsQ.isLoading && filteredPosts.length === 0 ? (
            <EmptyOrLoading palette={palette} message="No blog posts match this filter." />
          ) : null}

          {filteredPosts.map((p, idx) => (
            <AdminCard key={String(p.id || idx)} palette={palette}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {p.coverImageUrl ? (
                  <Image
                    source={{ uri: normalizeMediaUrl(p.coverImageUrl) }}
                    style={{ width: 68, height: 68, borderRadius: 10, backgroundColor: palette.surfaceMuted }}
                    contentFit="cover"
                  />
                ) : (
                  <View
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 10,
                      backgroundColor: palette.goldTint,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ImageIcon size={22} color={palette.plum} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={adminUiStyles.rowBetween}>
                    <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary, flex: 1 }]} numberOfLines={2}>
                      {p.titleEn || p.title}
                    </Text>
                    <BadgePill
                      label={p.isPinned ? 'PINNED' : String(p.status || 'draft').toUpperCase()}
                      tone={p.isPinned ? 'gold' : p.status === 'published' ? 'success' : 'plum'}
                    />
                  </View>
                  {p.titleBn ? (
                    <Text style={{ fontSize: 12, color: palette.textSecondary }} numberOfLines={1}>
                      {p.titleBn}
                    </Text>
                  ) : null}
                  <Text style={{ fontSize: 11, color: palette.textMuted }}>
                    {(p.groups || []).length} groups · {p.productCount ?? (p.products || []).length} linked products · {p.imageCount ?? 0} imgs · {p.videoCount ?? 0} vids
                  </Text>
                </View>
              </View>

              {(p.groups || []).length > 0 && (
                <View style={adminUiStyles.rowWrap}>
                  {p.groups.map((g: any) => (
                    <View
                      key={String(g.id)}
                      style={{
                        backgroundColor: g.color || palette.plumButton,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' }}>{g.nameEn}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn label="Edit Studio" onPress={() => void openPostEditor(p)} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
                <MiniActionBtn label={p.isPinned ? 'Unpin' : 'Pin'} onPress={() => void adminSdk.toggleBlogPin(String(p.id), !p.isPinned).then(invalidate)} bg={palette.surfaceMuted} fg={palette.plum} icon={<Pin size={12} color={palette.plum} />} />
                <MiniActionBtn label="Duplicate" onPress={() => void adminSdk.duplicateBlogPost(String(p.id)).then(invalidate)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<Copy size={12} color={palette.textPrimary} />} />
                <MiniActionBtn
                  label=""
                  onPress={() =>
                    Alert.alert('Delete Post', `Delete "${p.titleEn}" permanently?`, [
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

      {/* ─── GROUPS / LIBRARIES TAB ─── */}
      {tab === 'groups' && (
        <>
          <MiniActionBtn
            label="Create Post Group / Library"
            onPress={() => openGroupEditor()}
            bg={palette.plumButton}
            fg="#FFFFFF"
            icon={<FolderPlus size={13} color="#FFFFFF" />}
          />
          {groups.length === 0 ? <EmptyOrLoading palette={palette} message="No blog groups/libraries yet." /> : null}
          {groups.map((g, idx) => (
            <AdminCard key={String(g.id || idx)} palette={palette}>
              <View style={adminUiStyles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: g.color || palette.plum }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[adminUiStyles.cardTitle, { color: palette.textPrimary }]}>{g.nameEn || g.name}</Text>
                    <Text style={[adminUiStyles.subText, { color: palette.textSecondary }]}>
                      {g.nameBn || '—'} · {g._count?.posts ?? g.postCount ?? 0} posts
                    </Text>
                  </View>
                </View>
                <BadgePill label={g.active !== false ? 'ACTIVE' : 'HIDDEN'} tone={g.active !== false ? 'success' : 'gold'} />
              </View>
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn label="Edit Library" onPress={() => openGroupEditor(g)} bg={palette.goldTint} fg={palette.plum} icon={<Edit3 size={12} color={palette.plum} />} />
                <MiniActionBtn label="Manage Posts" onPress={() => openAssignGroupPosts(g)} bg={palette.surfaceMuted} fg={palette.plum} icon={<Layers size={12} color={palette.plum} />} />
                <MiniActionBtn
                  label=""
                  onPress={() =>
                    Alert.alert('Delete Group', `Delete "${g.nameEn}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => void adminSdk.deleteBlogGroup(String(g.id)).then(invalidate) },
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

      {/* ─── COMMENTS TAB ─── */}
      {tab === 'comments' && (
        <>
          {comments.length === 0 ? <EmptyOrLoading palette={palette} message="No blog comments yet." /> : null}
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

      {/* ════════════════════════════════════════════════════════════════════
          FULL WEB-PARITY BLOOMING BLOG POST STUDIO MODAL
         ════════════════════════════════════════════════════════════════════ */}
      <SheetModal
        visible={postModal}
        title={editingPostId ? 'Edit Blooming Blog Post' : 'New Blooming Blog Post'}
        palette={palette}
        onClose={() => setPostModal(false)}
      >
        {loadingPostDetail ? (
          <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator size="large" color={palette.plum} />
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>Loading full post content, media &amp; links…</Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {/* 1. Titles & Slug */}
            <FieldLabel palette={palette} text="Title (English) *" />
            <FieldInput palette={palette} value={titleEn} onChangeText={setTitleEn} placeholder="e.g. 3-Minute Winter Glow Skincare Routine" />

            <FieldLabel palette={palette} text="Title (বাংলা)" />
            <FieldInput palette={palette} value={titleBn} onChangeText={setTitleBn} placeholder="বাংলা পোস্টের শিরোনাম লিখুন" />

            <FieldLabel palette={palette} text="URL Slug (Optional — auto-generated if empty)" />
            <FieldInput palette={palette} value={slug} onChangeText={setSlug} placeholder="winter-glow-skincare-routine" />

            {/* 2. Cover Image Studio */}
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 8, backgroundColor: palette.canvas }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: palette.textPrimary }}>Cover Image / GIF</Text>
              {coverUrl ? (
                <View style={{ position: 'relative' }}>
                  <Image
                    source={{ uri: normalizeMediaUrl(coverUrl) }}
                    style={{ width: '100%', height: 170, borderRadius: 10, backgroundColor: palette.surfaceMuted }}
                    contentFit="contain"
                  />
                  <Pressable
                    onPress={() => setCoverUrl('')}
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: 'rgba(0,0,0,0.72)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={14} color="#FFFFFF" />
                  </Pressable>
                </View>
              ) : null}
              <View style={adminUiStyles.rowWrap}>
                <MiniActionBtn
                  label={uploadingLabel || 'Upload Cover (Photo / GIF)'}
                  onPress={() => void uploadCoverImage(false)}
                  bg={palette.goldTint}
                  fg={palette.plum}
                  icon={<Upload size={13} color={palette.plum} />}
                />
                <MiniActionBtn
                  label="Camera"
                  onPress={() => void uploadCoverImage(true)}
                  bg={palette.surfaceMuted}
                  fg={palette.plum}
                  icon={<Camera size={13} color={palette.plum} />}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TextInput
                  value={coverPasteUrl}
                  onChangeText={setCoverPasteUrl}
                  placeholder="Or paste cover image/GIF URL…"
                  placeholderTextColor={palette.textMuted}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: palette.border,
                    paddingHorizontal: 10,
                    fontSize: 12,
                    color: palette.textPrimary,
                    backgroundColor: palette.surface,
                  }}
                />
                <MiniActionBtn
                  label="Use"
                  onPress={() => {
                    if (/^https?:\/\//i.test(coverPasteUrl.trim())) {
                      setCoverUrl(coverPasteUrl.trim());
                      setCoverPasteUrl('');
                    }
                  }}
                  bg={palette.plumButton}
                  fg="#FFFFFF"
                />
              </View>
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: palette.textPrimary }}>Show Cover Inside Post</Text>
                <Switch value={showCoverInPost} onValueChange={setShowCoverInPost} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
            </View>

            {/* 3. Rich Bilingual Description Studio (EN | বাংলা | Preview) */}
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 10, backgroundColor: palette.canvas }}>
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.textPrimary }}>
                  Article Description &amp; Media Layout
                </Text>
                <MiniActionBtn
                  label={rawHtmlMode ? 'Visual Blocks' : 'HTML Mode'}
                  onPress={toggleRawHtmlMode}
                  bg={palette.surfaceMuted}
                  fg={palette.plum}
                  icon={<Code size={12} color={palette.plum} />}
                />
              </View>

              <PillTabs
                palette={palette}
                value={editorTab}
                onChange={setEditorTab}
                tabs={[
                  { key: 'en', label: 'English Content' },
                  { key: 'bn', label: 'বাংলা Content' },
                  { key: 'preview', label: 'Live Preview' },
                ]}
              />

              {editorTab !== 'preview' && (
                <>
                  <FieldLabel palette={palette} text={editorTab === 'en' ? 'Short Excerpt (English)' : 'সংক্ষিপ্ত সারাংশ (বাংলা)'} />
                  <FieldInput
                    palette={palette}
                    value={editorTab === 'en' ? excerptEn : excerptBn}
                    onChangeText={editorTab === 'en' ? setExcerptEn : setExcerptBn}
                    placeholder={editorTab === 'en' ? 'Shown on blog cards & homepage slideshow…' : 'ব্লগ কার্ড ও স্লাইডশোতে দেখানো হবে…'}
                  />

                  {/* Media Position & Width Preset Controls (Left / Right / Top / Bottom) */}
                  <View style={{ borderRadius: 10, borderWidth: 1, borderColor: palette.border, padding: 10, gap: 8, backgroundColor: palette.surface }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.plum }}>
                      Insert Media Position (Left / Right / Top / Bottom of Paragraph)
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {([
                        { k: 'left', label: 'Left of Text', Icon: AlignLeft },
                        { k: 'right', label: 'Right of Text', Icon: AlignRight },
                        { k: 'top', label: 'Top (Full)', Icon: AlignCenter },
                        { k: 'bottom', label: 'Bottom (Full)', Icon: AlignCenter },
                      ] as const).map(({ k, label, Icon }) => {
                        const active = insertLayout === k;
                        return (
                          <Pressable
                            key={k}
                            onPress={() => {
                              setInsertLayout(k);
                              setInsertWidth(k === 'left' || k === 'right' ? 48 : 100);
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1,
                              backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                              borderColor: active ? palette.plumButton : palette.border,
                            }}
                          >
                            <Icon size={12} color={active ? '#FFFFFF' : palette.plum} />
                            <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : palette.textPrimary }}>
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: palette.textSecondary }}>Width:</Text>
                      {([35, 48, 65, 100] as const).map((w) => (
                        <Pressable
                          key={w}
                          onPress={() => setInsertWidth(w)}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 6,
                            backgroundColor: insertWidth === w ? palette.gold : palette.surfaceMuted,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: insertWidth === w ? '#FFFFFF' : palette.textPrimary }}>
                            {w}%
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    {/* Upload & Embed Buttons */}
                    <View style={adminUiStyles.rowWrap}>
                      <MiniActionBtn
                        label={uploadingLabel || '+ Photo / GIF'}
                        onPress={() => void uploadInlineMedia('image', false)}
                        bg={palette.goldTint}
                        fg={palette.plum}
                        icon={<ImageIcon size={12} color={palette.plum} />}
                      />
                      <MiniActionBtn
                        label="+ Camera"
                        onPress={() => void uploadInlineMedia('image', true)}
                        bg={palette.surfaceMuted}
                        fg={palette.plum}
                        icon={<Camera size={12} color={palette.plum} />}
                      />
                      <MiniActionBtn
                        label="+ Video"
                        onPress={() => void uploadInlineMedia('video', false)}
                        bg={palette.goldTint}
                        fg={palette.plum}
                        icon={<Film size={12} color={palette.plum} />}
                      />
                    </View>

                    {/* YouTube Embed Input */}
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <TextInput
                        value={youtubeUrlDraft}
                        onChangeText={setYoutubeUrlDraft}
                        placeholder="Paste YouTube / Shorts URL to embed…"
                        placeholderTextColor={palette.textMuted}
                        style={{
                          flex: 1,
                          minHeight: 38,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: palette.border,
                          paddingHorizontal: 10,
                          fontSize: 12,
                          color: palette.textPrimary,
                          backgroundColor: palette.canvas,
                        }}
                      />
                      <MiniActionBtn
                        label="YouTube"
                        onPress={addYouTubeBlock}
                        bg="#DC2626"
                        fg="#FFFFFF"
                        icon={<Youtube size={12} color="#FFFFFF" />}
                      />
                    </View>

                    {/* Paste Direct Image/GIF/Video URL */}
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <TextInput
                        value={mediaUrlDraft}
                        onChangeText={setMediaUrlDraft}
                        placeholder="Or paste direct image / GIF / MP4 URL…"
                        placeholderTextColor={palette.textMuted}
                        style={{
                          flex: 1,
                          minHeight: 38,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: palette.border,
                          paddingHorizontal: 10,
                          fontSize: 12,
                          color: palette.textPrimary,
                          backgroundColor: palette.canvas,
                        }}
                      />
                      <MiniActionBtn label="+ URL" onPress={addDirectMediaUrlBlock} bg={palette.plumButton} fg="#FFFFFF" />
                    </View>
                  </View>

                  {rawHtmlMode ? (
                    <FieldInput
                      palette={palette}
                      value={editorTab === 'en' ? rawHtmlEn : rawHtmlBn}
                      onChangeText={editorTab === 'en' ? setRawHtmlEn : setRawHtmlBn}
                      multiline
                      placeholder="Raw HTML content…"
                    />
                  ) : (
                    <>
                      {/* Add Text Blocks Toolbar */}
                      <View style={adminUiStyles.rowWrap}>
                        <MiniActionBtn label="+ Paragraph" onPress={() => addTextBlock('paragraph')} bg={palette.surface} fg={palette.textPrimary} icon={<Plus size={12} color={palette.plum} />} />
                        <MiniActionBtn label="+ Heading" onPress={() => addTextBlock('heading')} bg={palette.surface} fg={palette.textPrimary} icon={<Type size={12} color={palette.plum} />} />
                        <MiniActionBtn label="+ Bullets" onPress={() => addTextBlock('list')} bg={palette.surface} fg={palette.textPrimary} icon={<List size={12} color={palette.plum} />} />
                        <MiniActionBtn label="+ Quote" onPress={() => addTextBlock('quote')} bg={palette.surface} fg={palette.textPrimary} icon={<Quote size={12} color={palette.plum} />} />
                      </View>

                      {/* Interactive Block List (with per-media Left/Right/Top/Bottom + Reorder) */}
                      <View style={{ gap: 10 }}>
                        {currentBlocks.map((b, idx) => {
                          const isMedia = b.kind === 'image' || b.kind === 'video' || b.kind === 'youtube';
                          return (
                            <View
                              key={b.id}
                              style={{
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: isMedia ? palette.gold : palette.border,
                                backgroundColor: palette.surface,
                                padding: 10,
                                gap: 8,
                              }}
                            >
                              <View style={adminUiStyles.rowBetween}>
                                <BadgePill
                                  label={`${idx + 1}. ${b.kind.toUpperCase()}${isMedia ? ` · ${(b.layout || 'top').toUpperCase()} (${b.width || 100}%)` : ''}`}
                                  tone={isMedia ? 'gold' : 'plum'}
                                />
                                <View style={{ flexDirection: 'row', gap: 4 }}>
                                  <MiniActionBtn label="" onPress={() => moveBlock(idx, -1)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<ArrowUp size={12} color={palette.textPrimary} />} />
                                  <MiniActionBtn label="" onPress={() => moveBlock(idx, 1)} bg={palette.surfaceMuted} fg={palette.textPrimary} icon={<ArrowDown size={12} color={palette.textPrimary} />} />
                                  <MiniActionBtn label="" onPress={() => deleteBlock(b.id)} bg={palette.dangerSoft} fg={palette.danger} icon={<Trash2 size={12} color={palette.danger} />} />
                                </View>
                              </View>

                              {!isMedia ? (
                                <TextInput
                                  value={b.text || ''}
                                  onChangeText={(txt) => updateBlock(b.id, { text: txt })}
                                  multiline={b.kind !== 'heading'}
                                  placeholder={
                                    b.kind === 'heading'
                                      ? editorTab === 'bn'
                                        ? 'শিরোনাম লিখুন…'
                                        : 'Section heading…'
                                      : b.kind === 'list'
                                        ? 'One bullet point per line…'
                                        : b.kind === 'quote'
                                          ? 'Highlighted quote…'
                                          : editorTab === 'bn'
                                            ? 'প্যারাগ্রাফ লিখুন…'
                                            : 'Write your paragraph here…'
                                  }
                                  placeholderTextColor={palette.textMuted}
                                  style={{
                                    minHeight: b.kind === 'heading' ? 42 : 84,
                                    borderRadius: 8,
                                    borderWidth: 1,
                                    borderColor: palette.border,
                                    padding: 10,
                                    fontSize: b.kind === 'heading' ? 15 : 13.5,
                                    fontWeight: b.kind === 'heading' ? '800' : '400',
                                    color: palette.textPrimary,
                                    textAlignVertical: 'top',
                                  }}
                                />
                              ) : (
                                <View style={{ gap: 8 }}>
                                  {b.kind === 'image' && b.src ? (
                                    <Image
                                      source={{ uri: normalizeMediaUrl(b.src) }}
                                      style={{ width: '100%', height: 140, borderRadius: 8, backgroundColor: palette.surfaceMuted }}
                                      contentFit="contain"
                                    />
                                  ) : b.kind === 'youtube' ? (
                                    <View style={{ padding: 10, borderRadius: 8, backgroundColor: '#FEF2F2', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                      <Youtube size={18} color="#DC2626" />
                                      <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: '#991B1B' }} numberOfLines={1}>
                                        YouTube ID: {b.youtubeId} (Auto-plays 50% vol on Storefront)
                                      </Text>
                                    </View>
                                  ) : (
                                    <View style={{ padding: 10, borderRadius: 8, backgroundColor: palette.goldTint, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                      <Film size={18} color={palette.plum} />
                                      <Text style={{ flex: 1, fontSize: 11.5, color: palette.plum }} numberOfLines={1}>
                                        {b.src}
                                      </Text>
                                    </View>
                                  )}

                                  {/* Per-block Position Controls: Left / Right / Top / Bottom */}
                                  <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                                    {(['left', 'right', 'top', 'bottom'] as const).map((pos) => {
                                      const active = (b.layout || 'top') === pos;
                                      return (
                                        <Pressable
                                          key={pos}
                                          onPress={() =>
                                            updateBlock(b.id, {
                                              layout: pos,
                                              width: pos === 'left' || pos === 'right' ? 48 : 100,
                                            })
                                          }
                                          style={{
                                            paddingHorizontal: 9,
                                            paddingVertical: 5,
                                            borderRadius: 7,
                                            borderWidth: 1,
                                            backgroundColor: active ? palette.plumButton : palette.surfaceMuted,
                                            borderColor: active ? palette.plumButton : palette.border,
                                          }}
                                        >
                                          <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : palette.textPrimary }}>
                                            {pos.toUpperCase()}
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                    {([35, 48, 65, 100] as const).map((w) => {
                                      const active = (b.width || 100) === w;
                                      return (
                                        <Pressable
                                          key={w}
                                          onPress={() => updateBlock(b.id, { width: w })}
                                          style={{
                                            paddingHorizontal: 7,
                                            paddingVertical: 5,
                                            borderRadius: 7,
                                            backgroundColor: active ? palette.gold : palette.canvas,
                                            borderWidth: 1,
                                            borderColor: palette.border,
                                          }}
                                        >
                                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: active ? '#FFFFFF' : palette.textSecondary }}>
                                            {w}%
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                  </View>

                                  <TextInput
                                    value={b.caption || ''}
                                    onChangeText={(cap) => updateBlock(b.id, { caption: cap, alt: cap || b.alt })}
                                    placeholder="Optional caption below media…"
                                    placeholderTextColor={palette.textMuted}
                                    style={{
                                      minHeight: 38,
                                      borderRadius: 8,
                                      borderWidth: 1,
                                      borderColor: palette.border,
                                      paddingHorizontal: 10,
                                      fontSize: 12,
                                      color: palette.textPrimary,
                                    }}
                                  />
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </>
                  )}
                </>
              )}

              {/* Live Preview Tab */}
              {editorTab === 'preview' && (
                <View style={{ gap: 10, padding: 10, borderRadius: 10, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}>
                  {coverUrl && showCoverInPost ? (
                    <Image source={{ uri: normalizeMediaUrl(coverUrl) }} style={{ width: '100%', height: 180, borderRadius: 10 }} contentFit="contain" />
                  ) : null}
                  <Text style={{ fontSize: 18, fontWeight: '800', color: palette.plum }}>{titleEn || titleBn || 'Untitled Post'}</Text>
                  {titleBn ? <Text style={{ fontSize: 14, color: palette.textSecondary }}>{titleBn}</Text> : null}
                  {(blocksEn.length ? blocksEn : blocksBn).map((b) => (
                    <View key={b.id} style={{ gap: 4 }}>
                      {b.kind === 'heading' ? (
                        <Text style={{ fontSize: 15.5, fontWeight: '800', color: palette.textPrimary }}>{b.text}</Text>
                      ) : b.kind === 'paragraph' ? (
                        <Text style={{ fontSize: 13.5, lineHeight: 20, color: palette.textPrimary }}>{b.text}</Text>
                      ) : b.kind === 'quote' ? (
                        <View style={{ borderLeftWidth: 3, borderLeftColor: palette.gold, paddingLeft: 10 }}>
                          <Text style={{ fontSize: 13.5, fontStyle: 'italic', color: palette.textSecondary }}>{b.text}</Text>
                        </View>
                      ) : b.kind === 'list' ? (
                        <Text style={{ fontSize: 13.5, color: palette.textPrimary }}>
                          {(b.text || '').split('\n').filter(Boolean).map((l) => `• ${l}`).join('\n')}
                        </Text>
                      ) : b.kind === 'image' && b.src ? (
                        <View style={{ alignItems: b.layout === 'left' ? 'flex-start' : b.layout === 'right' ? 'flex-end' : 'center' }}>
                          <Image source={{ uri: normalizeMediaUrl(b.src) }} style={{ width: `${b.width || 100}%`, height: 150, borderRadius: 8 }} contentFit="contain" />
                          {b.caption ? <Text style={{ fontSize: 11, color: palette.textMuted, marginTop: 3 }}>{b.caption}</Text> : null}
                        </View>
                      ) : (
                        <BadgePill label={`${b.kind.toUpperCase()} · ${(b.layout || 'top').toUpperCase()} (${b.width || 100}%)`} tone="gold" />
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 4. Groups / Libraries Assignment */}
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 8, backgroundColor: palette.canvas }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: palette.textPrimary }}>
                Post Groups / Libraries ({selectedGroupIds.length} selected)
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TextInput
                  value={quickGroupEn}
                  onChangeText={setQuickGroupEn}
                  placeholder="Quick create group (e.g. Beauty Tips)…"
                  placeholderTextColor={palette.textMuted}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: palette.border,
                    paddingHorizontal: 10,
                    fontSize: 12,
                    color: palette.textPrimary,
                    backgroundColor: palette.surface,
                  }}
                />
                <MiniActionBtn
                  label="+ Group"
                  onPress={() => quickGroupEn.trim() && quickCreateGroupMut.mutate()}
                  bg={palette.plumButton}
                  fg="#FFFFFF"
                />
              </View>
              <View style={adminUiStyles.rowWrap}>
                {groups.map((g: any) => {
                  const gid = String(g.id);
                  const active = selectedGroupIds.includes(gid);
                  return (
                    <Pressable
                      key={gid}
                      onPress={() => setSelectedGroupIds((prev) => (active ? prev.filter((x) => x !== gid) : [...prev, gid]))}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        backgroundColor: active ? g.color || palette.plumButton : palette.surface,
                        borderColor: active ? g.color || palette.plumButton : palette.border,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : palette.textPrimary }}>
                        {g.nameEn || g.name} {active ? '✓' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 5. Connect Products (Shows Post on Product Pages!) */}
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 8, backgroundColor: palette.canvas }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: palette.textPrimary }}>
                Connected Store Products ({selectedProductIds.length} linked)
              </Text>
              <Text style={{ fontSize: 11, color: palette.textSecondary }}>
                Linked products show this blog post automatically on their Storefront Product Page.
              </Text>
              <FieldInput palette={palette} value={productSearch} onChangeText={setProductSearch} placeholder="Search products by name or SKU…" />
              <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                {filteredProducts.map((pr: any) => {
                  const pid = String(pr.id);
                  const active = selectedProductIds.includes(pid);
                  const img = pr.productAssets?.[0]?.url || pr.imageUrl || pr.image;
                  const price = pr.retailPrice ?? pr.pricing?.[0]?.price ?? 0;
                  return (
                    <Pressable
                      key={pid}
                      onPress={() => setSelectedProductIds((prev) => (active ? prev.filter((x) => x !== pid) : [...prev, pid]))}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingVertical: 7,
                        paddingHorizontal: 8,
                        borderRadius: 8,
                        marginBottom: 4,
                        backgroundColor: active ? palette.goldTint : palette.surface,
                        borderWidth: 1,
                        borderColor: active ? palette.gold : palette.border,
                      }}
                    >
                      {img ? (
                        <Image source={{ uri: normalizeMediaUrl(img) }} style={{ width: 34, height: 34, borderRadius: 6 }} contentFit="cover" />
                      ) : (
                        <Package size={18} color={palette.plum} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.textPrimary }} numberOfLines={1}>
                          {pr.titleEn || pr.title}
                        </Text>
                        <Text style={{ fontSize: 11, color: palette.textSecondary }}>
                          {formatBdt(Number(price || 0), 'en')} · SKU: {pr.sku || pid}
                        </Text>
                      </View>
                      {active ? <Check size={16} color={palette.plum} /> : <Plus size={15} color={palette.textMuted} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* 6. Publishing Status, Pinning, Slideshow & SEO */}
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 8, backgroundColor: palette.canvas }}>
              <FieldLabel palette={palette} text="Post Status" />
              <PillTabs
                palette={palette}
                value={postStatus}
                onChange={setPostStatus}
                tabs={[
                  { key: 'published', label: 'Published (Live)' },
                  { key: 'draft', label: 'Draft' },
                  { key: 'archived', label: 'Archived' },
                ]}
              />
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 12.5 }}>Pin Post at Top</Text>
                <Switch value={isPinned} onValueChange={setIsPinned} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 12.5 }}>Show in Homepage Slideshow</Text>
                <Switch value={showSlideshow} onValueChange={setShowSlideshow} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <View style={adminUiStyles.rowBetween}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 12.5 }}>Allow Logged-In Comments</Text>
                <Switch value={commentsEnabled} onValueChange={setCommentsEnabled} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
              </View>
              <FieldLabel palette={palette} text="SEO Title (Optional)" />
              <FieldInput palette={palette} value={seoTitle} onChangeText={setSeoTitle} placeholder="Google Search title…" />
              <FieldLabel palette={palette} text="SEO Meta Description (Optional)" />
              <FieldInput palette={palette} value={seoDescription} onChangeText={setSeoDescription} placeholder="Meta description (155 chars)…" />
            </View>

            <LuxuryButton
              label={editingPostId ? 'Save All Blog Changes' : postStatus === 'draft' ? 'Save Draft Post' : 'Publish Post Live'}
              loading={savePostMut.isPending}
              disabled={!titleEn.trim() && !titleBn.trim()}
              onPress={() => savePostMut.mutate()}
              icon={<Check size={16} color="#FFFFFF" />}
            />
          </View>
        )}
      </SheetModal>

      {/* ─── CREATE / EDIT GROUP (LIBRARY) MODAL ─── */}
      <SheetModal
        visible={groupModal}
        title={editingGroup ? 'Edit Group / Library' : 'Create Post Group / Library'}
        palette={palette}
        onClose={() => setGroupModal(false)}
      >
        <FieldLabel palette={palette} text="Group / Library Name (English) *" />
        <FieldInput palette={palette} value={groupNameEn} onChangeText={setGroupNameEn} placeholder="e.g. Skincare Routines" />
        <FieldLabel palette={palette} text="Group / Library Name (বাংলা)" />
        <FieldInput palette={palette} value={groupNameBn} onChangeText={setGroupNameBn} placeholder="স্কিনকেয়ার রুটিন" />
        <FieldLabel palette={palette} text="Short Description (Optional)" />
        <FieldInput palette={palette} value={groupDescEn} onChangeText={setGroupDescEn} placeholder="Curated tips and guides…" />
        <FieldLabel palette={palette} text="Accent Badge Color" />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GROUP_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setGroupColor(c)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: c,
                borderWidth: groupColor === c ? 3 : 1,
                borderColor: groupColor === c ? '#FDE047' : palette.border,
              }}
            />
          ))}
        </View>
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Active</Text>
          <Switch value={groupActive} onValueChange={setGroupActive} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <View style={adminUiStyles.rowBetween}>
          <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>Show Tab on Blooming Blog</Text>
          <Switch value={groupShowOnBlog} onValueChange={setGroupShowOnBlog} trackColor={{ false: '#D6C6DC', true: '#4B004B' }} />
        </View>
        <LuxuryButton
          label={editingGroup ? 'Save Library Changes' : 'Create Library'}
          loading={saveGroupMut.isPending}
          disabled={!groupNameEn.trim()}
          onPress={() => saveGroupMut.mutate()}
        />
      </SheetModal>

      {/* ─── ASSIGN POSTS TO GROUP (LIBRARY) MODAL ─── */}
      <SheetModal
        visible={Boolean(assignGroup)}
        title={`Posts in "${assignGroup?.nameEn || ''}"`}
        palette={palette}
        onClose={() => setAssignGroup(null)}
      >
        <Text style={{ fontSize: 12, color: palette.textSecondary }}>
          Tap posts to include or remove them from this library ({assignPostIds.length} selected):
        </Text>
        <View style={{ gap: 6 }}>
          {posts.map((p) => {
            const pid = String(p.id);
            const active = assignPostIds.includes(pid);
            return (
              <Pressable
                key={pid}
                onPress={() => setAssignPostIds((prev) => (active ? prev.filter((x) => x !== pid) : [...prev, pid]))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: active ? palette.goldTint : palette.canvas,
                  borderWidth: 1,
                  borderColor: active ? palette.gold : palette.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: palette.textPrimary }} numberOfLines={1}>
                    {p.titleEn || p.title}
                  </Text>
                  <Text style={{ fontSize: 11, color: palette.textSecondary }}>{p.status}</Text>
                </View>
                {active ? <Check size={16} color={palette.plum} /> : <Plus size={15} color={palette.textMuted} />}
              </Pressable>
            );
          })}
        </View>
        <LuxuryButton label="Save Library Posts" loading={saveGroupPostsMut.isPending} onPress={() => saveGroupPostsMut.mutate()} />
      </SheetModal>
    </View>
  );
}
