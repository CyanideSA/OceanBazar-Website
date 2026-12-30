import React, { useState, useEffect, useCallback } from "react";
import { adminApi } from "../../lib/api";
import { useCatalogStore } from "../../stores/catalogStore";
import {
  IconClose, IconFolder, IconPackage, IconTrash, IconMove,
  IconEdit, IconBulkUpload, IconCheck, IconBanner, IconImage, IconPlus
} from "./ExplorerIcons";

function ModalWrapper({ title, icon, onClose, children }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{icon}{title}</h3>
          <button className="modal-close" onClick={onClose}>
            <IconClose size={13} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const QUICK_CATEGORY_EMOJIS = ["✨", "💅", "💄", "🧴", "🌿", "💎", "👑", "🌸", "🦋", "💧", "🧼", "🎀", "💍", "🛍️"];

function flattenCategoryTree(nodes, depth = 0, parentName = "") {
  const out = [];
  for (const n of nodes || []) {
    out.push({ ...n, _depth: depth, _parentName: parentName });
    if (Array.isArray(n.children) && n.children.length > 0) {
      out.push(...flattenCategoryTree(n.children, depth + 1, n.nameEn || n.name || ""));
    }
  }
  return out;
}

export function getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured) {
  if (homepageConfigured && Array.isArray(homepageCategoryIds)) {
    return new Set(homepageCategoryIds);
  }
  const flat = flattenCategoryTree(tree);
  return new Set(flat.filter((c) => Boolean(c.parentId) || c._depth > 0).map((c) => c.id));
}

