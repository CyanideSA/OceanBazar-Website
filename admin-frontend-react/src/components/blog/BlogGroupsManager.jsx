import React, { useState } from "react";
import { ArrowDown, ArrowUp, Check, Edit2, FolderPlus, Layers, Loader2, Trash2, X } from "lucide-react";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import BlogGroupModal from "./BlogGroupModal";

function ManageGroupPostsModal({ group, allPosts = [], onClose, onSaved }) {
  const toast = useToast();
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (!group?.id) return;
    let cancelled = false;
    setLoading(true);
    adminApi
      .blogGroup(group.id)
      .then((res) => {
        if (cancelled) return;
        const list = res?.group?.posts || [];
        setSelectedIds(list.map((p) => p.id));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [group?.id]);

  if (!group) return null;

  const toggle = (pid) => {
    setSelectedIds((prev) => (prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]));
  };

  const move = (idx, dir) => {
    const next = [...selectedIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSelectedIds(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminApi.setBlogGroupPosts(group.id, selectedIds);
      toast.success("Library posts updated");
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to update group posts");
    } finally {
      setSaving(false);
    }
  };

  const byId = new Map(allPosts.map((p) => [p.id, p]));

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-2xl border border-crm-border bg-crm-bg-alt shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-crm-border">
          <div>
            <h3 className="text-base font-bold text-crm-text-bright">Manage Posts in “{group.nameEn}”</h3>
            <p className="text-xs text-crm-text-dim">Select posts and arrange their order inside this library.</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-crm-bg-hover">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[68vh] overflow-y-auto space-y-4">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-[#4B004B]" />
            </div>
          ) : (
            <>
              {selectedIds.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase text-[#4B004B]">Ordered in Library ({selectedIds.length})</p>
                  {selectedIds.map((pid, idx) => {
                    const post = byId.get(pid);
                    return (
                      <div key={pid} className="flex items-center justify-between gap-2 rounded-lg border border-[#E2D6BF] bg-[#FAF8F4] px-3 py-2">
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {idx + 1}. {post?.titleEn || pid}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-white disabled:opacity-30">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => move(idx, 1)} disabled={idx === selectedIds.length - 1} className="p-1 rounded hover:bg-white disabled:opacity-30">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => toggle(pid)} className="p-1 rounded text-red-600 hover:bg-red-50">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase text-crm-text-dim">All Blog Posts</p>
                {allPosts.length === 0 ? (
                  <p className="text-xs text-crm-text-dim">No posts created yet.</p>
                ) : (
                  <div className="divide-y divide-crm-border rounded-xl border border-crm-border overflow-hidden">
                    {allPosts.map((p) => {
                      const active = selectedIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggle(p.id)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors ${
                            active ? "bg-[#F5EEF7]" : "bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{p.titleEn}</p>
                            <p className="text-[11px] text-slate-500 capitalize">{p.status}</p>
                          </div>
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-md border ${
                              active ? "bg-[#4B004B] border-[#4B004B] text-white" : "border-slate-300"
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-crm-border">
          <button type="button" onClick={onClose} className="crm-btn px-4 py-2 text-xs">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B004B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6A036A] disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Library Posts
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BlogGroupsManager({ groups = [], allPosts = [], canEdit = true, onRefresh }) {
  const toast = useToast();
  const [modalGroup, setModalGroup] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [managePostsGroup, setManagePostsGroup] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const handleReorder = async (index, dir) => {
    const next = [...groups];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    try {
      await adminApi.reorderBlogGroups(next.map((g) => g.id));
      onRefresh?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Reorder failed");
    }
  };

  const handleDelete = async (group) => {
    if (!window.confirm(`Delete group "${group.nameEn}"? Posts inside it will NOT be deleted.`)) return;
    setBusyId(group.id);
    try {
      await adminApi.deleteBlogGroup(group.id);
      toast.success("Group deleted");
      onRefresh?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to delete group");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-crm-text-bright">Post Groups / Libraries</h3>
          <p className="text-xs text-crm-text-dim">Group posts into browsable collections (e.g. Skincare Guides, Bridal Looks, Product Deep Dives).</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setModalGroup(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B004B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#6A036A]"
          >
            <FolderPlus className="w-4 h-4" /> New Group / Library
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="crm-card p-10 text-center space-y-2">
          <Layers className="w-8 h-8 mx-auto text-[#9A742A]" />
          <p className="text-sm font-bold text-crm-text-bright">No post groups created yet</p>
          <p className="text-xs text-crm-text-dim">Create your first group to organize posts into curated libraries on Blooming Blog.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groups.map((g, idx) => (
            <div key={g.id} className="crm-card overflow-hidden flex flex-col">
              <div
                className="h-28 relative bg-[#FAF8F4] border-b border-crm-border flex items-end p-3"
                style={
                  g.coverImageUrl
                    ? { backgroundImage: `linear-gradient(to top, rgba(31,22,33,0.75), rgba(31,22,33,0.15)), url(${g.coverImageUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
                    : { background: `linear-gradient(135deg, ${g.color || "#4B004B"} 0%, #830283 100%)` }
                }
              >
                <div className="min-w-0 text-white">
                  <p className="text-sm font-bold truncate">{g.nameEn}</p>
                  {g.nameBn && <p className="text-xs text-white/85 truncate">{g.nameBn}</p>}
                </div>
                <span className="ml-auto rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#4B004B] shrink-0">
                  {g.postCount || 0} posts
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1">
                  <p className="text-xs text-crm-text-dim line-clamp-2">{g.descriptionEn || "No description"}</p>
                  <p className="text-[11px] font-mono text-slate-400">/blog/group/{g.slug}</p>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-crm-border">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorder(idx, -1)}
                        className="p-1.5 rounded-md border border-crm-border hover:bg-crm-bg-hover disabled:opacity-30"
                        title="Move left/up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === groups.length - 1}
                        onClick={() => handleReorder(idx, 1)}
                        className="p-1.5 rounded-md border border-crm-border hover:bg-crm-bg-hover disabled:opacity-30"
                        title="Move right/down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setManagePostsGroup(g)}
                        className="rounded-md border border-[#E2D6BF] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#4B004B] hover:bg-[#F2E4C6]"
                      >
                        Manage Posts
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModalGroup(g);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-md border border-crm-border hover:bg-crm-bg-hover"
                        title="Edit group"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => handleDelete(g)}
                        className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                        title="Delete group"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <BlogGroupModal
        open={modalOpen}
        initialGroup={modalGroup}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          toast.success(modalGroup?.id ? "Group updated" : "Group created");
          onRefresh?.();
        }}
      />

      <ManageGroupPostsModal
        group={managePostsGroup}
        allPosts={allPosts}
        onClose={() => setManagePostsGroup(null)}
        onSaved={() => onRefresh?.()}
      />
    </div>
  );
}
