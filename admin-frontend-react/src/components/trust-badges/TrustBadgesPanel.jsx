import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import { useToast } from "../ToastProvider";
import TrustBadgeModal from "./TrustBadgeModal";
import { TrustBadgeGlyph } from "./TrustBadgeIconPicker";

export default function TrustBadgesPanel({ disabled }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.trustBadges();
      setRows(Array.isArray(data?.badges) ? data.badges : []);
    } catch {
      toast.error("Failed to load trust badges");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const seedDemo = async () => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      const data = await adminApi.seedDemoTrustBadges();
      const summary = Array.isArray(data?.summary) ? data.summary : [];
      const created = summary.filter((row) => row?.created).length;
      const linked = summary.reduce((n, row) => n + (Number(row?.linked) || 0), 0);
      toast.success(
        created
          ? `Added ${created} demo badge${created === 1 ? "" : "s"} · ${linked} product links`
          : `Demo badges ready · ${linked} product links`,
      );
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Seed failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (disabled || !row?.id) return;
    if (!window.confirm(`Delete “${row.nameEn}”? It will be removed from every product.`)) return;
    setBusy(true);
    try {
      await adminApi.deleteTrustBadge(row.id);
      toast.success("Badge deleted");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const move = async (index, direction) => {
    const next = index + direction;
    if (next < 0 || next >= rows.length || disabled) return;
    const order = rows.map((row) => row.id);
    const [item] = order.splice(index, 1);
    order.splice(next, 0, item);
    setBusy(true);
    try {
      const data = await adminApi.reorderTrustBadges(order);
      setRows(Array.isArray(data?.badges) ? data.badges : rows);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Reorder failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-crm-text-muted">
        Product-linked badges. Assign them here or on Add/Edit Product. The homepage shows active badges that are marked for home and linked to at least one live product.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="crm-btn crm-btn-primary text-sm"
          disabled={disabled || busy}
          onClick={() => { setEditing(null); setOpen(true); }}
        >
          + Add trust badge
        </button>
        <button type="button" className="crm-btn text-sm" disabled={disabled || busy} onClick={seedDemo}>
          Seed demo badges
        </button>
      </div>
      {loading ? <p className="text-sm text-crm-text-dim">Loading trust badges…</p> : null}
      {!loading && rows.length === 0 ? <p className="text-sm text-crm-text-dim">No trust badges yet.</p> : null}
      <ul className="divide-y divide-crm-border rounded-xl border border-crm-border overflow-hidden">
        {rows.map((row, index) => (
          <li key={row.id} className="flex items-center gap-3 bg-white px-3 py-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50"
              style={{ color: row.color || "#0f766e" }}
            >
              <TrustBadgeGlyph iconKey={row.iconKey || row.icon} />
            </span>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setEditing(row); setOpen(true); }}>
              <p className="text-sm font-semibold text-stone-900 truncate">{row.nameEn}</p>
              <p className="text-2xs text-stone-500 truncate">
                {row.slug} · {row.productCount ?? 0} products · {row.active === false ? "inactive" : "active"}
                {row.showOnHome === false ? " · hidden on home" : ""}
              </p>
            </button>
            <div className="flex items-center gap-1">
              <button type="button" className="crm-btn text-2xs px-2 py-1" disabled={disabled || busy || index === 0} onClick={() => move(index, -1)}>↑</button>
              <button type="button" className="crm-btn text-2xs px-2 py-1" disabled={disabled || busy || index === rows.length - 1} onClick={() => move(index, 1)}>↓</button>
              <button type="button" className="crm-btn text-2xs px-2 py-1 text-crm-danger" disabled={disabled || busy} onClick={() => remove(row)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      <TrustBadgeModal
        open={open}
        badge={editing}
        onClose={() => setOpen(false)}
        onSaved={load}
      />
    </div>
  );
}
