import { useEffect, useState } from "react";
import Modal from "../Modal";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import TrustBadgeForm from "./TrustBadgeForm";
import TrustBadgeProductSelector from "./TrustBadgeProductSelector";

const EMPTY = {
  nameEn: "",
  nameBn: "",
  descriptionEn: "",
  descriptionBn: "",
  slug: "",
  slugLocked: false,
  iconKey: "shield",
  iconType: "lucide",
  iconUrl: "",
  color: "#0f766e",
  active: true,
  showOnHome: true,
  sortOrder: "",
};

function fromBadge(badge) {
  return {
    nameEn: badge?.nameEn || "",
    nameBn: badge?.nameBn || "",
    descriptionEn: badge?.descriptionEn || badge?.description || "",
    descriptionBn: badge?.descriptionBn || "",
    slug: badge?.slug || "",
    slugLocked: true,
    iconKey: badge?.iconKey || badge?.icon || "shield",
    iconType: badge?.iconType || "lucide",
    iconUrl: badge?.iconUrl || "",
    color: badge?.color || "#0f766e",
    active: badge?.active !== false,
    showOnHome: badge?.showOnHome !== false,
    sortOrder: badge?.sortOrder ?? "",
  };
}

export default function TrustBadgeModal({ open, badge, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setForm(badge?.id ? fromBadge(badge) : EMPTY);
    setProducts(Array.isArray(badge?.products) ? badge.products : []);
    if (!badge?.id) return undefined;
    setLoading(true);
    adminApi.trustBadge(badge.id)
      .then((data) => {
        if (cancelled) return;
        const full = data?.badge || data;
        setForm(fromBadge(full));
        setProducts(Array.isArray(full?.products) ? full.products : []);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load badge details");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, badge, toast]);

  const save = async () => {
    if (!form.nameEn.trim()) {
      toast.error("English name is required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nameEn: form.nameEn.trim(),
        nameBn: form.nameBn.trim(),
        descriptionEn: form.descriptionEn.trim(),
        descriptionBn: form.descriptionBn.trim(),
        slug: form.slug.trim() || undefined,
        iconType: form.iconUrl.trim() ? "image" : "lucide",
        iconKey: form.iconKey || "shield",
        iconUrl: form.iconUrl.trim() || null,
        color: form.color,
        active: form.active !== false,
        showOnHome: form.showOnHome !== false,
        sortOrder: form.sortOrder === "" ? undefined : Number(form.sortOrder),
        productIds: products.map((p) => p.id),
      };
      if (badge?.id) await adminApi.updateTrustBadge(badge.id, payload);
      else await adminApi.createTrustBadge(payload);
      toast.success(badge?.id ? "Trust badge updated" : "Trust badge created");
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Could not save trust badge");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      wide
      title={badge?.id ? "Edit trust badge" : "New trust badge"}
      onClose={saving ? undefined : onClose}
      footer={(
        <div className="flex justify-end gap-2">
          <button type="button" className="crm-btn" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="crm-btn crm-btn-primary" disabled={saving || loading} onClick={save}>
            {saving ? "Saving…" : "Save badge"}
          </button>
        </div>
      )}
    >
      {loading ? <p className="text-sm text-crm-text-dim">Loading badge…</p> : (
        <div className="space-y-5">
          <TrustBadgeForm value={form} onChange={setForm} disabled={saving} />
          <TrustBadgeProductSelector selected={products} onChange={setProducts} disabled={saving} />
        </div>
      )}
    </Modal>
  );
}