// ─── Create Category ─────────────────────────────────────────
export function CreateCategoryModal({ data, onClose, onSuccess }) {
  const { tree, homepageCategoryIds, homepageConfigured, setHomepageCategories } = useCatalogStore();
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [icon, setIcon] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [showOnHomepage, setShowOnHomepage] = useState(Boolean(data?.parentId));
  const [imageUploading, setImageUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nameEn.trim()) { setError("English name is required"); return; }
    setLoading(true); setError("");
    try {
      const createdRes = await adminApi.createCategory({
        nameEn: nameEn.trim(),
        nameBn: nameBn.trim() || nameEn.trim(),
        parentId: data?.parentId || null,
        icon: icon.trim() || null,
        imageUrl: imageUrl.trim() || null,
      });
      const createdId = createdRes?.category?.id || createdRes?.id;
      if (createdId) {
        const currentSet = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured);
        if (showOnHomepage) currentSet.add(createdId);
        else currentSet.delete(createdId);
        const nextIds = [...currentSet];
        await adminApi.setHomepageCategories({ categoryIds: nextIds });
        setHomepageCategories(nextIds, true);
      }
      onSuccess(); onClose();
    } catch (err) { setError(err?.response?.data?.error || err?.response?.data?.message || "Failed to create category"); }
    finally { setLoading(false); }
  };

  return (
    <ModalWrapper title={data?.parentId ? "New Subcategory Folder" : "New Category Folder"} icon={<IconFolder size={15} color="var(--crm-warning)" />} onClose={onClose}>
      <form onSubmit={handleSubmit} className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <div className="form-group">
          <span className="form-label">Name (English) *</span>
          <input className="form-input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} autoFocus placeholder="e.g. Sheet Mask" />
        </div>
        <div className="form-group">
          <span className="form-label">Name (বাংলা)</span>
          <input className="form-input" value={nameBn} onChange={(e) => setNameBn(e.target.value)} placeholder="e.g. শিট মাস্ক" />
        </div>
        <div className="form-group">
          <span className="form-label">Category Icon (Emoji)</span>
          <input className="form-input" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="e.g. ✨ (optional)" />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {QUICK_CATEGORY_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setIcon(em)}
                style={{
                  width: 34, height: 34, borderRadius: 8, fontSize: 16,
                  border: icon === em ? "2px solid var(--crm-primary)" : "1px solid var(--crm-border)",
                  background: icon === em ? "var(--crm-primary-dim)" : "var(--crm-bg)",
                  cursor: "pointer",
                }}
              >{em}</button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <span className="form-label">Custom Icon Image (Shown on Storefront)</span>
          <div className="flex items-center gap-3 flex-wrap">
            <label className="btn-ghost cursor-pointer text-xs" style={{ border: "1px solid var(--crm-border-strong)", padding: "8px 12px" }}>
              <IconImage size={13} /> {imageUploading ? "Uploading…" : imageUrl ? "Change Image" : "Upload Icon Image"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={imageUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setImageUploading(true);
                  try {
                    const r = await adminApi.uploadMedia(file, "categories/labels");
                    setImageUrl(r.secureUrl || r.url || "");
                  } catch {
                    setError("Image upload failed");
                  } finally {
                    setImageUploading(false);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            {imageUrl && (
              <>
                <img src={imageUrl} alt="" className="h-12 w-12 rounded-xl object-contain border border-crm-border p-1 bg-white" />
                <button type="button" onClick={() => setImageUrl("")} className="text-xs font-bold text-crm-danger hover:underline">Remove</button>
              </>
            )}
          </div>
        </div>
        <label className="form-checkbox-group" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid var(--crm-border)", background: "var(--crm-bg)", cursor: "pointer" }}>
          <input type="checkbox" checked={showOnHomepage} onChange={(e) => setShowOnHomepage(e.target.checked)} style={{ width: 18, height: 18, accentColor: "#830283" }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--crm-text-bright)" }}>Show in Homepage "Featured Category"</div>
            <div style={{ fontSize: 11, color: "var(--crm-text-dim)" }}>Display this folder tile on the Storefront homepage</div>
          </div>
        </label>
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" className="btn-primary" disabled={loading || imageUploading}>
            <IconCheck size={13} />{loading ? "Creating…" : "Create Folder"}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
}

// ─── Edit Category (English, Bangla, Emoji/Image Icon & Homepage Visibility) ──
export function EditCategoryModal({ data, onClose, onSuccess }) {
  const node = data?.node || {};
  const { tree, homepageCategoryIds, homepageConfigured, setHomepageCategories } = useCatalogStore();
  const initialHomepageOn = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured).has(node.id);

  const [nameEn, setNameEn] = useState(node.nameEn || "");
  const [nameBn, setNameBn] = useState(node.nameBn || "");
  const [icon, setIcon] = useState(node.icon || "");
  const [imageUrl, setImageUrl] = useState(node.imageUrl || "");
  const [showOnHomepage, setShowOnHomepage] = useState(initialHomepageOn);
  const [imageUploading, setImageUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nameEn.trim()) { setError("English name is required"); return; }
    setLoading(true); setError("");
    try {
      await adminApi.updateCategory(node.id, {
        nameEn: nameEn.trim(),
        nameBn: nameBn.trim() || nameEn.trim(),
        icon: icon.trim() || null,
        imageUrl: imageUrl.trim() || null,
      });

      if (showOnHomepage !== initialHomepageOn || homepageConfigured) {
        const nextSet = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured);
        if (showOnHomepage) nextSet.add(node.id);
        else nextSet.delete(node.id);
        const nextIds = [...nextSet];
        await adminApi.setHomepageCategories({ categoryIds: nextIds });
        setHomepageCategories(nextIds, true);
      }

      onSuccess(); onClose();
    } catch (err) { setError(err?.response?.data?.error || err?.response?.data?.message || "Failed to update category"); }
    finally { setLoading(false); }
  };

  return (
    <ModalWrapper title="Edit Category" icon={<IconEdit size={15} color="var(--crm-primary)" />} onClose={onClose}>
      <form onSubmit={handleSubmit} className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <div className="form-group">
          <span className="form-label">Name (English) *</span>
          <input className="form-input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} autoFocus placeholder="English category name" />
        </div>
        <div className="form-group">
          <span className="form-label">Name (বাংলা)</span>
          <input className="form-input" value={nameBn} onChange={(e) => setNameBn(e.target.value)} placeholder="বাংলা নাম লিখুন" />
        </div>
        <div className="form-group">
          <span className="form-label">Emoji Icon</span>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="form-input" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="e.g. 💅 or 🧴" />
            {icon && (
              <button type="button" className="btn-ghost text-xs" onClick={() => setIcon("")}>Clear</button>
            )}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {QUICK_CATEGORY_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setIcon(em)}
                style={{
                  width: 34, height: 34, borderRadius: 8, fontSize: 16,
                  border: icon === em ? "2px solid var(--crm-primary)" : "1px solid var(--crm-border)",
                  background: icon === em ? "var(--crm-primary-dim)" : "var(--crm-bg)",
                  cursor: "pointer",
                }}
              >{em}</button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <span className="form-label">Custom Icon Image (Storefront Tile)</span>
          <div className="flex items-center gap-3 flex-wrap">
            {imageUrl ? (
              <img src={imageUrl} alt={nameEn} className="h-14 w-14 rounded-xl object-contain border border-crm-border p-1 bg-white shadow-sm" />
            ) : icon ? (
              <div className="h-14 w-14 rounded-xl border border-crm-border bg-white flex items-center justify-center text-2xl">{icon}</div>
            ) : (
              <div className="h-14 w-14 rounded-xl border border-dashed border-crm-border bg-crm-bg flex items-center justify-center">
                <IconFolder size={22} color="var(--crm-warning)" />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label className="btn-ghost cursor-pointer text-xs" style={{ border: "1px solid var(--crm-border-strong)", padding: "8px 12px" }}>
                <IconImage size={13} /> {imageUploading ? "Uploading…" : imageUrl ? "Change Icon Image" : "Upload Icon Image"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={imageUploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setImageUploading(true);
                    try {
                      const r = await adminApi.uploadMedia(file, "categories/labels");
                      setImageUrl(r.secureUrl || r.url || "");
                    } catch {
                      setError("Image upload failed");
                    } finally {
                      setImageUploading(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
              {imageUrl && (
                <button type="button" onClick={() => setImageUrl("")} className="text-left text-xs font-bold text-crm-danger hover:underline">
                  Remove Custom Image
                </button>
              )}
            </div>
          </div>
        </div>
        <label className="form-checkbox-group" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid var(--crm-border)", background: "var(--crm-bg)", cursor: "pointer" }}>
          <input type="checkbox" checked={showOnHomepage} onChange={(e) => setShowOnHomepage(e.target.checked)} style={{ width: 18, height: 18, accentColor: "#830283" }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--crm-text-bright)" }}>Show in Homepage "Featured Category"</div>
            <div style={{ fontSize: 11, color: "var(--crm-text-dim)" }}>Toggle visibility on the Storefront homepage grid</div>
          </div>
        </label>
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" className="btn-primary" disabled={loading || imageUploading}>
            <IconCheck size={13} />{loading ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
}

// Backward-compatible export alias
export const RenameCategoryModal = EditCategoryModal;

// ─── Homepage "Featured Category" Visibility Manager Modal ───
export function HomepageCategoriesModal({ onClose, onSuccess }) {
  const { tree, homepageCategoryIds, homepageConfigured, setHomepageCategories } = useCatalogStore();
  const flatList = flattenCategoryTree(tree);
  const [selected, setSelected] = useState(() => getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured));
  const [filter, setFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllSubcategories = () => {
    setSelected(new Set(flatList.filter((c) => c._depth > 0 || Boolean(c.parentId)).map((c) => c.id)));
  };

  const handleSave = async () => {
    setSaving(true); setError("");
    try {
      const ordered = flatList.filter((c) => selected.has(c.id)).map((c) => c.id);
      await adminApi.setHomepageCategories({ categoryIds: ordered });
      setHomepageCategories(ordered, true);
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to save homepage categories");
    } finally {
      setSaving(false);
    }
  };

  const filtered = filter.trim()
    ? flatList.filter((c) => `${c.nameEn} ${c.nameBn || ""}`.toLowerCase().includes(filter.toLowerCase()))
    : flatList;

  return (
    <ModalWrapper title="Homepage Featured Categories" icon={<IconFolder size={15} color="#830283" />} onClose={onClose}>
      <div className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <p style={{ fontSize: 12, color: "var(--crm-text-dim)", marginBottom: 4 }}>
          Choose which categories or subcategories appear in the <strong>Featured Category</strong> grid on the Storefront homepage.
        </p>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            className="form-input"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter categories or subcategories…"
          />
          <button type="button" onClick={selectAllSubcategories} className="btn-ghost text-xs whitespace-nowrap" style={{ border: "1px solid var(--crm-border)" }}>
            All Subcats
          </button>
        </div>
        <div style={{ maxHeight: 330, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6, paddingRight: 4 }} className="custom-scrollbar">
          {filtered.map((c) => {
            const isOn = selected.has(c.id);
            const isSub = c._depth > 0 || Boolean(c.parentId);
            return (
              <label
                key={c.id}
                style={{
                  display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 12,
                  border: isOn ? "1.5px solid #830283" : "1px solid var(--crm-border)",
                  background: isOn ? "rgba(131,2,131,0.06)" : "var(--crm-bg)",
                  cursor: "pointer",
                  marginLeft: isSub ? 14 : 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={() => toggle(c.id)}
                  style={{ width: 17, height: 17, accentColor: "#830283", flexShrink: 0 }}
                />
                {c.imageUrl ? (
                  <img src={c.imageUrl} alt="" style={{ width: 28, height: 28, borderRadius: 7, objectFit: "contain", background: "#fff", padding: 2, border: "1px solid var(--crm-border)" }} />
                ) : c.icon ? (
                  <span style={{ fontSize: 18, width: 28, textAlign: "center" }}>{c.icon}</span>
                ) : (
                  <IconFolder size={18} color="var(--crm-warning)" />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--crm-text-bright)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {c.nameEn}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--crm-text-dim)" }}>
                    {isSub ? `Subcategory · ${c._parentName || "Nested"}` : "Main Category"}
                    {c.nameBn && c.nameBn !== c.nameEn ? ` · ${c.nameBn}` : ""}
                  </div>
                </div>
                <span style={{
                  fontSize: 10, fontWeight: 800, textTransform: "uppercase", padding: "3px 8px", borderRadius: 999,
                  background: isOn ? "rgba(16,185,129,0.14)" : "var(--crm-bg-hover)",
                  color: isOn ? "#047857" : "var(--crm-text-dim)",
                }}>
                  {isOn ? "Shown" : "Hidden"}
                </span>
              </label>
            );
          })}
        </div>
        <div className="form-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--crm-primary)" }}>
            {selected.size} selected for Homepage
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
            <button type="button" onClick={handleSave} className="btn-primary" disabled={saving}>
              <IconCheck size={13} />{saving ? "Saving…" : "Save to Storefront"}
            </button>
          </div>
        </div>
      </div>
    </ModalWrapper>
  );
}

// ─── Delete Confirm ───────────────────────────────────────────
export function DeleteConfirmModal({ data, onClose, onSuccess }) {
  const [loading, setLoading] = useState(false);
  const [force, setForce] = useState(false);
  const [error, setError] = useState("");
  const isCategory = data?.type === "category";
  const name = data?.node?.nameEn || data?.node?.titleEn || "this item";

  const handleDelete = async () => {
    setLoading(true); setError("");
    try {
      if (isCategory) { await adminApi.deleteCategory(data.node.id, force); }
      else { await adminApi.deleteProduct(data.node.id); }
      onSuccess(); onClose();
    } catch (err) { setError(err?.response?.data?.error || err?.response?.data?.message || "Delete failed"); setLoading(false); }
  };

  return (
    <ModalWrapper title={`Delete ${isCategory ? "Folder" : "Product"}`} icon={<IconTrash size={14} color="var(--crm-danger)" />} onClose={onClose}>
      <div className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <p style={{ color: "var(--crm-text)", fontSize: 13, marginBottom: 14 }}>
          Are you sure you want to delete <strong style={{ color: "var(--crm-text-bright)" }}>{name}</strong>?
          {isCategory && " This may contain sub-folders and products."}
        </p>
        {isCategory && (
          <label className="form-checkbox-group" style={{ marginBottom: 14 }}>
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
            <span className="form-checkbox-label">Force delete (including all sub-folders and products)</span>
          </label>
        )}
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button className="btn-danger" onClick={handleDelete} disabled={loading}>
            <IconTrash size={12} />{loading ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}

// ─── Move To Modal ────────────────────────────────────────────
export function MoveToModal({ data, onClose, onSuccess }) {
  const [targetCategoryId, setTargetCategoryId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { tree } = useCatalogStore();

  const flattenTree = (nodes, depth = 0) => {
    const result = [];
    for (const n of nodes) {
      result.push({ ...n, _depth: depth });
      if (n.children) result.push(...flattenTree(n.children, depth + 1));
    }
    return result;
  };
  const flatList = flattenTree(tree);

  const handleMove = async () => {
    if (!targetCategoryId) { setError("Select a target folder"); return; }
    setLoading(true); setError("");
    try {
      if (data?.type === "category") { await adminApi.moveCategory(data.node.id, { newParentId: targetCategoryId }); }
      else { await adminApi.moveProduct(data.node.id, targetCategoryId); }
      onSuccess(); onClose();
    } catch (err) { setError(err?.response?.data?.message || "Move failed"); setLoading(false); }
  };

  return (
    <ModalWrapper title="Move To…" icon={<IconMove size={14} />} onClose={onClose}>
      <div className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <div className="form-group">
          <span className="form-label">Target Folder</span>
          <select
            className="form-select"
            value={targetCategoryId}
            onChange={(e) => setTargetCategoryId(e.target.value)}
            size={8}
            style={{ height: "180px" }}
          >
            <option value="">— Root —</option>
            {flatList.map((c) => (
              <option key={c.id} value={c.id} disabled={c.id === data?.node?.id}>
                {"  ".repeat(c._depth)}{c.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button className="btn-primary" onClick={handleMove} disabled={loading}>
            <IconCheck size={12} />{loading ? "Moving…" : "Move Here"}
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}

// ─── Create Product Modal ─────────────────────────────────────
export function CreateProductModal({ data, onClose, onSuccess }) {
  const [form, setForm] = useState({ titleEn: "", titleBn: "", sku: "", stock: 0, moq: 1, status: "draft" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titleEn.trim()) { setError("Product name is required"); return; }
    setLoading(true); setError("");
    try {
      await adminApi.createProduct({
        ...form,
        titleBn: form.titleBn || form.titleEn,
        categoryId: data?.categoryId,
        stock: Number(form.stock),
        moq: Number(form.moq),
      });
      onSuccess(); onClose();
    } catch (err) { setError(err?.response?.data?.message || "Failed to create product"); }
    finally { setLoading(false); }
  };

  return (
    <ModalWrapper title="New Product" icon={<IconPackage size={14} color="var(--crm-primary)" />} onClose={onClose}>
      <form onSubmit={handleSubmit} className="modal-form">
        {error && <div className="form-error">{error}</div>}
        <div className="form-group">
          <span className="form-label">Name (English)</span>
          <input className="form-input" value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} autoFocus placeholder="Product name" />
        </div>
        <div className="form-group">
          <span className="form-label">Name (বাংলা)</span>
          <input className="form-input" value={form.titleBn} onChange={(e) => set("titleBn", e.target.value)} />
        </div>
        <div className="form-group">
          <span className="form-label">SKU</span>
          <input className="form-input" value={form.sku} onChange={(e) => set("sku", e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="form-group" style={{ flex: 1 }}>
            <span className="form-label">Stock</span>
            <input className="form-input" type="number" min="0" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <span className="form-label">MOQ</span>
            <input className="form-input" type="number" min="1" value={form.moq} onChange={(e) => set("moq", e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <span className="form-label">Status</span>
          <select className="form-select" value={form.status} onChange={(e) => set("status", e.target.value)}>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
          </select>
        </div>
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" className="btn-primary" disabled={loading}>
            <IconCheck size={12} />{loading ? "Creating…" : "Create Product"}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
}

// ─── Bulk Upload Modal ────────────────────────────────────────
export function BulkUploadModal({ onClose, onSuccess }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (f) { setFile(f); setResult(null); setError(""); }
  };

  const handleUpload = async () => {
    if (!file) { setError("Select a CSV or JSON file"); return; }
    setLoading(true); setError("");
    try {
      const res = await adminApi.bulkUpload(file);
      setResult(res);
      onSuccess?.();
    } catch (err) { setError(err?.response?.data?.message || "Upload failed"); }
    finally { setLoading(false); }
  };

  return (
    <ModalWrapper title="Bulk Upload" icon={<IconBulkUpload size={14} color="var(--crm-primary)" />} onClose={onClose}>
      <div className="modal-form">
        {error && <div className="form-error">{error}</div>}
        {result ? (
          <div style={{ background: "var(--crm-success-dim)", border: "1px solid #2ea04326", borderRadius: 6, padding: 12, color: "var(--crm-success)", fontSize: 13 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>✓ {result.status}</div>
            <div>{result.message}</div>
            <div style={{ marginTop: 6, fontSize: 11, color: "var(--crm-text-dim)" }}>{result.fileName} — {result.sizeBytes} bytes</div>
          </div>
        ) : (
          <>
            <p style={{ color: "var(--crm-text-dim)", fontSize: 12, marginBottom: 14 }}>
              Upload a <strong style={{ color: "var(--crm-text)" }}>.csv</strong> or <strong style={{ color: "var(--crm-text)" }}>.json</strong> file to bulk-import products. The file will be queued for processing.
            </p>
            <div className="form-group">
              <span className="form-label">File</span>
              <input
                className="form-input"
                type="file"
                accept=".csv,.json"
                onChange={handleFileChange}
                style={{ cursor: "pointer" }}
              />
            </div>
            {file && (
              <div style={{ fontSize: 11, color: "var(--crm-text-dim)", marginBottom: 10 }}>
                Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
              </div>
            )}
          </>
        )}
        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-ghost">{result ? "Close" : "Cancel"}</button>
          {!result && (
            <button className="btn-primary" onClick={handleUpload} disabled={loading || !file}>
              <IconBulkUpload size={12} />{loading ? "Uploading…" : "Upload"}
            </button>
          )}
        </div>
      </div>
    </ModalWrapper>
  );
}

// ─── Banner Manager Modal ─────────────────────────────────────
const PLACEMENT_MAP = { hero: "ALL", sidebar: "ALL", grid: "ALL" };

export function BannerManagerModal({ data, onClose, onSuccess }) {
  const [activeTab, setActiveTab] = useState("current");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [banners, setBanners] = useState([]);
  const [newBanner, setNewBanner] = useState({ file: null, type: "hero", weight: 5, title: "" });
  const [error, setError] = useState("");

  const scope = data?.type === "product"
    ? { productId: data?.node?.id }
    : { categoryId: data?.node?.id };

  const loadBanners = useCallback(async () => {
    setFetching(true);
    try {
      const res = await adminApi.banners(scope);
      const rows = Array.isArray(res) ? res : res?.banners || [];
      setBanners(rows);
    } catch {
      setBanners([]);
    } finally {
      setFetching(false);
    }
  }, [scope.productId, scope.categoryId]);

  useEffect(() => { loadBanners(); }, [loadBanners]);

  const handleUpload = async () => {
    if (!newBanner.file) { setError("Select an image first"); return; }
    if (!scope.productId && !scope.categoryId) { setError("No product or category selected"); return; }
    setLoading(true); setError("");
    try {
      const uploaded = await adminApi.uploadMedia(newBanner.file, "banners");
      const imageUrl = uploaded?.url || uploaded?.secure_url;
      if (!imageUrl) throw new Error("Upload did not return a URL");
      await adminApi.createBanner({
        ...scope,
        imageUrl,
        title: newBanner.title || undefined,
        placement: PLACEMENT_MAP[newBanner.type] || "ALL",
        sortOrder: Number(newBanner.weight) || 0,
        enabled: true,
      });
      setNewBanner({ file: null, type: "hero", weight: 5, title: "" });
      setActiveTab("current");
      await loadBanners();
      onSuccess?.();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  const deleteBanner = async (id) => {
    try {
      await adminApi.deleteBanner(id);
      setBanners((prev) => prev.filter((b) => b.id !== id));
      onSuccess?.();
    } catch (err) {
      setError(err?.response?.data?.error || "Delete failed");
    }
  };

  const toggleBanner = async (banner) => {
    try {
      const updated = await adminApi.updateBanner(banner.id, { enabled: !banner.enabled });
      const row = updated?.banner || updated;
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, enabled: row.enabled } : b)));
    } catch (err) {
      setError(err?.response?.data?.error || "Update failed");
    }
  };

  return (
    <ModalWrapper title={`Manage Banners — ${data?.node?.nameEn || data?.node?.titleEn || "Catalog"}`} icon={<IconBanner size={14} color="#4D0078" />} onClose={onClose}>
      <div className="banner-manager">
        {error && <div className="form-error" style={{ marginBottom: 12 }}>{error}</div>}
        <div className="tab-nav" style={{ display: "flex", gap: 10, marginBottom: 16, borderBottom: "1px solid var(--crm-border)" }}>
          <button onClick={() => setActiveTab("current")} className={`tab-btn ${activeTab === "current" ? "active" : ""}`} style={{ padding: "8px 12px", background: "none", border: "none", borderBottom: activeTab === "current" ? "2px solid var(--crm-primary)" : "none", color: activeTab === "current" ? "var(--crm-text-bright)" : "var(--crm-text-dim)", cursor: "pointer" }}>Current Banners</button>
          <button onClick={() => setActiveTab("upload")} className={`tab-btn ${activeTab === "upload" ? "active" : ""}`} style={{ padding: "8px 12px", background: "none", border: "none", borderBottom: activeTab === "upload" ? "2px solid var(--crm-primary)" : "none", color: activeTab === "upload" ? "var(--crm-text-bright)" : "var(--crm-text-dim)", cursor: "pointer" }}>Upload New</button>
        </div>

        {activeTab === "current" ? (
          <div className="banners-grid" style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, maxHeight: 400, overflowY: "auto", paddingRight: 4 }}>
            {fetching ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--crm-text-dim)" }}>Loading banners…</div>
            ) : banners.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--crm-text-dim)" }}>No banners assigned yet</div>
            ) : (
              banners.map((b) => (
                <div key={b.id} className="banner-card" style={{ border: "1px solid var(--crm-border)", borderRadius: 8, overflow: "hidden", position: "relative" }}>
                  <img src={b.imageUrl} alt={b.title || "Banner"} style={{ width: "100%", height: 100, objectFit: "cover" }} />
                  <div style={{ padding: 8, display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--crm-bg-alt)" }}>
                    <div className="flex items-center gap-2">
                      <span className="crm-badge">{b.placement || "ALL"}</span>
                      {b.enabled !== false ? <span className="crm-badge crm-badge-success">Active</span> : <span className="crm-badge">Disabled</span>}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => toggleBanner(b)} className="text-crm-primary hover:underline text-xs">
                        {b.enabled !== false ? "Disable" : "Enable"}
                      </button>
                      <button type="button" onClick={() => deleteBanner(b.id)} className="text-crm-danger hover:underline text-xs">Delete</button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="modal-form">
            <div className="form-group">
              <span className="form-label">Banner Image</span>
              <input type="file" className="form-input" accept="image/*" onChange={(e) => setNewBanner((prev) => ({ ...prev, file: e.target.files?.[0] || null }))} />
            </div>
            <div className="form-group">
              <span className="form-label">Title (optional)</span>
              <input type="text" className="form-input" value={newBanner.title} onChange={(e) => setNewBanner((prev) => ({ ...prev, title: e.target.value }))} />
            </div>
            <div className="form-group">
              <span className="form-label">Display Slot</span>
              <select className="form-select" value={newBanner.type} onChange={(e) => setNewBanner((prev) => ({ ...prev, type: e.target.value }))}>
                <option value="hero">Hero Banner (Full Width)</option>
                <option value="sidebar">Sidebar (Vertical)</option>
                <option value="grid">Grid In-fill (Square)</option>
              </select>
            </div>
            <div className="form-group">
              <span className="form-label">Sort Order (0–10)</span>
              <input type="number" className="form-input" min="0" max="10" value={newBanner.weight} onChange={(e) => setNewBanner((prev) => ({ ...prev, weight: e.target.value }))} />
            </div>
            <div className="form-actions">
              <button type="button" onClick={() => setActiveTab("current")} className="btn-ghost">Cancel</button>
              <button type="button" onClick={handleUpload} className="btn-primary" disabled={loading || !newBanner.file}>
                <IconImage size={12} />{loading ? "Uploading…" : "Upload & Assign"}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalWrapper>
  );
}
