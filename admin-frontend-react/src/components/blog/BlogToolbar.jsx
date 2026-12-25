import React, { useRef, useState } from "react";
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Minus,
  Link2,
  Table as TableIcon,
  ImagePlus,
  Video,
  Youtube,
  Eraser,
  Highlighter,
  Palette,
  Loader2,
  X,
} from "lucide-react";
import { extractYouTubeId } from "./extensions/BlogMediaExtension";

const FONT_FAMILIES = [
  { label: "Default Sans", value: "" },
  { label: "Hind Siliguri (বাংলা)", value: "'Hind Siliguri', sans-serif" },
  { label: "Playfair Display", value: "'Playfair Display', Georgia, serif" },
  { label: "Plus Jakarta Sans", value: "'Plus Jakarta Sans', sans-serif" },
  { label: "Georgia Serif", value: "Georgia, serif" },
  { label: "Monospace", value: "ui-monospace, SFMono-Regular, monospace" },
];

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "30px", "36px", "48px"];
const LINE_HEIGHTS = [
  { label: "1.15", value: "1.15" },
  { label: "1.4", value: "1.4" },
  { label: "1.6", value: "1.6" },
  { label: "1.75 (Default)", value: "1.75" },
  { label: "2.0", value: "2.0" },
  { label: "2.5", value: "2.5" },
];

const TEXT_COLORS = ["#1F1621", "#4B004B", "#830283", "#9A742A", "#0F766E", "#B91C1C", "#1D4ED8", "#475569"];
const HIGHLIGHT_COLORS = ["#FEF08A", "#FDE68A", "#FBCFE8", "#E9D5FF", "#CCFBF1", "#DBEAFE"];

