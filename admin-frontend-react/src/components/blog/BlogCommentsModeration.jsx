import React, { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, MessageSquare, Reply, Search, ShieldCheck, Trash2 } from "lucide-react";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";

export default function BlogCommentsModeration({ canEdit = true, onRefreshCounts }) {
  const toast = useToast();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [submittingId, setSubmittingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.blogComments({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 50,
      });
      setComments(res?.comments || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load comments");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(load, search.trim() ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const handleToggleStatus = async (c) => {
    const nextStatus = c.status === "hidden" ? "visible" : "hidden";
    setSubmittingId(c.id);
    try {
      await adminApi.setBlogCommentStatus(c.id, nextStatus);
      toast.success(nextStatus === "hidden" ? "Comment hidden from storefront" : "Comment restored");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Status update failed");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Permanently delete this comment and its replies?")) return;
    setSubmittingId(id);
    try {
      await adminApi.deleteBlogComment(id);
      toast.success("Comment deleted");
      load();
      onRefreshCounts?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to delete comment");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleReplySubmit = async (e, commentId) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSubmittingId(commentId);
    try {
      await adminApi.replyBlogComment(commentId, replyText.trim());
      toast.success("Official Blooming Buy reply posted");
      setReplyingId(null);
      setReplyText("");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to post reply");
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-crm-text-bright">Customer Comments Moderation</h3>
          <p className="text-xs text-crm-text-dim">
            Logged-in storefront customers can comment on posts. Reply officially as Blooming Buy, hide, or delete spam.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              className="crm-input pl-8 text-xs w-52"
              placeholder="Search comments or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="crm-input text-xs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All status</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-[#4B004B]" />
        </div>
      ) : comments.length === 0 ? (
        <div className="crm-card p-10 text-center space-y-2">
          <MessageSquare className="w-8 h-8 mx-auto text-[#9A742A]" />
          <p className="text-sm font-bold text-crm-text-bright">No customer comments yet</p>
          <p className="text-xs text-crm-text-dim">Comments posted by logged-in customers on Blooming Blog will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <div key={c.id} className={`crm-card p-4 space-y-3 ${c.status === "hidden" ? "opacity-70 bg-slate-50" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-crm-text-bright">{c.authorName}</span>
                    {c.customerEmail && <span className="text-[11px] text-crm-text-dim">({c.customerEmail})</span>}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        c.status === "hidden" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-crm-text-dim">
                    On post: <strong className="text-[#4B004B]">{c.post?.titleEn || c.postId}</strong> ·{" "}
                    {new Date(c.createdAt).toLocaleString()}
                  </p>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId((cur) => (cur === c.id ? null : c.id));
                        setReplyText("");
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2D6BF] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#4B004B] hover:bg-[#F2E4C6]"
                    >
                      <Reply className="w-3.5 h-3.5" /> Reply
                    </button>
                    <button
                      type="button"
                      disabled={submittingId === c.id}
                      onClick={() => handleToggleStatus(c)}
                      className="inline-flex items-center gap-1 rounded-md border border-crm-border px-2.5 py-1 text-xs font-semibold hover:bg-crm-bg-hover"
                    >
                      {c.status === "hidden" ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {c.status === "hidden" ? "Unhide" : "Hide"}
                    </button>
                    <button
                      type="button"
                      disabled={submittingId === c.id}
                      onClick={() => handleDelete(c.id)}
                      className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                      title="Delete comment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{c.body}</p>

              {/* Existing Replies */}
              {Array.isArray(c.replies) && c.replies.length > 0 && (
                <div className="pl-4 border-l-2 border-[#C9A86A] space-y-2">
                  {c.replies.map((r) => (
                    <div key={r.id} className="rounded-lg bg-[#FAF8F4] border border-[#E8DEC8] p-2.5 flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#830283]" />
                          <span className="text-xs font-bold text-[#4B004B]">{r.authorName || "Blooming Buy"}</span>
                          <span className="rounded-full bg-[#4B004B] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                            Official
                          </span>
                          <span className="text-[10px] text-slate-400">{new Date(r.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap">{r.body}</p>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          className="p-1 rounded text-red-600 hover:bg-red-50 shrink-0"
                          title="Delete reply"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Inline Admin Reply Box */}
              {replyingId === c.id && (
                <form onSubmit={(e) => handleReplySubmit(e, c.id)} className="pt-2 space-y-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write an official Blooming Buy reply…"
                    className="crm-input w-full text-xs"
                    autoFocus
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button type="button" onClick={() => setReplyingId(null)} className="crm-btn px-3 py-1 text-xs">
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingId === c.id || !replyText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B004B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#6A036A] disabled:opacity-50"
                    >
                      {submittingId === c.id && <Loader2 className="w-3 h-3 animate-spin" />}
                      Post Official Reply
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
