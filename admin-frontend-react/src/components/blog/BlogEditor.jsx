import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import FontFamily from "@tiptap/extension-font-family";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import Typography from "@tiptap/extension-typography";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  ArrowLeft,
  Check,
  Eye,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  Save,
  Send,
  Upload,
  X,
} from "lucide-react";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import { FontSize, LineHeight } from "./extensions/FontSizeAndLineHeight";
import { BlogMediaExtension, deriveCloudinaryVideoPoster } from "./extensions/BlogMediaExtension";
import BlogToolbar from "./BlogToolbar";
import BlogGroupModal from "./BlogGroupModal";
import BlogProductSelector from "./BlogProductSelector";
import BlogPreviewModal from "./BlogPreviewModal";
import "./blog-editor.css";

const STOREFRONT_BASE = (import.meta.env.VITE_STOREFRONT_URL || "https://bloomingbuy.shop").replace(/\/$/, "");
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function buildExtensions(placeholderText) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
    }),
    Underline,
    TextStyle,
    FontSize,
    LineHeight,
    Color,
    Highlight.configure({ multicolor: true }),
    FontFamily,
    Subscript,
    Superscript,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    Link.configure({ openOnClick: false, autolink: true }),
    Placeholder.configure({ placeholder: placeholderText }),
    CharacterCount,
    Typography,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    BlogMediaExtension,
  ];
}

