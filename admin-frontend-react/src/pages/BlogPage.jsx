import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Package,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { adminApi } from "../lib/api";
import { getAdminUser } from "../lib/auth";
import { hasPermission } from "../auth/permissionMatrix";
import { useToast } from "../components/ToastProvider";
import BlogEditor from "../components/blog/BlogEditor";
import BlogGroupsManager from "../components/blog/BlogGroupsManager";
import BlogCommentsModeration from "../components/blog/BlogCommentsModeration";

const STOREFRONT_BASE = (import.meta.env.VITE_STOREFRONT_URL || "https://bloomingbuy.shop").replace(/\/$/, "");

function ReorderPinnedModal({ open, pinnedPosts = [], onClose, onSaved }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setItems(pinnedPosts);
  }, [open, pinnedPosts]);

  if (!open) return null;

  const move = (idx, dir) => {
    const next = [...items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminApi.reorderPinnedBlogPosts(items.map((p) => p.id));
      toast.success("Pinned posts order updated");
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to reorder pins");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-crm-border bg-crm-bg-alt shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-crm-border">
          <div>
            <h3 className="text-base font-bold text-crm-text-bright">Reorder Pinned Posts</h3>
            <p className="text-xs text-crm-text-dim">Controls priority in both the Homepage Slideshow and Blooming Blog hub.</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-crm-bg-hover">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2 max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-xs text-crm-text-dim text-center py-6">No pinned posts yet.</p>
          ) : (
            items.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E2D6BF] bg-[#FAF8F4] px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#4B004B] text-[11px] font-bold text-white shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 truncate">{p.titleEn || p.titleBn}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" disabled={idx === 0} onClick={() => move(idx, -1)} className="p-1.5 rounded bg-white border border-crm-border disabled:opacity-30">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" disabled={idx === items.length - 1} onClick={() => move(idx, 1)} className="p-1.5 rounded bg-white border border-crm-border disabled:opacity-30">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-crm-border">
          <button type="button" onClick={onClose} className="crm-btn px-4 py-2 text-xs">Cancel</button>
          <button
            type="button"
            disabled={saving || items.length === 0}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B004B] px-4 py-2 text-xs font-bold text-white hover:bg-[#6A036A] disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Pin Order
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BlogPage() {
  const toast = useToast();
  const admin = getAdminUser();
  const canEdit = hasPermission(admin?.role, "blog", "edit");

  const [tab, setTab] = useState("posts"); // posts | groups | comments
  const [editingPostId, setEditingPostId] = useState(null); // null = list, "new" = new post, <id> = edit
  const [posts, setPosts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [kpis, setKpis] = useState({ total: 0, published: 0, drafts: 0, pinned: 0, groups: 0, comments: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [pinReorderOpen, setPinReorderOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [postsRes, groupsRes] = await Promise.all([
        adminApi.blogPosts({
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(groupFilter ? { groupId: groupFilter } : {}),
          ...(pinnedOnly ? { pinned: 1 } : {}),
          limit: 60,
        }),
        adminApi.blogGroups(),
      ]);
      setPosts(postsRes?.posts || []);
      if (postsRes?.kpis) setKpis(postsRes.kpis);
      setGroups(groupsRes?.groups || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load Blooming Blog data");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, groupFilter, pinnedOnly, toast]);

  useEffect(() => {
    const t = setTimeout(loadAll, search.trim() ? 250 : 0);
    return () => clearTimeout(t);
  }, [loadAll, search]);

  const handleTogglePin = async (post) => {
    try {
      await adminApi.toggleBlogPostPin(post.id, { isPinned: !post.isPinned });
      toast.success(post.isPinned ? "Post unpinned" : "Post pinned to top");
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to update pin");
    }
  };

  const handleDuplicate = async (post) => {
    try {
      await adminApi.duplicateBlogPost(post.id);
      toast.success("Post duplicated as draft");
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Duplicate failed");
    }
  };

  const handleDelete = async (post) => {
    if (!window.confirm(`Delete "${post.titleEn || post.titleBn}" permanently?`)) return;
    try {
      await adminApi.deleteBlogPost(post.id);
      toast.success("Post deleted");
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Delete failed");
    }
  };

  if (editingPostId) {
    return (
      <BlogEditor
        postId={editingPostId === "new" ? null : editingPostId}
        groups={groups}
        onGroupsChanged={loadAll}
        onSaved={() => loadAll()}
        onBack={() => {
          setEditingPostId(null);
          loadAll();
        }}
      />
    );
  }

  const pinnedPosts = posts.filter((p) => p.isPinned).sort((a, b) => (a.pinOrder ?? 0) - (b.pinOrder ?? 0));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-crm-text-bright flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#830283]" /> Blooming Blog Studio
          </h1>
          <p className="text-xs text-crm-text-dim">
            Write Word/Docs-style editorial posts with photos, videos & YouTube embeds, pin posts, organize libraries, connect products, and moderate comments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`${STOREFRONT_BASE}/en/blog`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-crm-border bg-crm-bg-alt px-3 py-2 text-xs font-semibold text-crm-text-bright hover:bg-crm-bg-hover"
          >
            View Storefront Blog <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditingPostId("new")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#830283] px-4 py-2 text-xs font-bold text-white hover:bg-[#6A036A] shadow-sm"
            >
              <Plus className="w-4 h-4" /> New Blog Post
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Posts", val: kpis.total, accent: "text-[#4B004B]" },
          { label: "Published", val: kpis.published, accent: "text-emerald-700" },
          { label: "Drafts", val: kpis.drafts, accent: "text-amber-700" },
          { label: "Pinned", val: kpis.pinned, accent: "text-[#9A742A]" },
          { label: "Groups / Libraries", val: kpis.groups, accent: "text-[#830283]" },
          { label: "Customer Comments", val: kpis.comments, accent: "text-sky-700" },
        ].map((k) => (
          <div key={k.label} className="crm-card px-4 py-3">
            <p className="text-[11px] font-semibold text-crm-text-dim">{k.label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${k.accent}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-crm-border pb-2">
        {[
          { id: "posts", label: `Posts (${kpis.total})`, icon: BookOpen },
          { id: "groups", label: `Groups / Libraries (${groups.length})`, icon: Layers },
          { id: "comments", label: `Customer Comments (${kpis.comments})`, icon: MessageSquare },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              tab === t.id
                ? "bg-[#4B004B] text-white"
                : "text-crm-text-dim hover:bg-crm-bg-hover hover:text-crm-text-bright"
            }`}
          >
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "groups" ? (
        <BlogGroupsManager groups={groups} allPosts={posts} canEdit={canEdit} onRefresh={loadAll} />
      ) : tab === "comments" ? (
        <BlogCommentsModeration canEdit={canEdit} onRefreshCounts={loadAll} />
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  className="crm-input pl-8 text-xs w-56"
                  placeholder="Search posts by title or slug…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select className="crm-input text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All status</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
              <select className="crm-input text-xs" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                <option value="">All groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.nameEn}</option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-crm-text-bright cursor-pointer px-2">
                <input type="checkbox" checked={pinnedOnly} onChange={(e) => setPinnedOnly(e.target.checked)} />
                Pinned only
              </label>
            </div>

            {canEdit && pinnedPosts.length > 1 && (
              <button
                type="button"
                onClick={() => setPinReorderOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9A86A] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#4B004B] hover:bg-[#F2E4C6]"
              >
                <Pin className="w-3.5 h-3.5 text-[#9A742A]" /> Reorder Pinned ({pinnedPosts.length})
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-14">
              <Loader2 className="w-7 h-7 animate-spin text-[#4B004B]" />
            </div>
          ) : posts.length === 0 ? (
            <div className="crm-card p-12 text-center space-y-3">
              <BookOpen className="w-10 h-10 mx-auto text-[#9A742A]" />
              <p className="text-base font-bold text-crm-text-bright">Start your first Blooming Blog post</p>
              <p className="text-xs text-crm-text-dim max-w-md mx-auto">
                Publish guides, tutorials, and product stories with photos, videos, YouTube embeds, flexible media layouts, and direct product links.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setEditingPostId("new")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#830283] px-4 py-2 text-xs font-bold text-white hover:bg-[#6A036A]"
                >
                  <Plus className="w-4 h-4" /> Write First Post
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="crm-card p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5 hover:border-[#C9A86A] transition-colors"
                >
                  {/* Cover Thumbnail */}
                  <div
                    onClick={() => canEdit && setEditingPostId(p.id)}
                    className="h-20 w-32 rounded-xl overflow-hidden bg-[#FAF8F4] border border-crm-border shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    {p.coverImageUrl ? (
                      <img src={p.coverImageUrl} alt={p.titleEn} className="h-full w-full object-cover" />
                    ) : (
                      <BookOpen className="w-6 h-6 text-[#9A742A]/60" />
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p.status === "published"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "archived"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.status}
                      </span>
                      {p.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E4C6] px-2 py-0.5 text-[10px] font-bold text-[#4B004B]">
                          <Pin className="w-2.5 h-2.5" /> Pinned #{(p.pinOrder ?? 0) + 1}
                        </span>
                      )}
                      {p.showInSlideshow && (
                        <span className="rounded-full bg-[#F5EEF7] px-2 py-0.5 text-[10px] font-semibold text-[#830283]">
                          Slideshow
                        </span>
                      )}
                      {(p.groups || []).map((g) => (
                        <span
                          key={g.id}
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: g.color || "#4B004B" }}
                        >
                          {g.nameEn}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingPostId(p.id)}
                      className="text-left block w-full text-sm font-bold text-crm-text-bright hover:text-[#830283] truncate"
                    >
                      {p.titleEn || p.titleBn}
                    </button>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-crm-text-dim">
                      <span className="inline-flex items-center gap-1">
                        <ImageIcon className="w-3 h-3" /> {p.imageCount || 0} photos
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Video className="w-3 h-3" /> {p.videoCount || 0} videos
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Package className="w-3 h-3" /> {p.productCount || 0} products
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" /> {p.commentCount || 0} comments
                      </span>
                      <span>{p.viewCount || 0} views</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleTogglePin(p)}
                        className={`p-2 rounded-lg border text-xs ${
                          p.isPinned
                            ? "border-[#C9A86A] bg-[#F2E4C6] text-[#4B004B]"
                            : "border-crm-border hover:bg-crm-bg-hover text-slate-600"
                        }`}
                        title={p.isPinned ? "Unpin post" : "Pin post"}
                      >
                        {p.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingPostId(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#4B004B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6A036A]"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    {p.status === "published" && (
                      <a
                        href={`${STOREFRONT_BASE}/en/blog/${p.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg border border-crm-border hover:bg-crm-bg-hover text-slate-600"
                        title="View live on storefront"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(p)}
                          className="p-2 rounded-lg border border-crm-border hover:bg-crm-bg-hover text-slate-600"
                          title="Duplicate as draft"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ReorderPinnedModal
        open={pinReorderOpen}
        pinnedPosts={pinnedPosts}
        onClose={() => setPinReorderOpen(false)}
        onSaved={loadAll}
      />
    </div>
  );
}
