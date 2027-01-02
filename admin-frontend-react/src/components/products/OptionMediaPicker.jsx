import { FiFilm } from "react-icons/fi";
import { resolveAdminMediaUrl } from "../../utils/mediaUrl";

function sameId(a, b) {
  return String(a) === String(b);
}

/**
 * Thumbnail grid of product assets.
 * Multi-select keeps click order and shows that order as a badge.
 */
export default function OptionMediaPicker({
  assets = [],
  value = [],
  onChange,
  emptyLabel = "Upload images on the Media step first.",
}) {
  const selected = Array.isArray(value) ? value : [];

  const toggle = (id) => {
    const exists = selected.some((item) => sameId(item, id));
    const next = exists
      ? selected.filter((item) => !sameId(item, id))
      : [...selected, id];
    onChange?.(next);
  };

  if (!assets.length) {
    return <p className="text-[11px] text-crm-text-muted">{emptyLabel}</p>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {assets.map((asset) => {
        const order = selected.findIndex((item) => sameId(item, asset.id));
        const on = order >= 0;
        const src = asset.url ? resolveAdminMediaUrl(asset.url) : "";
        const isVideo = asset.assetType === "video";
        return (
          <button
            key={String(asset.id)}
            type="button"
            onClick={() => toggle(asset.id)}
            title={asset.alt || (on ? `Selected #${order + 1}` : "Select")}
            className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-crm-bg-alt ${
              on ? "border-crm-primary ring-2 ring-crm-primary/40" : "border-crm-border hover:border-crm-primary/50"
            }`}
          >
            {isVideo || !src ? (
              <span className="flex h-full w-full items-center justify-center text-crm-text-muted">
                <FiFilm size={16} />
              </span>
            ) : (
              <img src={src} alt="" className="h-full w-full object-cover" />
            )}
            {on && (
              <span className="absolute left-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crm-primary px-1 text-[10px] font-bold leading-none text-white">
                {order + 1}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