function ToolBtn({ active, disabled, onClick, title, children, className = "" }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center justify-center gap-1 h-8 min-w-[30px] px-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-35 ${
        active
          ? "bg-[#4B004B] text-white"
          : "text-slate-700 hover:bg-[#F5EEF7] hover:text-[#4B004B]"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export default function BlogToolbar({
  editor,
  uploadingCount = 0,
  onUploadFiles,
  defaultMediaLayout = "top",
  onChangeDefaultMediaLayout,
}) {
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [ytOpen, setYtOpen] = useState(false);
  const [ytInput, setYtInput] = useState("");
  const [ytLayout, setYtLayout] = useState("top");
  const [ytError, setYtError] = useState("");
  const [colorMenu, setColorMenu] = useState(null); // "text" | "highlight" | null

  if (!editor) return null;

  const currentHeading = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
    ? "h2"
    : editor.isActive("heading", { level: 3 })
    ? "h3"
    : editor.isActive("heading", { level: 4 })
    ? "h4"
    : "p";

  const handleHeadingChange = (val) => {
    if (val === "p") {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(val.replace("h", ""));
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const openLinkPrompt = () => {
    const prev = editor.getAttributes("link")?.href || "";
    setLinkUrl(prev);
    setLinkOpen(true);
  };

  const applyLink = (e) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      const href = /^https?:\/\/|^mailto:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href, target: "_blank" }).run();
    }
    setLinkOpen(false);
  };

  const insertYouTube = (e) => {
    e.preventDefault();
    const ytId = extractYouTubeId(ytInput);
    if (!ytId) {
      setYtError("Paste a valid YouTube or YouTube Shorts link (e.g. https://youtu.be/... or https://youtube.com/shorts/...)");
      return;
    }
    const width = ytLayout === "left" || ytLayout === "right" ? 50 : 100;
    editor
      .chain()
      .focus()
      .insertBlogMedia({
        mediaType: "youtube",
        youtubeId: ytId,
        src: `https://www.youtube-nocookie.com/embed/${ytId}`,
        layout: ytLayout,
        width,
        caption: "",
      })
      .run();
    setYtInput("");
    setYtError("");
    setYtOpen(false);
  };

  const inTable = editor.isActive("table");

  return (
    <div className="sticky top-0 z-20 border-b border-[#E8DEC8] bg-[#FAF8F4]/95 backdrop-blur px-3 py-2 space-y-1.5">
      {/* Row 1: History, Typography, Inline Marks, Colors */}
      <div className="flex flex-wrap items-center gap-1">
        <ToolBtn onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo (Ctrl+Z)">
          <Undo2 className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo (Ctrl+Y)">
          <Redo2 className="w-3.5 h-3.5" />
        </ToolBtn>

        <span className="h-5 w-px bg-[#E2D6BF] mx-1" />

        <select
          value={currentHeading}
          onChange={(e) => handleHeadingChange(e.target.value)}
          className="h-8 rounded-md border border-[#E2D6BF] bg-white px-2 text-xs font-medium text-slate-800 focus:border-[#830283] focus:outline-none"
          title="Paragraph / Heading style"
        >
          <option value="p">Normal text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
        </select>

        <select
          value={editor.getAttributes("textStyle")?.fontFamily || ""}
          onChange={(e) => {
            if (!e.target.value) editor.chain().focus().unsetFontFamily().run();
            else editor.chain().focus().setFontFamily(e.target.value).run();
          }}
          className="h-8 rounded-md border border-[#E2D6BF] bg-white px-2 text-xs text-slate-800 focus:border-[#830283] focus:outline-none max-w-[145px]"
          title="Font family"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <select
          value={editor.getAttributes("textStyle")?.fontSize || "16px"}
          onChange={(e) => editor.chain().focus().setFontSize(e.target.value).run()}
          className="h-8 rounded-md border border-[#E2D6BF] bg-white px-1.5 text-xs text-slate-800 focus:border-[#830283] focus:outline-none"
          title="Font size"
        >
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>
              {s.replace("px", "")}
            </option>
          ))}
        </select>

        <select
          value={editor.getAttributes("paragraph")?.lineHeight || "1.75"}
          onChange={(e) => editor.chain().focus().setLineHeight(e.target.value).run()}
          className="h-8 rounded-md border border-[#E2D6BF] bg-white px-1.5 text-xs text-slate-800 focus:border-[#830283] focus:outline-none"
          title="Line spacing"
        >
          {LINE_HEIGHTS.map((lh) => (
            <option key={lh.value} value={lh.value}>
              LH {lh.label}
            </option>
          ))}
        </select>

        <span className="h-5 w-px bg-[#E2D6BF] mx-1" />

        <ToolBtn active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)">
          <Bold className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)">
          <Italic className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)">
          <UnderlineIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough">
          <Strikethrough className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("subscript")} onClick={() => editor.chain().focus().toggleSubscript().run()} title="Subscript">
          <SubscriptIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("superscript")} onClick={() => editor.chain().focus().toggleSuperscript().run()} title="Superscript">
          <SuperscriptIcon className="w-3.5 h-3.5" />
        </ToolBtn>

        {/* Text color & highlight popovers */}
        <div className="relative">
          <ToolBtn
            active={colorMenu === "text"}
            onClick={() => setColorMenu((m) => (m === "text" ? null : "text"))}
            title="Text color"
          >
            <Palette className="w-3.5 h-3.5" />
          </ToolBtn>
          {colorMenu === "text" && (
            <div className="absolute left-0 top-9 z-40 flex items-center gap-1.5 rounded-lg border border-[#E2D6BF] bg-white p-2 shadow-lg">
              {TEXT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    editor.chain().focus().setColor(hex).run();
                    setColorMenu(null);
                  }}
                  className="w-5 h-5 rounded-full border border-slate-200"
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetColor().run();
                  setColorMenu(null);
                }}
                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <ToolBtn
            active={colorMenu === "highlight" || editor.isActive("highlight")}
            onClick={() => setColorMenu((m) => (m === "highlight" ? null : "highlight"))}
            title="Highlight color"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </ToolBtn>
          {colorMenu === "highlight" && (
            <div className="absolute left-0 top-9 z-40 flex items-center gap-1.5 rounded-lg border border-[#E2D6BF] bg-white p-2 shadow-lg">
              {HIGHLIGHT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    editor.chain().focus().toggleHighlight({ color: hex }).run();
                    setColorMenu(null);
                  }}
                  className="w-5 h-5 rounded-full border border-slate-200"
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetHighlight().run();
                  setColorMenu(null);
                }}
                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        <ToolBtn
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          title="Clear formatting"
        >
          <Eraser className="w-3.5 h-3.5" />
        </ToolBtn>
      </div>

      {/* Row 2: Alignment, Lists, Blocks, Table, Media Insertion */}
      <div className="flex flex-wrap items-center gap-1">
        <ToolBtn active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()} title="Align left">
          <AlignLeft className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()} title="Align center">
          <AlignCenter className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()} title="Align right">
          <AlignRight className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()} title="Justify">
          <AlignJustify className="w-3.5 h-3.5" />
        </ToolBtn>

        <span className="h-5 w-px bg-[#E2D6BF] mx-1" />

        <ToolBtn active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">
          <List className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered list">
          <ListOrdered className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("taskList")} onClick={() => editor.chain().focus().toggleTaskList().run()} title="Checklist">
          <CheckSquare className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Pull quote">
          <Quote className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()} title="Code block">
          <Code className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Divider line">
          <Minus className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn active={editor.isActive("link")} onClick={openLinkPrompt} title="Insert / edit link">
          <Link2 className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn
          active={inTable}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          title="Insert 3×3 Table"
        >
          <TableIcon className="w-3.5 h-3.5" />
        </ToolBtn>

        {inTable && (
          <div className="inline-flex items-center gap-1 rounded-md border border-[#E2D6BF] bg-white px-1.5 py-0.5 text-[11px]">
            <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="hover:text-[#830283]">+Row</button>
            <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="hover:text-[#830283]">+Col</button>
            <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="hover:text-red-600">-Row</button>
            <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="hover:text-red-600">-Col</button>
            <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="text-red-600 font-semibold">Del Table</button>
          </div>
        )}

        <span className="h-5 w-px bg-[#E2D6BF] mx-1" />

        {/* Default placement selector for newly inserted media */}
        <select
          value={defaultMediaLayout}
          onChange={(e) => onChangeDefaultMediaLayout?.(e.target.value)}
          className="h-8 rounded-md border border-[#E2D6BF] bg-white px-2 text-xs text-[#4B004B] font-medium focus:border-[#830283] focus:outline-none"
          title="Default position for newly inserted media"
        >
          <option value="top">Place: Top (Above)</option>
          <option value="bottom">Place: Bottom (Below)</option>
          <option value="left">Place: Left Wrap</option>
          <option value="right">Place: Right Wrap</option>
        </select>

        <button
          type="button"
          disabled={uploadingCount > 0}
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#4B004B] text-white text-xs font-semibold hover:bg-[#6A036A] disabled:opacity-50 transition-colors"
          title="Upload one or multiple photos or animated GIFs (up to 25 MB each)"
        >
          {uploadingCount > 0 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
          <span>Photos</span>
        </button>

        <button
          type="button"
          disabled={uploadingCount > 0}
          onClick={() => videoInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#830283] text-white text-xs font-semibold hover:bg-[#6A036A] disabled:opacity-50 transition-colors"
          title="Upload one or multiple videos (up to 50 MB each)"
        >
          <Video className="w-3.5 h-3.5" />
          <span>Videos</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setYtLayout(defaultMediaLayout);
            setYtError("");
            setYtOpen(true);
          }}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-[#E2D6BF] bg-white text-xs font-semibold text-[#4B004B] hover:bg-[#F5EEF7] transition-colors"
          title="Embed a YouTube video or YouTube Short"
        >
          <Youtube className="w-3.5 h-3.5 text-red-600" />
          <span>YouTube</span>
        </button>

        {uploadingCount > 0 && (
          <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            <Loader2 className="w-3 h-3 animate-spin" /> Uploading {uploadingCount}…
          </span>
        )}
      </div>

      {/* Hidden file pickers (multiple supported) */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,image/gif,.gif"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (files.length) onUploadFiles?.(files, "image");
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (files.length) onUploadFiles?.(files, "video");
        }}
      />

      {/* Inline Link Dialog */}
      {linkOpen && (
        <form onSubmit={applyLink} className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2D6BF] bg-white p-2 shadow-sm">
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://bloomingbuy.shop/..."
            autoFocus
            className="flex-1 min-w-[200px] rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-[#830283] focus:outline-none"
          />
          <button type="submit" className="rounded-md bg-[#4B004B] px-3 py-1 text-xs font-semibold text-white">
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              setLinkOpen(false);
            }}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
          >
            Remove
          </button>
          <button type="button" onClick={() => setLinkOpen(false)} className="p-1 text-slate-500 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Inline YouTube Embed Dialog */}
      {ytOpen && (
        <form onSubmit={insertYouTube} className="rounded-lg border border-[#E2D6BF] bg-white p-3 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4B004B] flex items-center gap-1.5">
              <Youtube className="w-4 h-4 text-red-600" /> Embed YouTube / YouTube Shorts
            </span>
            <button type="button" onClick={() => setYtOpen(false)} className="p-1 text-slate-500 hover:text-slate-800">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ytInput}
              onChange={(e) => {
                setYtInput(e.target.value);
                setYtError("");
              }}
              placeholder="Paste YouTube link (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...)"
              autoFocus
              className="flex-1 min-w-[240px] rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#830283] focus:outline-none"
            />
            <select
              value={ytLayout}
              onChange={(e) => setYtLayout(e.target.value)}
              className="rounded-md border border-slate-200 px-2 py-1.5 text-xs"
            >
              <option value="top">Top (Above)</option>
              <option value="bottom">Bottom (Below)</option>
              <option value="left">Left Wrap</option>
              <option value="right">Right Wrap</option>
            </select>
            <button type="submit" className="rounded-md bg-[#4B004B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6A036A]">
              Insert Video
            </button>
          </div>
          {ytError && <p className="text-xs text-red-600">{ytError}</p>}
        </form>
      )}
    </div>
  );
}
