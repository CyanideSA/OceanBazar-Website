import React, { useState, useEffect, useCallback, useMemo } from "react";
import { FiAward, FiEdit2, FiPlus, FiRefreshCw, FiSearch, FiUpload, FiX, FiCheck } from "react-icons/fi";
import { adminApi } from "../lib/api";
import { hasPermission } from "../auth/permissionMatrix";
import { getAdminUser } from "../lib/auth";
import { useToast } from "../components/ToastProvider";

const EMPTY_FORM = {
  nameEn: "",
  nameBn: "",
  logoUrl: "",
  sortOrder: 0,
  active: true,
};

export default function BrandsPage() {
  const toast = useToast();
  const adminRole = useMemo(() => String(getAdminUser()?.role || "STAFF").toUpperCase(), []);
  const canEdit = hasPermission(adminRole, "brands", "edit");

  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingBrand, setEditingBrand] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.brands();
      setBrands(Array.isArray(res) ? res : res?.brands || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load brands");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) =>
        (b.nameEn || "").toLowerCase().includes(q) ||
        (b.nameBn || "").toLowerCase().includes(q) ||
        (b.slug || "").toLowerCase().includes(q)
    );
  }, [brands, search]);

  const openCreate = () => {
    setEditingBrand(null);
    setForm(EMPTY_FORM);
    setModalMode("create");
  };

  const openEdit = (brand) => {
    setEditingBrand(brand);
    setForm({
      nameEn: brand.nameEn || "",
      nameBn: brand.nameBn || "",
      logoUrl: brand.logoUrl || "",
      sortOrder: brand.sortOrder ?? 0,
      active: brand.active !== false,
    });
    setModalMode("edit");
  };

  const handleLogoUpload = async (file) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const res = await adminApi.uploadProductMedia(file);
      const url = res?.url || res?.secureUrl;
      if (url) {
        setForm((f) => ({ ...f, logoUrl: url }));
        toast.success("Brand logo uploaded");
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || "Logo upload failed");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.nameEn.trim()) {
      toast.error("Brand name (English) is required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nameEn: form.nameEn.trim(),
        nameBn: form.nameBn.trim() || form.nameEn.trim(),
        logoUrl: form.logoUrl.trim() || null,
        sortOrder: Number(form.sortOrder) || 0,
        active: Boolean(form.active),
      };
      if (modalMode === "edit" && editingBrand) {
        await adminApi.updateBrand(editingBrand.id, payload);
        toast.success(`Brand updated to "${payload.nameEn}" across all linked products`);
      } else {
        await adminApi.createBrand(payload);
        toast.success(`Brand "${payload.nameEn}" created`);
      }
      setModalMode(null);
      setEditingBrand(null);
      await loadBrands();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save brand");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (brand) => {
    if (!canEdit) return;
    try {
      const nextActive = !brand.active;
      await adminApi.updateBrand(brand.id, { active: nextActive });
      setBrands((prev) => prev.map((b) => (b.id === brand.id ? { ...b, active: nextActive } : b)));
      toast.success(nextActive ? `"${brand.nameEn}" activated` : `"${brand.nameEn}" deactivated`);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to update status");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-primary-dim text-crm-primary">
            <FiAward size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright tracking-tight">Brands</h2>
            <p className="text-crm-text-dim text-sm">
              Rename or manage catalog brands. Renaming a brand automatically updates all linked products.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="crm-btn" onClick={loadBrands}>
            <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          {canEdit && (
            <button type="button" className="crm-btn crm-btn-primary" onClick={openCreate}>
              <FiPlus /> New Brand
            </button>
          )}
        </div>
      </div>

      <div className="crm-card flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[240px]">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
          <input
            type="text"
            placeholder="Search brands by English name, বাংলা নাম, or slug..."
            className="crm-input pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="text-xs font-medium text-crm-text-dim">
          {filtered.length} brand{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="crm-table-container">
        {loading ? (
          <div className="p-16 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-primary" />
          </div>
        ) : (
          <table className="crm-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Bangla Name</th>
                <th>Slug</th>
                <th>Linked Products</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-crm-text-dim">
                    No brands found
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {b.logoUrl ? (
                          <img
                            src={b.logoUrl}
                            alt={b.nameEn}
                            className="h-9 w-9 rounded-lg object-contain border border-crm-border bg-white p-1"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-lg bg-crm-primary-dim text-crm-primary font-bold flex items-center justify-center text-sm">
                            {(b.nameEn || "B").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-crm-text-bright">{b.nameEn}</p>
                          <p className="text-[11px] text-crm-text-muted font-mono">{b.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-sm text-crm-text">{b.nameBn || "—"}</td>
                    <td>
                      <span className="font-mono text-xs text-crm-text-dim bg-crm-bg-hover px-2 py-0.5 rounded">
                        {b.slug}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-crm-text-bright">{b._count?.products ?? 0}</span>
                      <span className="text-xs text-crm-text-dim ml-1">products</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => toggleActive(b)}
                        disabled={!canEdit}
                        className={`crm-badge border transition-colors ${
                          b.active !== false ? "crm-badge-success" : "text-crm-text-dim border-crm-border"
                        }`}
                      >
                        {b.active !== false ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td className="text-right">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(b)}
                          className="crm-btn text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                        >
                          <FiEdit2 size={13} /> Rename / Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !saving && setModalMode(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="crm-card w-full max-w-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-crm-text-bright">
                {modalMode === "edit" ? `Edit Brand: ${editingBrand?.nameEn}` : "Create New Brand"}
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

            {modalMode === "edit" && (editingBrand?._count?.products ?? 0) > 0 && (
              <p className="rounded-lg bg-crm-primary-dim/50 border border-crm-primary/20 px-3 py-2 text-xs text-crm-text">
                This brand is linked to <strong>{editingBrand._count.products}</strong> product(s). Renaming it here will update the brand name on all of them immediately.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                  Brand Name (English) *
                </label>
                <input
                  required
                  autoFocus
                  className="crm-input"
                  placeholder="e.g. Blooming Buy Home"
                  value={form.nameEn}
                  onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                  Brand Name (বাংলা)
                </label>
                <input
                  className="crm-input"
                  placeholder="ব্র্যান্ডের নাম বাংলায়"
                  value={form.nameBn}
                  onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-crm-text-dim uppercase mb-1">
                Brand Logo URL (optional)
              </label>
              <div className="flex gap-2">
                <input
                  className="crm-input flex-1"
                  placeholder="https://..."
                  value={form.logoUrl}
                  onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
                />
                <label className="crm-btn cursor-pointer shrink-0">
                  <FiUpload size={14} /> {uploadingLogo ? "Uploading…" : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingLogo}
                    onChange={(e) => {
                      handleLogoUpload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label className="flex items-center gap-2 text-sm text-crm-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Active on storefront
              </label>
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-crm-text-dim uppercase">Sort</label>
                <input
                  type="number"
                  className="crm-input w-20"
                  value={form.sortOrder}
                  onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="crm-btn" onClick={() => setModalMode(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="crm-btn crm-btn-primary" disabled={saving || !form.nameEn.trim()}>
                <FiCheck size={14} /> {saving ? "Saving…" : modalMode === "edit" ? "Save Brand Name" : "Create Brand"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