export default function BlogEditor({ postId, groups = [], onGroupsChanged, onBack, onSaved }) {
  const toast = useToast();
  const [loading, setLoading] = useState(Boolean(postId));
  const [saving, setSaving] = useState(false);
  const [autoSaveLabel, setAutoSaveLabel] = useState("");
  const [activeLang, setActiveLang] = useState("en");
  const [focusMode, setFocusMode] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [defaultMediaLayout, setDefaultMediaLayout] = useState("top");
  const [uploadingCount, setUploadingCount] = useState(0);
  const [coverUploading, setCoverUploading] = useState(false);

  const [id, setId] = useState(postId || null);
  const [slug, setSlug] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [excerptEn, setExcerptEn] = useState("");
  const [excerptBn, setExcerptBn] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [showCoverInPost, setShowCoverInPost] = useState(true);
  const [status, setStatus] = useState("draft");
  const [isPinned, setIsPinned] = useState(false);
  const [pinOrder, setPinOrder] = useState(0);
  const [showInSlideshow, setShowInSlideshow] = useState(true);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [authorName, setAuthorName] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [dirty, setDirty] = useState(false);
  const autoSaveTimerRef = useRef(null);

  const uploadFilesToEditor = useCallback(
    async (files, hintKind, targetEditor) => {
      const ed = targetEditor;
      if (!ed || !files?.length) return;
      const validFiles = [];
      for (const file of files) {
        const isVideo = hintKind === "video" || file.type.startsWith("video/");
        const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (file.size > maxBytes) {
          toast.error(`${file.name} exceeds ${isVideo ? "50 MB" : "25 MB"} limit`);
          continue;
        }
        validFiles.push({ file, isVideo });
      }
      if (!validFiles.length) return;

      setUploadingCount((c) => c + validFiles.length);
      try {
        for (const { file, isVideo } of validFiles) {
          try {
            const folder = isVideo ? "blog/videos" : "blog/images";
            const res = await adminApi.uploadMedia(file, folder);
            const url = res?.url || res?.secureUrl || res?.secure_url;
            if (!url) throw new Error("Upload did not return a URL");
            const width = defaultMediaLayout === "left" || defaultMediaLayout === "right" ? 48 : 100;
            const poster = isVideo ? deriveCloudinaryVideoPoster(url) : "";
            ed.chain()
              .focus()
              .insertBlogMedia({
                mediaType: isVideo ? "video" : "image",
                src: url,
                poster,
                publicId: res?.publicId || "",
                alt: file.name.replace(/\.[^.]+$/, ""),
                caption: "",
                layout: defaultMediaLayout,
                width,
              })
              .run();
            setDirty(true);
          } catch (err) {
            toast.error(err?.response?.data?.error || err?.message || `Failed to upload ${file.name}`);
          } finally {
            setUploadingCount((c) => Math.max(0, c - 1));
          }
        }
      } catch {
        setUploadingCount(0);
      }
    },
    [defaultMediaLayout, toast]
  );

  const editorEn = useEditor({
    extensions: useMemo(() => buildExtensions("Write your Blooming Blog post in English… Drag & drop photos or videos anywhere."), []),
    content: "",
    onUpdate: () => setDirty(true),
    editorProps: {
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files || []).filter(
          (f) => f.type.startsWith("image/") || f.type.startsWith("video/") || /\.gif$/i.test(f.name || "")
        );
        if (!files.length) return false;
        event.preventDefault();
        uploadFilesToEditor(files, "auto", editorEn);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files || []).filter(
          (f) => f.type.startsWith("image/") || /\.gif$/i.test(f.name || "")
        );
        if (!files.length) return false;
        event.preventDefault();
        uploadFilesToEditor(files, "image", editorEn);
        return true;
      },
    },
  });

  const editorBn = useEditor({
    extensions: useMemo(() => buildExtensions("বাংলায় ব্লুমিং ব্লগ পোস্ট লিখুন… ছবি বা ভিডিও ড্র্যাগ করে দিন।"), []),
    content: "",
    onUpdate: () => setDirty(true),
    editorProps: {
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files || []).filter(
          (f) => f.type.startsWith("image/") || f.type.startsWith("video/") || /\.gif$/i.test(f.name || "")
        );
        if (!files.length) return false;
        event.preventDefault();
        uploadFilesToEditor(files, "auto", editorBn);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files || []).filter(
          (f) => f.type.startsWith("image/") || /\.gif$/i.test(f.name || "")
        );
        if (!files.length) return false;
        event.preventDefault();
        uploadFilesToEditor(files, "image", editorBn);
        return true;
      },
    },
  });

  const activeEditor = activeLang === "bn" ? editorBn : editorEn;

  useEffect(() => {
    if (!postId || !editorEn || !editorBn) {
      if (!postId) setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    adminApi
      .blogPost(postId)
      .then((res) => {
        if (cancelled) return;
        const p = res?.post || res;
        if (!p) return;
        setId(p.id);
        setSlug(p.slug || "");
        setTitleEn(p.titleEn || "");
        setTitleBn(p.titleBn || "");
        setExcerptEn(p.excerptEn || "");
        setExcerptBn(p.excerptBn || "");
        setCoverImageUrl(p.coverImageUrl || "");
        setShowCoverInPost(p.showCoverInPost !== false);
        setStatus(p.status || "draft");
        setIsPinned(Boolean(p.isPinned));
        setPinOrder(Number(p.pinOrder ?? 0));
        setShowInSlideshow(p.showInSlideshow !== false);
        setCommentsEnabled(p.commentsEnabled !== false);
        setAuthorName(p.authorName || "");
        setPublishedAt(p.publishedAt ? new Date(p.publishedAt).toISOString().slice(0, 16) : "");
        setSeoTitle(p.seoTitle || "");
        setSeoDescription(p.seoDescription || "");
        setSelectedGroupIds(Array.isArray(p.groupIds) ? p.groupIds : []);
        setSelectedProducts(Array.isArray(p.products) ? p.products : []);
        editorEn.commands.setContent(p.contentJsonEn || p.contentHtmlEn || "", false);
        editorBn.commands.setContent(p.contentJsonBn || p.contentHtmlBn || "", false);
        setDirty(false);
      })
      .catch((err) => {
        toast.error(err?.response?.data?.error || "Failed to load post");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [postId, editorEn, editorBn, toast]);

  const buildPayload = useCallback(
    (overrideStatus) => ({
      slug: slug.trim() || undefined,
      titleEn: titleEn.trim(),
      titleBn: titleBn.trim(),
      excerptEn: excerptEn.trim(),
      excerptBn: excerptBn.trim(),
      contentJsonEn: editorEn?.getJSON() || null,
      contentHtmlEn: editorEn?.getHTML() || "",
      contentJsonBn: editorBn?.getJSON() || null,
      contentHtmlBn: editorBn?.getHTML() || "",
      coverImageUrl: coverImageUrl.trim() || null,
      showCoverInPost,
      status: overrideStatus || status,
      isPinned,
      pinOrder: Number(pinOrder) || 0,
      showInSlideshow,
      commentsEnabled,
      authorName: authorName.trim() || undefined,
      publishedAt: publishedAt ? new Date(publishedAt).toISOString() : undefined,
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      groupIds: selectedGroupIds,
      products: selectedProducts.map((p) => ({ productId: p.id })),
    }),
    [
      slug, titleEn, titleBn, excerptEn, excerptBn, editorEn, editorBn,
      coverImageUrl, showCoverInPost, status, isPinned, pinOrder,
      showInSlideshow, commentsEnabled, authorName, publishedAt,
      seoTitle, seoDescription, selectedGroupIds, selectedProducts,
    ]
  );

  const handleSave = useCallback(
    async (overrideStatus, { silent = false } = {}) => {
      if (!titleEn.trim() && !titleBn.trim()) {
        if (!silent) toast.error("Please enter a post title (English or Bangla)");
        return;
      }
      setSaving(true);
      try {
        const payload = buildPayload(overrideStatus);
        const res = id
          ? await adminApi.updateBlogPost(id, payload)
          : await adminApi.createBlogPost(payload);
        const saved = res?.post || res;
        if (saved?.id) {
          setId(saved.id);
          setSlug(saved.slug || slug);
          setStatus(saved.status || overrideStatus || status);
          if (saved.publishedAt && !publishedAt) {
            setPublishedAt(new Date(saved.publishedAt).toISOString().slice(0, 16));
          }
        }
        setDirty(false);
        setAutoSaveLabel(`Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
        if (!silent) {
          toast.success(
            (overrideStatus || status) === "published" ? "Post published to Blooming Blog" : "Draft saved"
          );
        }
        onSaved?.(saved);
      } catch (err) {
        if (!silent) toast.error(err?.response?.data?.error || err?.message || "Failed to save post");
      } finally {
        setSaving(false);
      }
    },
    [buildPayload, id, onSaved, publishedAt, slug, status, titleBn, titleEn, toast]
  );

  // Auto-save existing drafts after 30s of idle edits
  useEffect(() => {
    if (!dirty || !id || status !== "draft") return;
    clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      handleSave("draft", { silent: true });
    }, 30000);
    return () => clearTimeout(autoSaveTimerRef.current);
  }, [dirty, id, status, handleSave]);

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Cover image must be under 15 MB");
      return;
    }
    setCoverUploading(true);
    try {
      const res = await adminApi.uploadMedia(file, "blog/covers");
      const url = res?.url || res?.secureUrl || res?.secure_url;
      if (url) {
        setCoverImageUrl(url);
        setDirty(true);
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Cover upload failed");
    } finally {
      setCoverUploading(false);
    }
  };

  const toggleGroup = (gid) => {
    setSelectedGroupIds((prev) => (prev.includes(gid) ? prev.filter((x) => x !== gid) : [...prev, gid]));
    setDirty(true);
  };

  const wordCount = activeEditor?.storage?.characterCount?.words?.() ?? 0;
  const charCount = activeEditor?.storage?.characterCount?.characters?.() ?? 0;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 190));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-7 h-7 animate-spin text-[#4B004B]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-110px)] rounded-2xl border border-crm-border bg-white overflow-hidden shadow-sm">
      {/* Top Document Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#E8DEC8] bg-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-crm-border px-3 py-1.5 text-xs font-semibold text-crm-text-bright hover:bg-crm-bg-hover"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Posts
          </button>
          <div className="inline-flex rounded-lg border border-[#E2D6BF] bg-[#FAF8F4] p-0.5">
            <button
              type="button"
              onClick={() => setActiveLang("en")}
              className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                activeLang === "en" ? "bg-[#4B004B] text-white" : "text-[#4B004B] hover:bg-white"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setActiveLang("bn")}
              className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                activeLang === "bn" ? "bg-[#4B004B] text-white" : "text-[#4B004B] hover:bg-white"
              }`}
            >
              বাংলা
            </button>
          </div>
          {autoSaveLabel && <span className="text-[11px] text-slate-400 hidden sm:inline">{autoSaveLabel}</span>}
          {dirty && <span className="text-[11px] font-semibold text-amber-600">• Unsaved changes</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-crm-border px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title={focusMode ? "Show Settings Sidebar" : "Focus Mode (Hide Sidebar)"}
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{focusMode ? "Exit Focus" : "Focus"}</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-crm-border px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>

          {id && status === "published" && slug && (
            <a
              href={`${STOREFRONT_BASE}/en/blog/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2D6BF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#4B004B] hover:bg-[#F2E4C6]"
            >
              Live <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("draft")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#4B004B]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#4B004B] hover:bg-[#FAF8F4] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("published")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#830283] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#6A036A] disabled:opacity-50 shadow-sm"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {status === "published" ? "Update Live" : "Publish"}
          </button>
        </div>
      </div>

      {/* Main Split: Word/Docs Paper Workspace + Right Inspector */}
      <div className="flex flex-1 min-h-0">
        {/* Left: Sticky Ribbon + Paper Canvas */}
        <div className="flex-1 flex flex-col min-w-0 bb-doc-shell">
          <BlogToolbar
            editor={activeEditor}
            uploadingCount={uploadingCount}
            defaultMediaLayout={defaultMediaLayout}
            onChangeDefaultMediaLayout={setDefaultMediaLayout}
            onUploadFiles={(files, kind) => uploadFilesToEditor(files, kind, activeEditor)}
          />

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="bb-doc-paper">
              {/* Document Title Input */}
              {activeLang === "en" ? (
                <input
                  type="text"
                  value={titleEn}
                  onChange={(e) => {
                    setTitleEn(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Post title in English…"
                  className="w-full text-2xl sm:text-3xl font-bold text-[#4B004B] placeholder:text-[#4B004B]/30 border-b border-[#E8DEC8] pb-3 mb-5 focus:outline-none focus:border-[#830283]"
                />
              ) : (
                <input
                  type="text"
                  value={titleBn}
                  onChange={(e) => {
                    setTitleBn(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="বাংলায় পোস্টের শিরোনাম লিখুন…"
                  className="w-full text-2xl sm:text-3xl font-bold text-[#4B004B] placeholder:text-[#4B004B]/30 border-b border-[#E8DEC8] pb-3 mb-5 focus:outline-none focus:border-[#830283]"
                  style={{ fontFamily: "'Hind Siliguri', sans-serif", lineHeight: 1.4 }}
                />
              )}

              <p className="text-[11px] text-slate-400 mb-4">
                Tip: Click any photo, video, or YouTube embed to position it <strong>Left</strong>, <strong>Right</strong>, <strong>Top</strong>, or <strong>Bottom</strong> of a paragraph, or drag its edge to resize.
              </p>

              {/* English Editor */}
              <div className={`bb-prose ${activeLang === "en" ? "block" : "hidden"}`}>
                <EditorContent editor={editorEn} />
              </div>

              {/* Bangla Editor */}
              <div
                className={`bb-prose ${activeLang === "bn" ? "block" : "hidden"}`}
                style={{ fontFamily: "'Hind Siliguri', 'Plus Jakarta Sans', sans-serif" }}
              >
                <EditorContent editor={editorBn} />
              </div>
            </div>
          </div>

          {/* Bottom Document Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-[#E8DEC8] bg-white text-[11px] text-slate-500">
            <div className="flex items-center gap-3">
              <span><strong>{wordCount}</strong> words</span>
              <span><strong>{charCount}</strong> chars</span>
              <span>~<strong>{readingMinutes}</strong> min read</span>
            </div>
            <span>Editing: <strong>{activeLang === "bn" ? "বাংলা (BN)" : "English (EN)"}</strong></span>
          </div>
        </div>

        {/* Right: Post Settings Inspector */}
        {!focusMode && (
          <aside className="w-full max-w-[340px] border-l border-[#E8DEC8] bg-white overflow-y-auto p-4 space-y-5 shrink-0 hidden lg:block">
            {/* Publishing & Visibility */}
            <section className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B004B]">Publishing & Placement</h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setDirty(true);
                    }}
                    className="crm-input w-full text-xs"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Publish Date</label>
                  <input
                    type="datetime-local"
                    value={publishedAt}
                    onChange={(e) => {
                      setPublishedAt(e.target.value);
                      setDirty(true);
                    }}
                    className="crm-input w-full text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#E8DEC8] bg-[#FAF8F4] p-3">
                <label className="flex items-center justify-between text-xs font-semibold text-[#4B004B] cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Pin className="w-3.5 h-3.5 text-[#9A742A]" /> Pin this post
                  </span>
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => {
                      setIsPinned(e.target.checked);
                      setDirty(true);
                    }}
                  />
                </label>
                {isPinned && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-600">Pin Priority (0 = first)</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={pinOrder}
                      onChange={(e) => {
                        setPinOrder(Number(e.target.value) || 0);
                        setDirty(true);
                      }}
                      className="crm-input w-20 text-xs text-center"
                    />
                  </div>
                )}

                <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer pt-1 border-t border-[#E8DEC8]">
                  <span>Show in Homepage Slideshow</span>
                  <input
                    type="checkbox"
                    checked={showInSlideshow}
                    onChange={(e) => {
                      setShowInSlideshow(e.target.checked);
                      setDirty(true);
                    }}
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer pt-1 border-t border-[#E8DEC8]">
                  <span>Allow Customer Comments</span>
                  <input
                    type="checkbox"
                    checked={commentsEnabled}
                    onChange={(e) => {
                      setCommentsEnabled(e.target.checked);
                      setDirty(true);
                    }}
                  />
                </label>
              </div>
            </section>

            {/* Cover Image */}
            <section className="space-y-2 pt-4 border-t border-[#E8DEC8]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B004B]">Cover Image</h4>
              {coverImageUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[#E8DEC8] aspect-[16/10] bg-[#FAF8F4]">
                  <img src={coverImageUrl} alt="Cover" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setCoverImageUrl("");
                      setDirty(true);
                    }}
                    className="absolute top-2 right-2 rounded-full bg-black/70 p-1 text-white hover:bg-black"
                    aria-label="Remove cover image"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}
              <label className="flex items-center justify-center gap-1.5 cursor-pointer rounded-lg border border-dashed border-[#C9A86A] bg-[#FAF8F4] py-2.5 text-xs font-semibold text-[#4B004B] hover:bg-[#F2E4C6]/40">
                {coverUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{coverUploading ? "Uploading…" : coverImageUrl ? "Replace Cover Image" : "Upload Cover Image"}</span>
                <input type="file" accept="image/*,image/gif,.gif" className="hidden" onChange={handleCoverUpload} disabled={coverUploading} />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCoverInPost}
                  onChange={(e) => {
                    setShowCoverInPost(e.target.checked);
                    setDirty(true);
                  }}
                />
                Show cover hero inside post page
              </label>
            </section>

            {/* Groups / Libraries */}
            <section className="space-y-2.5 pt-4 border-t border-[#E8DEC8]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B004B]">Groups / Libraries</h4>
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#830283] hover:underline"
                >
                  <Plus className="w-3 h-3" /> Create Group
                </button>
              </div>
              {groups.length === 0 ? (
                <p className="text-xs text-slate-400">No groups yet. Click “+ Create Group” to add a library.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {groups.map((g) => {
                    const active = selectedGroupIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGroup(g.id)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "border-[#4B004B] bg-[#4B004B] text-white"
                            : "border-[#E2D6BF] bg-[#FAF8F4] text-[#4B004B] hover:border-[#830283]"
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{g.nameEn}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Connected Products */}
            <section className="space-y-2 pt-4 border-t border-[#E8DEC8]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B004B]">Connect to Products</h4>
              <p className="text-[11px] text-slate-500">
                Linked products appear on this blog post AND this post appears on each linked product page.
              </p>
              <BlogProductSelector
                selected={selectedProducts}
                onChange={(next) => {
                  setSelectedProducts(next);
                  setDirty(true);
                }}
              />
            </section>

            {/* Slug, Excerpt, Author & SEO */}
            <section className="space-y-2.5 pt-4 border-t border-[#E8DEC8]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#4B004B]">Summary & SEO</h4>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">URL Slug</label>
                <input
                  className="crm-input w-full text-xs font-mono"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="auto-generated-from-title"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Author Display Name</label>
                <input
                  className="crm-input w-full text-xs"
                  value={authorName}
                  onChange={(e) => {
                    setAuthorName(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Blooming Buy Editorial"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Excerpt ({activeLang === "bn" ? "বাংলা" : "English"})
                </label>
                <textarea
                  rows={2}
                  className="crm-input w-full text-xs"
                  value={activeLang === "bn" ? excerptBn : excerptEn}
                  onChange={(e) => {
                    if (activeLang === "bn") setExcerptBn(e.target.value);
                    else setExcerptEn(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Leave blank to auto-generate from opening paragraph…"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">SEO Title (optional)</label>
                <input
                  className="crm-input w-full text-xs"
                  value={seoTitle}
                  onChange={(e) => {
                    setSeoTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Defaults to post title"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">SEO Meta Description</label>
                <textarea
                  rows={2}
                  className="crm-input w-full text-xs"
                  value={seoDescription}
                  onChange={(e) => {
                    setSeoDescription(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Defaults to post excerpt"
                />
              </div>
            </section>
          </aside>
        )}
      </div>

      {/* Inline Group Creation Modal (never loses editor draft!) */}
      <BlogGroupModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        onSaved={(newGroup) => {
          onGroupsChanged?.();
          if (newGroup?.id) {
            setSelectedGroupIds((prev) => (prev.includes(newGroup.id) ? prev : [...prev, newGroup.id]));
            setDirty(true);
          }
          toast.success(`Group "${newGroup?.nameEn || ""}" created and attached`);
        }}
      />

      {/* Storefront Preview Modal */}
      <BlogPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        lang={activeLang}
        post={{
          titleEn,
          titleBn,
          excerptEn,
          excerptBn,
          coverImageUrl,
          showCoverInPost,
          isPinned,
          contentHtmlEn: editorEn?.getHTML() || "",
          contentHtmlBn: editorBn?.getHTML() || "",
          products: selectedProducts,
        }}
      />
    </div>
  );
}
