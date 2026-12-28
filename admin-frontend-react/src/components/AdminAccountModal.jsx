import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiLock, FiSave, FiUser, FiX } from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "./ToastProvider";
import AdminProfileAvatar from "./AdminProfileAvatar";
import AdminAppDownloadBadges from "./AdminAppDownloadBadges";

export default function AdminAccountModal({ open, onClose, admin, onAdminUpdate }) {
  const toast = useToast();
  const [tab, setTab] = useState("profile");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(admin?.name || "");
  const [username, setUsername] = useState(admin?.username || "");
  const [email, setEmail] = useState(admin?.email || "");
  const [chatGreeting, setChatGreeting] = useState(admin?.chatGreeting || "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!open) return;
    setTab("profile");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setLoading(true);
    adminApi
      .getMyProfile()
      .then((res) => {
        const p = res?.admin || admin || {};
        setName(p.name || "");
        setUsername(p.username || "");
        setEmail(p.email || "");
        setChatGreeting(p.chatGreeting || "");
      })
      .catch(() => {
        setName(admin?.name || "");
        setUsername(admin?.username || "");
        setEmail(admin?.email || "");
        setChatGreeting(admin?.chatGreeting || "");
      })
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
      toast.error("Username must be 3–40 characters (letters, numbers, ., _, -).");
      return;
    }
    setSaving(true);
    try {
      const res = await adminApi.updateMyProfile({
        name: name.trim(),
        username: cleanUser,
        email: email.trim(),
        chatGreeting: chatGreeting.trim(),
      });
      if (res?.admin) {
        onAdminUpdate?.({ ...admin, ...res.admin });
      }
      toast.success("Account details updated!");
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to update account details");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error("Enter both current and new password.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await adminApi.changeMyPassword({ currentPassword, newPassword });
      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to change password");
    } finally {
      setSaving(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="My Account Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-crm-border bg-crm-bg-alt shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-crm-border bg-[#4B004B] px-5 py-4 text-white shrink-0">
          <div>
            <h2 className="text-base font-bold">My Account Settings</h2>
            <p className="text-xs text-white/80">
              Update your username, profile details, photo & password
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
            aria-label="Close account modal"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-crm-border px-5 pt-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-bold transition ${
              tab === "profile"
                ? "border-crm-primary text-crm-primary"
                : "border-transparent text-crm-text-dim hover:text-crm-text-bright"
            }`}
          >
            <FiUser size={14} /> Profile & Username
          </button>
          <button
            type="button"
            onClick={() => setTab("password")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-bold transition ${
              tab === "password"
                ? "border-crm-primary text-crm-primary"
                : "border-transparent text-crm-text-dim hover:text-crm-text-bright"
            }`}
          >
            <FiLock size={14} /> Change Password
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-b-2 border-crm-primary" />
            </div>
          ) : tab === "profile" ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4 rounded-xl border border-crm-border bg-crm-bg p-3.5">
                <AdminProfileAvatar admin={admin} onUpdated={onAdminUpdate} size="w-14 h-14" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-crm-text-bright truncate">{name || admin?.name}</p>
                  <p className="text-xs text-crm-text-dim">
                    @{username || admin?.username} ·{" "}
                    <span className="uppercase font-semibold text-crm-primary">{admin?.roleLabel || admin?.role}</span>
                  </p>
                  <p className="mt-1 text-[11px] text-crm-text-muted">
                    Click avatar to upload new photo or ✕ to remove
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Full Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="crm-input w-full text-sm"
                  placeholder="Your full name"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Username *</label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="crm-input w-full text-sm font-mono"
                  placeholder="e.g. blooming_admin"
                />
                <p className="mt-1 text-[11px] text-crm-text-muted">
                  3–40 characters: letters, numbers, dots (.), underscores (_), or hyphens (-). Used to sign in.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Email Address *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="crm-input w-full text-sm"
                  placeholder="you@bloomingbuy.shop"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Live Chat Greeting (Optional)</label>
                <textarea
                  rows={2}
                  value={chatGreeting}
                  onChange={(e) => setChatGreeting(e.target.value)}
                  className="crm-input w-full text-sm"
                  placeholder="Hi! Welcome to Blooming Buy, how can I help you today?"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="crm-btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B004B] px-5 py-2.5 text-xs font-bold text-white shadow hover:brightness-110 disabled:opacity-60"
                >
                  <FiSave size={14} /> {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Current Password *</label>
                <input
                  required
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="crm-input w-full text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">New Password (min 6 chars) *</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="crm-input w-full text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-crm-text-dim mb-1">Confirm New Password *</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="crm-input w-full text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="crm-btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B004B] px-5 py-2.5 text-xs font-bold text-white shadow hover:brightness-110 disabled:opacity-60"
                >
                  <FiLock size={14} /> {saving ? "Updating…" : "Update Password"}
                </button>
              </div>
            </form>
          )}

          {/* Admin CRM Mobile App Download Badges */}
          <div className="border-t border-crm-border pt-4">
            <AdminAppDownloadBadges dark compact />
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
