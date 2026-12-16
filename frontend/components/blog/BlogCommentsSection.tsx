'use client';

import { useCallback, useEffect, useState } from 'react';
import { Edit2, Loader2, LogIn, MessageSquare, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { blogApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import type { BlogCommentItem } from '@/lib/blog';

interface BlogCommentsSectionProps {
  slug: string;
  locale: string;
  commentsEnabled?: boolean;
}

export default function BlogCommentsSection({
  slug,
  locale,
  commentsEnabled = true,
}: BlogCommentsSectionProps) {
  const isBn = locale === 'bn';
  const { user, isAuthenticated } = useAuthStore();
  const { setLoginDialogOpen } = useUIStore();

  const [comments, setComments] = useState<BlogCommentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(commentsEnabled);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await blogApi.comments(slug, { limit: 30 });
      const data = res?.data;
      setComments(Array.isArray(data?.comments) ? data.comments : []);
      setTotal(Number(data?.pagination?.total ?? data?.comments?.length ?? 0));
      if (typeof data?.commentsEnabled === 'boolean') setEnabled(data.commentsEnabled);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadComments();
  }, [loadComments, isAuthenticated]);

  if (!enabled) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await blogApi.addComment(slug, trimmed);
      const created = res?.data?.comment;
      if (created) {
        setComments((prev) => [created, ...prev]);
        setTotal((t) => t + 1);
      } else {
        await loadComments();
      }
      setBody('');
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          (isBn ? 'মন্তব্য পোস্ট করা যায়নি। আবার চেষ্টা করুন।' : 'Could not post comment. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editBody.trim();
    if (!trimmed) return;
    setBusyId(commentId);
    try {
      await blogApi.updateComment(commentId, trimmed);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, body: trimmed, updatedAt: new Date().toISOString() } : c))
      );
      setEditingId(null);
      setEditBody('');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not update comment');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (commentId: string) => {
    setBusyId(commentId);
    try {
      await blogApi.deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setTotal((t) => Math.max(0, t - 1));
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not delete comment');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="comments"
      data-bb-blog-comments="1"
      className="mt-12 rounded-3xl border border-[#E8DEC8] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0E7D6] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FAF8F4] text-[#4B004B] border border-[#E8DEC8]">
            <MessageSquare className="h-5 w-5 text-[#830283]" />
          </span>
          <div>
            <h2 className="font-serif text-xl font-bold text-[#4B004B]">
              {isBn ? 'কাস্টমার মন্তব্য' : 'Customer Comments'} ({total})
            </h2>
            <p className="text-xs text-[#6C5775]">
              {isBn
                ? 'লগ-ইন করা কাস্টমাররা প্রশ্ন বা মতামত শেয়ার করতে পারবেন।'
                : 'Registered Blooming Buy customers can share questions and thoughts.'}
            </p>
          </div>
        </div>
      </div>

      {/* Composer: Auth-gated (View-only for visitors) */}
      {isAuthenticated && user ? (
        <form onSubmit={handleSubmit} className="mb-8 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4B004B]">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#4B004B] text-[11px] font-bold text-white">
              {(user.name || 'C').slice(0, 1).toUpperCase()}
            </span>
            <span>
              {isBn ? `${user.name} হিসেবে মন্তব্য করুন` : `Commenting as ${user.name}`}
            </span>
          </div>
          <textarea
            rows={3}
            maxLength={1500}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (error) setError('');
            }}
            placeholder={
              isBn
                ? 'আপনার মতামত বা প্রশ্ন লিখুন…'
                : 'Write your comment or question about this post…'
            }
            className="w-full rounded-2xl border border-[#DFD2BA] bg-[#FAF8F4] px-4 py-3 text-sm text-[#1F1621] placeholder:text-[#7D6B85] focus:border-[#830283] focus:bg-white focus:outline-none"
            style={isBn ? { lineHeight: 1.7 } : undefined}
          />
          {error && <p className="text-xs font-medium text-[#BE123C]">{error}</p>}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#7D6B85]">{body.length}/1500</span>
            <button
              type="submit"
              disabled={submitting || !body.trim()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#830283] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#4B004B] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isBn ? 'মন্তব্য পোস্ট করুন' : 'Post Comment'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-8 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#E8DEC8] bg-[#FAF8F4] p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <p className="text-sm font-bold text-[#4B004B]">
              {isBn ? 'মন্তব্য করতে সাইন ইন করুন' : 'Sign in to join the conversation'}
            </p>
            <p className="mt-0.5 text-xs text-[#5C4D68]">
              {isBn
                ? 'ভিজিটররা সব মন্তব্য পড়তে পারবেন; মন্তব্য করতে আপনার ব্লুমিং বাই অ্যাকাউন্টে লগ-ইন করুন।'
                : 'Visitors can read all comments. Sign in to your Blooming Buy account to post a comment.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLoginDialogOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-[#4B004B] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#830283]"
          >
            <LogIn className="h-4 w-4" />
            <span>{isBn ? 'সাইন ইন করুন' : 'Sign in to comment'}</span>
          </button>
        </div>
      )}

      {/* Comments List */}
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-[#4B004B]" />
        </div>
      ) : comments.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#6C5775]">
          {isBn ? 'এখনও কোনো মন্তব্য নেই। প্রথম মন্তব্যটি আপনিই করুন!' : 'No comments yet. Be the first to share your thoughts!'}
        </p>
      ) : (
        <div className="space-y-4">
          {comments.map((c) => (
            <div key={c.id} className="rounded-2xl border border-[#F0E7D6] bg-[#FAF8F4]/70 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {c.avatarUrl ? (
                    <img src={c.avatarUrl} alt={c.authorName} className="h-9 w-9 rounded-full object-cover border border-[#E8DEC8]" />
                  ) : (
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#4B004B]/10 text-xs font-bold text-[#4B004B]">
                      {(c.authorName || 'C').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-bold text-[#4B004B]">{c.authorName}</p>
                    <p className="text-[11px] text-[#7D6B85]">
                      {new Date(c.createdAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                {c.isOwner && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditBody(c.body);
                      }}
                      aria-label={isBn ? 'সম্পাদনা' : 'Edit comment'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#5C4D68] hover:bg-white hover:text-[#4B004B]"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleDelete(c.id)}
                      aria-label={isBn ? 'মুছে ফেলুন' : 'Delete comment'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#BE123C] hover:bg-red-50 disabled:opacity-40"
                    >
                      {busyId === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  </div>
                )}
              </div>

              {editingId === c.id ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2BA] bg-white px-3 py-2 text-sm text-[#1F1621] focus:border-[#830283] focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#DFD2BA] bg-white px-3.5 text-xs font-semibold text-[#5C4D68]"
                    >
                      <X className="h-3.5 w-3.5" /> {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id || !editBody.trim()}
                      onClick={() => handleSaveEdit(c.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#4B004B] px-4 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {busyId === c.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {isBn ? 'সংরক্ষণ করুন' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : (
                <p
                  className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#2D1E33]"
                  style={isBn ? { lineHeight: 1.75 } : undefined}
                >
                  {c.body}
                </p>
              )}

              {/* Official Blooming Buy Replies */}
              {Array.isArray(c.replies) && c.replies.length > 0 && (
                <div className="mt-4 space-y-2.5 border-l-2 border-[#C9A86A] pl-4">
                  {c.replies.map((reply) => (
                    <div key={reply.id} className="rounded-xl border border-[#E8DEC8] bg-white p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#830283]" />
                        <span className="text-xs font-bold text-[#4B004B]">
                          {reply.authorName || 'Blooming Buy'}
                        </span>
                        <span className="rounded-full bg-[#4B004B] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          {isBn ? 'অফিশিয়াল' : 'Official'}
                        </span>
                        <span className="text-[11px] text-[#7D6B85]">
                          {new Date(reply.createdAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <p
                        className="mt-1.5 whitespace-pre-wrap text-sm text-[#2D1E33]"
                        style={isBn ? { lineHeight: 1.7 } : undefined}
                      >
                        {reply.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
