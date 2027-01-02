import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import BlogMediaNodeView from "../BlogMediaNodeView";

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeId(raw) {
  const input = String(raw || "").trim();
  if (!input) return null;
  if (YOUTUBE_ID_RE.test(input)) return input;
  try {
    const url = new URL(input.startsWith("http") ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.replace(/^\//, "").split("/")[0] || "";
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v && YOUTUBE_ID_RE.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2 && ["embed", "shorts", "live", "v"].includes(parts[0])) {
        return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function deriveCloudinaryVideoPoster(url) {
  const raw = String(url || "").trim();
  if (!raw || !raw.includes("res.cloudinary.com") || !raw.includes("/video/upload/")) return "";
  return raw
    .replace("/video/upload/", "/video/upload/so_1,f_jpg,q_auto/")
    .replace(/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i, ".jpg$2");
}

export const BlogMediaExtension = Node.create({
  name: "blogMedia",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      mediaType: {
        default: "image",
        parseHTML: (el) => el.getAttribute("data-media-type") || (el.querySelector("iframe") ? "youtube" : el.querySelector("video") ? "video" : "image"),
      },
      src: {
        default: "",
        parseHTML: (el) =>
          el.getAttribute("data-src") ||
          el.querySelector("img")?.getAttribute("src") ||
          el.querySelector("video")?.getAttribute("src") ||
          el.querySelector("iframe")?.getAttribute("src") ||
          "",
      },
      poster: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-poster") || el.querySelector("video")?.getAttribute("poster") || "",
      },
      publicId: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-public-id") || "",
      },
      youtubeId: {
        default: "",
        parseHTML: (el) =>
          el.getAttribute("data-youtube-id") ||
          extractYouTubeId(el.querySelector("iframe")?.getAttribute("src") || "") ||
          "",
      },
      alt: {
        default: "",
        parseHTML: (el) => el.querySelector("img")?.getAttribute("alt") || "",
      },
      caption: {
        default: "",
        parseHTML: (el) => el.querySelector("figcaption")?.textContent || "",
      },
      layout: {
        default: "top",
        parseHTML: (el) => {
          const v = el.getAttribute("data-layout") || "top";
          return ["left", "right", "top", "bottom"].includes(v) ? v : "top";
        },
      },
      width: {
        default: 100,
        parseHTML: (el) => {
          const raw = Number(el.getAttribute("data-width") || String(el.style.width || "").replace("%", ""));
          return Number.isFinite(raw) && raw >= 25 && raw <= 100 ? Math.round(raw) : 100;
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "figure[data-bb-media]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const mediaType = HTMLAttributes.mediaType || "image";
    const layout = ["left", "right", "top", "bottom"].includes(HTMLAttributes.layout) ? HTMLAttributes.layout : "top";
    const width = Math.min(100, Math.max(25, Number(HTMLAttributes.width) || (layout === "left" || layout === "right" ? 48 : 100)));
    const src = HTMLAttributes.src || "";
    const poster = HTMLAttributes.poster || (mediaType === "video" ? deriveCloudinaryVideoPoster(src) : "");
    const youtubeId = HTMLAttributes.youtubeId || (mediaType === "youtube" ? extractYouTubeId(src) || "" : "");
    const caption = String(HTMLAttributes.caption || "").trim();
    const alt = String(HTMLAttributes.alt || caption || "Blooming Blog media").trim();

    const figureAttrs = mergeAttributes({
      class: `bb-media bb-media--${layout} bb-media--${mediaType}`,
      style: `width: ${width}%`,
      "data-bb-media": "1",
      "data-media-type": mediaType,
      "data-layout": layout,
      "data-width": String(width),
      ...(HTMLAttributes.publicId ? { "data-public-id": HTMLAttributes.publicId } : {}),
      ...(youtubeId ? { "data-youtube-id": youtubeId } : {}),
      ...(src ? { "data-src": src } : {}),
      ...(poster ? { "data-poster": poster } : {}),
    });

    let mediaEl;
    if (mediaType === "youtube" && youtubeId) {
      mediaEl = [
        "div",
        { class: "bb-media-yt-wrap", "data-youtube-id": youtubeId },
        [
          "iframe",
          {
            src: `https://www.youtube-nocookie.com/embed/${youtubeId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`,
            title: caption || "YouTube video player",
            allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
            allowfullscreen: "allowfullscreen",
            loading: "lazy",
            referrerpolicy: "strict-origin-when-cross-origin",
            class: "bb-media-yt-iframe",
            "data-bb-yt-embed": "1",
            "data-youtube-id": youtubeId,
          },
        ],
      ];
    } else if (mediaType === "video") {
      mediaEl = [
        "div",
        { class: "bb-media-video-wrap", "data-bb-video-wrap": "1" },
        [
          "video",
          {
            src,
            ...(poster ? { poster } : {}),
            controls: "controls",
            playsinline: "playsinline",
            preload: "metadata",
            "data-bb-autoplay": "1",
            class: "bb-media-video",
          },
        ],
      ];
    } else {
      mediaEl = [
        "img",
        {
          src,
          alt,
          loading: "lazy",
          class: "bb-media-img",
        },
      ];
    }

    const children = [mediaEl];
    if (caption) {
      children.push(["figcaption", { class: "bb-media-caption" }, caption]);
    }

    return ["figure", figureAttrs, ...children];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BlogMediaNodeView);
  },

  addCommands() {
    return {
      insertBlogMedia:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs,
          }),
    };
  },
});
