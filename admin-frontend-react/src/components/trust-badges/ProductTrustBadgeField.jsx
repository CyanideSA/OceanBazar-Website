import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import { TrustBadgeGlyph } from "./TrustBadgeIconPicker";

export default function ProductTrustBadgeField({ value, onChange, disabled }) {
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    let cancelled = false;
    adminApi.trustBadges()
      .then((data) => {
        if (!cancelled) setBadges(Array.isArray(data?.badges) ? data.badges : []);
      })
      .catch(() => {
        if (!cancelled) setBadges([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const toggle = (id) => {
    if (disabled) return;
    const has = selected.some((item) => String(item) === String(id));
    onChange?.(has ? selected.filter((item) => String(item) !== String(id)) : [...selected, id]);
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-bold text-crm-text-dim uppercase tracking-wider">Trust badges</label>
      <p className="text-xs text-crm-text-muted">Shown as pills on the product page. Each pill filters the shop.</p>
      {loading ? <p className="text-xs text-crm-text-dim">Loading badges…</p> : null}
      {!loading && badges.length === 0 ? (
        <p className="text-xs text-crm-text-muted">No badges yet. Create them under Settings → Site Content → Trust Badges.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {badges.map((badge) => {
          const on = selected.some((item) => String(item) === String(badge.id));
          return (
            <button
              key={badge.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(badge.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                on
                  ? "bg-crm-primary border-crm-primary text-white"
                  : "bg-white border-crm-border text-crm-text-dim hover:border-crm-primary/50"
              }`}
            >
              <TrustBadgeGlyph iconKey={badge.iconKey || badge.icon} size={12} />
              {badge.nameEn}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-crm-text-muted">{selected.length} badge(s) selected</p>
    </div>
  );
}
