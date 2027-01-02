import React, { useRef, useState } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import {
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowUp,
  ArrowDown,
  Trash2,
  Type,
  PlayCircle,
} from "lucide-react";

const WIDTH_PRESETS = [33, 50, 75, 100];

export default function BlogMediaNodeView({ node, updateAttributes, deleteNode, selected, editor, getPos }) {
  const { mediaType, src, poster, youtubeId, alt, caption, layout = "top", width = 100 } = node.attrs;
  const [showAlt, setShowAlt] = useState(false);
  const figureRef = useRef(null);

  const moveBlock = (direction) => {
    if (!editor || typeof getPos !== "function") return;
    const pos = getPos();
    if (typeof pos !== "number") return;
    const { state } = editor;
    const { doc } = state;
    const resolved = doc.resolve(pos);
    const index = resolved.index(0);

    if (direction === "up" && index > 0) {
      const prevNode = doc.child(index - 1);
      const prevPos = pos - prevNode.nodeSize;
      const tr = state.tr
        .delete(pos, pos + node.nodeSize)
        .insert(prevPos, node);
      editor.view.dispatch(tr);
      editor.commands.focus();
    } else if (direction === "down" && index < doc.childCount - 1) {
      const nextNode = doc.child(index + 1);
      const insertPos = pos + nextNode.nodeSize;
      const tr = state.tr
        .delete(pos, pos + node.nodeSize)
        .insert(insertPos, node);
      editor.view.dispatch(tr);
      editor.commands.focus();
    }
  };

  const setLayout = (nextLayout) => {
    const patch = { layout: nextLayout };
    if ((nextLayout === "left" || nextLayout === "right") && width > 65) {
      patch.width = 48;
    } else if ((nextLayout === "top" || nextLayout === "bottom") && width < 50) {
      patch.width = 100;
    }
    updateAttributes(patch);
    if (nextLayout === "top" && layout === "bottom") {
      moveBlock("up");
    } else if (nextLayout === "bottom" && layout === "top") {
      moveBlock("down");
    }
  };

  const startResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const parentWidth = figureRef.current?.parentElement?.parentElement?.clientWidth || 720;
    const startWidthPx = (width / 100) * parentWidth;

    const onMove = (moveEvt) => {
      const delta = layout === "right" ? startX - moveEvt.clientX : moveEvt.clientX - startX;
      const nextPct = Math.round(((startWidthPx + delta) / parentWidth) * 100);
      const clamped = Math.min(100, Math.max(25, nextPct));
      updateAttributes({ width: clamped });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const wrapperClass = `bb-media bb-media--${layout} bb-media--${mediaType} group relative select-none`;

  return (
    <NodeViewWrapper
      as="figure"
      ref={figureRef}
      className={wrapperClass}
      style={{ width: `${Math.min(100, Math.max(25, Number(width) || 100))}%` }}
      data-bb-media="1"
      data-layout={layout}
      data-width={width}
    >
      {/* Floating Google Docs-style positioning & sizing toolbar */}
      <div
        contentEditable={false}
        className={`bb-media-toolbar ${
          selected ? "opacity-100 pointer-events-auto" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }`}
      >
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
          <button
            type="button"
            onClick={() => setLayout("left")}
            title="Wrap Left of Paragraph"
            className={`bb-mt-btn ${layout === "left" ? "bb-mt-btn--active" : ""}`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
            <span>Left</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("right")}
            title="Wrap Right of Paragraph"
            className={`bb-mt-btn ${layout === "right" ? "bb-mt-btn--active" : ""}`}
          >
            <AlignRight className="w-3.5 h-3.5" />
            <span>Right</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("top")}
            title="Above Paragraph (Top)"
            className={`bb-mt-btn ${layout === "top" ? "bb-mt-btn--active" : ""}`}
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
            <span>Top</span>
          </button>
          <button
            type="button"
            onClick={() => setLayout("bottom")}
            title="Below Paragraph (Bottom)"
            className={`bb-mt-btn ${layout === "bottom" ? "bb-mt-btn--active" : ""}`}
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Bottom</span>
          </button>
        </div>

        <div className="flex items-center gap-0.5 px-1.5 border-r border-slate-200">
          {WIDTH_PRESETS.map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => updateAttributes({ width: pct })}
              className={`bb-mt-btn ${Math.abs(width - pct) <= 3 ? "bb-mt-btn--active" : ""}`}
              title={`Width ${pct}%`}
            >
              {pct}%
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 pl-1">
          <button type="button" onClick={() => moveBlock("up")} title="Move Above Previous Paragraph" className="bb-mt-btn">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => moveBlock("down")} title="Move Below Next Paragraph" className="bb-mt-btn">
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          {mediaType === "image" && (
            <button
              type="button"
              onClick={() => setShowAlt((v) => !v)}
              title="Edit Alt Text"
              className={`bb-mt-btn ${showAlt ? "bb-mt-btn--active" : ""}`}
            >
              <Type className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => deleteNode()}
            title="Remove Media"
            className="bb-mt-btn text-red-600 hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Media container */}
      <div
        className={`relative rounded-xl overflow-hidden border transition-all bg-[#FAF8F4] ${
          selected ? "border-[#830283] ring-2 ring-[#830283]/25" : "border-[#E8DEC8]"
        }`}
      >
        {mediaType === "youtube" && youtubeId ? (
          <div className="bb-media-yt-wrap">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1`}
              title={caption || "YouTube video"}
              className="bb-media-yt-iframe"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : mediaType === "video" ? (
          <div className="relative bg-black">
            <video
              src={src}
              poster={poster || undefined}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[480px] object-contain"
            />
            <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#4B004B]/85 px-2.5 py-0.5 text-[10px] font-semibold text-white">
              <PlayCircle className="w-3 h-3" /> Auto-starts at 50% vol on storefront
            </span>
          </div>
        ) : (
          <img
            src={src}
            alt={alt || caption || "Post media"}
            className="w-full h-auto block object-cover"
            draggable={false}
          />
        )}

        {/* Drag-to-resize handle */}
        <div
          contentEditable={false}
          onMouseDown={startResize}
          title="Drag horizontally to resize"
          className={`absolute top-1/2 -translate-y-1/2 ${
            layout === "right" ? "left-1" : "right-1"
          } w-2.5 h-12 rounded-full bg-[#4B004B]/80 hover:bg-[#830283] cursor-ew-resize opacity-0 group-hover:opacity-100 transition-opacity shadow`}
        />
      </div>

      {/* Caption & optional alt text inputs */}
      <div contentEditable={false} className="mt-1.5 space-y-1">
        <input
          type="text"
          value={caption || ""}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          placeholder="Add a caption (optional)…"
          className="w-full bg-transparent text-xs text-slate-600 placeholder:text-slate-400 border-b border-transparent focus:border-[#830283]/40 focus:outline-none py-0.5 text-center"
        />
        {showAlt && mediaType === "image" && (
          <input
            type="text"
            value={alt || ""}
            onChange={(e) => updateAttributes({ alt: e.target.value })}
            placeholder="Image alt text for SEO & accessibility…"
            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-[#830283] focus:outline-none"
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}
