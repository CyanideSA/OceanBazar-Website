import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiChevronDown, FiFilm, FiImage, FiX } from "react-icons/fi";
import { resolveAdminMediaUrl } from "../../utils/mediaUrl";

/**
 * Media picker for Color/Style option rows.
 * Portal + scrollable list so long media sets stay usable inside tables.
 */
export default function OptionMediaSelect({ value = "", choices = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const selected = choices.find((m) => m.url === value) || null;

  const updateCoords = () => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.max(r.width, 260);
    const maxH = Math.min(320, Math.max(180, window.innerHeight - 24));
    let left = r.left;
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    let top = r.bottom + 6;
    if (top + 160 > window.innerHeight) {
      top = Math.max(8, r.top - 6 - Math.min(maxH, 280));
    }
    setCoords({ top, left, width, maxH });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateCoords();
    const onWin = () => updateCoords();
    window.addEventListener("resize", onWin);
    window.addEventListener("scroll", onWin, true);
    return () => {
      window.removeEventListener("resize", onWin);
      window.removeEventListener("scroll", onWin, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      const t = e.target;
      if (rootRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const previewSrc = selected ? resolveAdminMediaUrl(selected.url) : "";

  const panel =
    open && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            className="fixed z-[9999] rounded-lg border border-crm-border bg-crm-bg-card shadow-2xl"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            role="listbox"
          >
            <div
              className="overflow-y-auto overscroll-contain"
              style={{ maxHeight: coords.maxH }}
            >
              <button
                type="button"
                className={`w-full flex items-center gap-2 px-2 py-2 text-left text-xs hover:bg-crm-bg-hover sticky top-0 bg-crm-bg-card z-10 border-b border-crm-border ${!value ? "bg-crm-bg-hover" : ""}`}
                onClick={() => {
                  onChange?.("");
                  setOpen(false);
                }}
              >
                <span className="h-10 w-10 rounded border border-dashed border-crm-border flex items-center justify-center text-crm-text-dim shrink-0">
                  <FiX size={14} />
                </span>
                <span className="text-crm-text-muted">No media linked</span>
              </button>

              {choices.length === 0 ? (
                <p className="px-3 py-3 text-[11px] text-crm-text-muted">
                  Upload images on the Media step first, then pick one here.
                </p>
              ) : (
                choices.map((m) => {
                  const active = m.url === value;
                  const src = resolveAdminMediaUrl(m.url);
                  return (
                    <button
                      key={m.url}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-crm-bg-hover ${active ? "bg-crm-primary/10" : ""}`}
                      onClick={() => {
                        onChange?.(m.url);
                        setOpen(false);
                      }}
                    >
                      {m.type === "video" ? (
                        <span className="h-10 w-10 rounded border border-crm-border bg-crm-bg-hover flex items-center justify-center shrink-0 text-crm-primary">
                          <FiFilm size={16} />
                        </span>
                      ) : (
                        <img
                          src={src}
                          alt=""
                          className="h-10 w-10 rounded border border-crm-border object-cover shrink-0 bg-crm-bg"
                          loading="lazy"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-crm-text-bright font-medium truncate">
                          {m.type === "video" ? "Video" : "Product image"}
                        </span>
                        <span className="block text-[10px] text-crm-text-dim truncate font-mono">
                          {m.label}
                        </span>
                      </span>
                      {active && (
                        <span className="text-[10px] font-bold text-crm-primary shrink-0">Selected</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative min-w-[180px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="crm-input text-xs w-full flex items-center gap-2 py-1.5 px-2 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {selected ? (
          selected.type === "video" ? (
            <span className="h-8 w-8 rounded border border-crm-border bg-crm-bg-hover flex items-center justify-center shrink-0 text-crm-primary">
              <FiFilm size={14} />
            </span>
          ) : (
            <img
              src={previewSrc}
              alt=""
              className="h-8 w-8 rounded border border-crm-border object-cover shrink-0 bg-crm-bg"
              loading="lazy"
            />
          )
        ) : (
          <span className="h-8 w-8 rounded border border-dashed border-crm-border bg-crm-bg-hover flex items-center justify-center shrink-0 text-crm-text-dim">
            <FiImage size={14} />
          </span>
        )}
        <span className="flex-1 min-w-0 truncate text-crm-text-bright">
          {selected ? (selected.type === "video" ? "Video" : "Image") : "— from Media step —"}
        </span>
        <FiChevronDown size={14} className={`shrink-0 text-crm-text-dim transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {panel}
    </div>
  );
}
