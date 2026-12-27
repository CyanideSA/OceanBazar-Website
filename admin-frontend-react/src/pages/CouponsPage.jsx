import React, { useState, useEffect, useMemo, useCallback } from "react";
import { FiTag, FiSearch, FiRefreshCw, FiPlus, FiTrendingUp, FiCheckCircle, FiX, FiTrash2, FiEdit2 } from "react-icons/fi";
import { hasPermission } from "../auth/permissionMatrix";
import { getAdminUser } from "../lib/auth";
import { couponService } from "../services/couponService";
import { useToast } from "../components/ToastProvider";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

function toLocalDatetimeInput(dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function emptyCouponForm() {
  return {
    code: "",
    type: "percent",
    value: "",
    minOrder: "",
    maxUses: "",
    maxUsesPerUser: "",
    loggedInOnly: false,
    startsAt: toLocalDatetimeInput(new Date()),
    expiresAt: "",
    active: true,
  };
}

function describeCoupon(c) {
  if (c.name) return c.name;
  if (c.type === "percent" || c.type === "percentage") return `${c.value}% Percentage Discount`;
  if (c.type === "free_shipping") return "Free Delivery Offer";
  if (c.type === "free_vat") return "VAT Waived Offer";
  if (c.type === "free_service") return "Free Service Fee";
  if (c.type === "free_fees") return "All Extra Fees Waived";
  return `৳${c.value} Flat Discount`;
}

export default function CouponsPage() {
  const toast = useToast();
  const adminRole = useMemo(() => String(getAdminUser()?.role || "STAFF").toUpperCase(), []);
  const canEdit = hasPermission(adminRole, "coupons", "edit");

  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyCouponForm);
  const [saving, setSaving] = useState(false);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await couponService.list();
      setCoupons(Array.isArray(res) ? res : res?.coupons || res?.items || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to fetch coupons");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const filteredCoupons = useMemo(() => {
    return coupons.filter((c) => {
      const matchesTab = activeTab === "all" || (activeTab === "active" ? c.active : !c.active);
      const matchesSearch =
        !search || `${c.code} ${describeCoupon(c)}`.toLowerCase().includes(search.toLowerCase());
      return matchesTab && matchesSearch;
    });
  }, [coupons, activeTab, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyCouponForm());
    setModalMode("create");
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      code: c.code || "",
      type: c.type === "percentage" ? "percent" : c.type || "percent",
      value: c.type === "free_shipping" ? "0" : String(c.value ?? ""),
      minOrder: c.minOrder ? String(c.minOrder) : "",
      maxUses: c.maxUses ? String(c.maxUses) : "",
      maxUsesPerUser: c.maxUsesPerUser ? String(c.maxUsesPerUser) : "",
      loggedInOnly: Boolean(c.loggedInOnly),
      startsAt: toLocalDatetimeInput(c.startsAt),
      expiresAt: c.expiresAt ? toLocalDatetimeInput(c.expiresAt) : "",
      active: c.active !== false,
    });
    setModalMode("edit");
  };

  const toggleActive = async (id, currentStatus) => {
    if (!canEdit) return;
    try {
      await couponService.update(id, { active: !currentStatus });
      setCoupons((prev) => prev.map((c) => (c.id === id ? { ...c, active: !currentStatus } : c)));
      toast.success(currentStatus ? "Coupon deactivated" : "Coupon activated");
    } catch (err) {
      toast.error(err?.response?.data?.error || "Status update failed");
    }
  };

  const isFreeShip = form.type === "free_shipping";
  const canSubmit = Boolean(form.code.trim()) && (isFreeShip || form.value !== "") && Boolean(form.startsAt);

  async function handleSave() {
    if (!canSubmit || saving) return;
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: isFreeShip ? 0 : Number(form.value),
        minOrder: form.minOrder !== "" ? Number(form.minOrder) : 0,
        maxUses: form.maxUses !== "" ? Number(form.maxUses) : null,
        maxUsesPerUser: form.maxUsesPerUser !== "" ? Number(form.maxUsesPerUser) : null,
        loggedInOnly: Boolean(form.loggedInOnly),
        startsAt: new Date(form.startsAt).toISOString(),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        active: Boolean(form.active),
      };
      if (modalMode === "edit" && editingId != null) {
        await couponService.update(editingId, payload);
        toast.success(`Coupon "${payload.code}" updated`);
      } else {
        await couponService.create(payload);
        toast.success(`Coupon "${payload.code}" created`);
      }
      setModalMode(null);
      setEditingId(null);
      setForm(emptyCouponForm());
      await fetchCoupons();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save coupon");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c) {
    const confirmed = window.confirm(
      `Delete coupon "${c.code}"? (If it was used on past orders it will be deactivated instead.)`
    );
    if (!confirmed) return;
    try {
      const res = await couponService.delete(c.id);
      if (res?.deleted) {
        setCoupons((prev) => prev.filter((item) => item.id !== c.id));
        toast.success("Coupon deleted");
      } else {
        setCoupons((prev) => prev.map((item) => (item.id === c.id ? { ...item, active: false } : item)));
        toast.success(res?.message || "Coupon deactivated");
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to delete coupon");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-primary-dim text-crm-primary">
            <FiTag size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright tracking-tight">Coupons &amp; Promotions</h2>
            <p className="text-crm-text-dim text-sm">Create and manage storefront discount codes (works on logged-in &amp; guest checkout)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button type="button" className="crm-btn crm-btn-primary" onClick={openCreate}>
              <FiPlus /> New Coupon
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Active Coupons", count: coupons.filter((c) => c.active).length, icon: FiCheckCircle, color: "text-crm-success" },
          { label: "Total Usage", count: coupons.reduce((s, c) => s + (c.usedCount || c.usageCount || 0), 0), icon: FiTrendingUp, color: "text-crm-primary" },
          { label: "Total Campaigns", count: coupons.length, icon: FiTag, color: "text-crm-purple" },
        ].map((stat, i) => (
          <div key={i} className="crm-card flex items-center gap-4">
            <div className={`p-3 rounded-lg bg-crm-bg-hover ${stat.color}`}>
              <stat.icon size={24} />
            </div>
            <div>
              <p className="text-[10px] text-crm-text-dim uppercase font-bold tracking-wider">{stat.label}</p>
              <p className="text-2xl font-bold text-crm-text-bright">{stat.count}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="crm-card p-0 overflow-hidden border-b-0 rounded-b-none flex flex-wrap">
        {["all", "active", "inactive"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-3 border-b-2 transition-all font-medium text-sm capitalize ${
              activeTab === tab
                ? "border-crm-primary text-crm-primary bg-crm-primary-dim"
                : "border-transparent text-crm-text-dim hover:text-crm-text-bright"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="crm-card flex flex-wrap items-center gap-4 rounded-t-none border-t-0">
        <div className="relative flex-1 min-w-[240px]">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
          <input
            type="text"
            placeholder="Search coupon code or discount..."
            className="crm-input pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button type="button" className="crm-btn" onClick={fetchCoupons}>
          <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="crm-table-container">
        {loading ? (
          <div className="p-20 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-primary" />
          </div>
        ) : (
          <table className="crm-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Offer</th>
                <th>Discount</th>
                <th>Min. Order</th>
                <th>Usage</th>
                <th>Status</th>
                <th>Expires</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCoupons.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-12 text-crm-text-dim">
                    No coupons found
                  </td>
                </tr>
              ) : (
                filteredCoupons.map((c) => (
                  <tr key={c.id} className="group">
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-crm-primary bg-crm-primary-dim px-2 py-1 rounded border border-crm-primary/20 uppercase">
                          {c.code}
                        </span>
                        {c.loggedInOnly ? (
                          <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                            Members Only
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            All Shoppers
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <p className="font-medium text-crm-text-bright">{describeCoupon(c)}</p>
                    </td>
                    <td>
                      <span className="font-bold text-crm-success">
                        {c.type === "percentage" || c.type === "percent"
                          ? `${c.value}%`
                          : c.type === "free_shipping"
                            ? "Free Shipping"
                            : `৳${c.value}`}
                      </span>
                      {c.type !== "free_shipping" && (
                        <span className="text-[10px] text-crm-text-dim ml-1 uppercase">OFF</span>
                      )}
                    </td>
                    <td className="text-xs text-crm-text-dim">৳{c.minOrder || 0}</td>
                    <td>
                      <div className="flex flex-col gap-1">
                        <div className="text-xs text-crm-text-bright font-bold">
                          {c.usedCount || 0}
                          {c.maxUses ? ` / ${c.maxUses}` : ""}{" "}
                          <span className="text-crm-text-dim font-normal">
                            {c.maxUses ? "total" : "uses"}
                          </span>
                        </div>
                        {c.maxUsesPerUser ? (
                          <span className="text-[10px] font-semibold text-crm-primary">
                            Limit {c.maxUsesPerUser}/customer
                          </span>
                        ) : null}
                        {c.maxUses ? (
                          <div className="w-24 h-1 bg-crm-bg-hover rounded-full overflow-hidden">
                            <div
                              className="h-full bg-crm-primary"
                              style={{ width: `${Math.min(100, ((c.usedCount || 0) / c.maxUses) * 100)}%` }}
                            />
                          </div>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleActive(c.id, c.active);
                        }}
                        className={`crm-badge border transition-colors ${
                          c.active ? "crm-badge-success" : "text-crm-text-dim border-crm-border"
                        }`}
                        disabled={!canEdit}
                      >
                        {c.active ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td className="text-xs text-crm-text-dim whitespace-nowrap">
                      {c.expiresAt ? format(new Date(c.expiresAt), "MMM dd, yyyy") : "Never"}
                    </td>
                    <td className="text-right">
                      {canEdit && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEdit(c);
                            }}
                            className="p-1.5 rounded hover:bg-crm-bg-hover text-crm-text-dim hover:text-crm-primary transition-colors"
                            title="Edit coupon"
                            aria-label={`Edit ${c.code}`}
                          >
                            <FiEdit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(c);
                            }}
                            className="p-1.5 rounded hover:bg-red-500/10 text-crm-text-dim hover:text-red-400 transition-colors"
                            title="Delete coupon"
                            aria-label={`Delete ${c.code}`}
                          >
                            <FiTrash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Create / Edit Coupon Modal */}
      <AnimatePresence>
        {modalMode && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => !saving && setModalMode(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="crm-card w-full max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-lg font-bold text-crm-text-bright">
                  {modalMode === "edit" ? "Edit Coupon" : "Create New Coupon"}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="p-1.5 rounded hover:bg-crm-bg-hover text-crm-text-dim"
                  aria-label="Close modal"
                >
                  <FiX size={18} />
                </button>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">Code *</label>
                    <input
                      className="crm-input uppercase"
                      placeholder="e.g. BLOOM10"
                      value={form.code}
                      onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">Type *</label>
                    <select
                      className="crm-input"
                      value={form.type}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          type: e.target.value,
                          value: e.target.value === "free_shipping" ? "0" : p.value,
                        }))
                      }
                    >
                      <option value="percent">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (৳)</option>
                      <option value="free_shipping">Free Shipping</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                      {isFreeShip ? "Value (Auto 0)" : "Value *"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={form.type === "percent" ? "100" : undefined}
                      disabled={isFreeShip}
                      className="crm-input disabled:opacity-60"
                      placeholder={form.type === "percent" ? "e.g. 10" : "e.g. 200"}
                      value={isFreeShip ? "0" : form.value}
                      onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">Min Order (৳)</label>
                    <input
                      type="number"
                      min="0"
                      className="crm-input"
                      placeholder="0"
                      value={form.minOrder}
                      onChange={(e) => setForm((p) => ({ ...p, minOrder: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                      Max Total Uses (Storewide)
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="crm-input"
                      placeholder="Unlimited (all customers)"
                      value={form.maxUses}
                      onChange={(e) => setForm((p) => ({ ...p, maxUses: e.target.value }))}
                    />
                    <p className="mt-1 text-[10px] text-crm-text-dim">Leave blank for unlimited total store redemptions.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                      Max Uses Per Customer
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="crm-input"
                      placeholder="e.g. 1 (first order)"
                      value={form.maxUsesPerUser}
                      onChange={(e) => setForm((p) => ({ ...p, maxUsesPerUser: e.target.value }))}
                    />
                    <p className="mt-1 text-[10px] text-crm-text-dim">Set to 1 so each customer can use it once.</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">Starts At *</label>
                    <input
                      type="datetime-local"
                      className="crm-input"
                      value={form.startsAt}
                      onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">Expires At (optional)</label>
                    <input
                      type="datetime-local"
                      className="crm-input"
                      value={form.expiresAt}
                      onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1.5">
                    Customer Eligibility *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, loggedInOnly: false }))}
                      className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                        !form.loggedInOnly
                          ? "border-crm-primary bg-crm-primary-dim text-crm-primary"
                          : "border-crm-border bg-crm-bg text-crm-text-dim hover:border-crm-primary/40"
                      }`}
                    >
                      <div>Everyone</div>
                      <div className="mt-0.5 text-[10px] font-normal opacity-80">Logged-in &amp; Guest checkout</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, loggedInOnly: true }))}
                      className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                        form.loggedInOnly
                          ? "border-amber-500 bg-amber-500/15 text-amber-700"
                          : "border-crm-border bg-crm-bg text-crm-text-dim hover:border-amber-500/40"
                      }`}
                    >
                      <div>Logged-In Members Only</div>
                      <div className="mt-0.5 text-[10px] font-normal opacity-80">Shown glowing &amp; locked to guests</div>
                    </button>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-crm-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                  />
                  Active immediately on storefront
                </label>
                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" className="crm-btn" onClick={() => setModalMode(null)} disabled={saving}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="crm-btn crm-btn-primary"
                    disabled={saving || !canSubmit}
                    onClick={handleSave}
                  >
                    {saving ? "Saving…" : modalMode === "edit" ? "Save Changes" : "Create Coupon"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
