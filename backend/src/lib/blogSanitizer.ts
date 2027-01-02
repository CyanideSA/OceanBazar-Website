import sanitizeHtml from 'sanitize-html';

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Extract an 11-character YouTube video ID from standard, short, Shorts, or embed URLs. */
export function extractYouTubeId(raw: string): string | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  if (YOUTUBE_ID_RE.test(input)) return input;
  try {
    const url = new URL(input.startsWith('http') ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\//, '').split('/')[0] || '';
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = url.searchParams.get('v');
      if (v && YOUTUBE_ID_RE.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
        return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Build a clean privacy-enhanced YouTube embed URL with IFrame Player API enabled. */
export function buildYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`;
}

/** Derive an automatic JPEG poster frame URL from a Cloudinary video URL. */
export function cloudinaryVideoPoster(videoUrl: string | null | undefined): string | null {
  const raw = String(videoUrl || '').trim();
  if (!raw || !raw.includes('res.cloudinary.com') || !raw.includes('/video/upload/')) return null;
  const withTransform = raw.replace('/video/upload/', '/video/upload/so_1,f_jpg,q_auto/');
  return withTransform.replace(/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i, '.jpg$2');
}

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|transparent|inherit)$/i;
const FONT_SIZE_RE = /^(\d{1,2}(\.\d{1,2})?(px|rem|em))$/;
const LINE_HEIGHT_RE = /^(\d(\.\d{1,2})?|normal)$/;
const WIDTH_RE = /^(\d{2,3}%|auto)$/;
const TEXT_ALIGN_RE = /^(left|right|center|justify)$/;
const FONT_FAMILY_RE = /^['"]?[A-Za-z0-9\s,'"-]{1,120}$/;

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr',
    'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'span', 'a',
    'ul', 'ol', 'li', 'label', 'input',
    'blockquote', 'pre', 'code',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'figure', 'figcaption', 'img', 'video', 'source', 'div', 'iframe',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel', 'class'],
    p: ['class', 'style'],
    h1: ['class', 'style'],
    h2: ['class', 'style'],
    h3: ['class', 'style'],
    h4: ['class', 'style'],
    blockquote: ['class', 'style'],
    ul: ['class', 'data-type'],
    ol: ['class'],
    li: ['class', 'data-type', 'data-checked'],
    span: ['class', 'style'],
    div: ['class', 'style', 'data-bb-video-wrap', 'data-youtube-id'],
    label: ['class'],
    input: ['type', 'checked', 'disabled', 'class'],
    table: ['class', 'style'],
    thead: ['class'],
    tbody: ['class'],
    tfoot: ['class'],
    tr: ['class'],
    th: ['class', 'style', 'colspan', 'rowspan'],
    td: ['class', 'style', 'colspan', 'rowspan'],
    figure: [
      'class', 'style', 'data-bb-media', 'data-media-type', 'data-layout',
      'data-width', 'data-public-id', 'data-youtube-id', 'data-src', 'data-poster',
    ],
    figcaption: ['class'],
    img: ['src', 'alt', 'loading', 'width', 'height', 'class', 'style'],
    video: ['src', 'poster', 'controls', 'playsinline', 'preload', 'muted', 'loop', 'class', 'style', 'data-bb-autoplay'],
    source: ['src', 'type'],
    iframe: [
      'src', 'allow', 'allowfullscreen', 'loading', 'title',
      'referrerpolicy', 'class', 'frameborder', 'data-bb-yt-embed', 'data-youtube-id',
    ],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
    video: ['http', 'https'],
    source: ['http', 'https'],
    iframe: ['https'],
  },
  allowedIframeHostnames: ['www.youtube-nocookie.com', 'www.youtube.com'],
  allowIframeRelativeUrls: false,
  allowedStyles: {
    '*': {
      color: [COLOR_RE],
      'background-color': [COLOR_RE],
      'font-size': [FONT_SIZE_RE],
      'font-family': [FONT_FAMILY_RE],
      'text-align': [TEXT_ALIGN_RE],
      'line-height': [LINE_HEIGHT_RE],
      width: [WIDTH_RE],
    },
  },
  transformTags: {
    a: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.target === '_blank') {
        next.rel = 'noopener noreferrer';
      }
      return { tagName, attribs: next };
    },
    input: (tagName, attribs): sanitizeHtml.Tag => {
      if (attribs.type !== 'checkbox') {
        return { tagName: 'span', attribs: {} as sanitizeHtml.Attributes };
      }
      const next: sanitizeHtml.Attributes = {
        type: 'checkbox',
        disabled: 'disabled',
      };
      if (attribs.checked !== undefined) {
        next.checked = 'checked';
      }
      return { tagName, attribs: next };
    },
    iframe: (tagName, attribs): sanitizeHtml.Tag => {
      const ytId = extractYouTubeId(attribs['data-youtube-id'] || attribs.src || '');
      if (!ytId) {
        return { tagName: 'span', attribs: {} as sanitizeHtml.Attributes };
      }
      const nextAttribs: sanitizeHtml.Attributes = {
        src: buildYouTubeEmbedUrl(ytId),
        title: attribs.title || 'YouTube video player',
        allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
        allowfullscreen: 'allowfullscreen',
        loading: 'lazy',
        referrerpolicy: 'strict-origin-when-cross-origin',
        class: 'bb-media-yt-iframe',
        'data-bb-yt-embed': '1',
        'data-youtube-id': ytId,
      };
      return { tagName, attribs: nextAttribs };
    },
    video: (tagName, attribs) => {
      const next: sanitizeHtml.Attributes = {
        ...attribs,
        controls: 'controls',
        playsinline: 'playsinline',
        preload: attribs.preload || 'metadata',
        'data-bb-autoplay': '1',
      };
      if (!next.poster && next.src) {
        const derived = cloudinaryVideoPoster(next.src);
        if (derived) next.poster = derived;
      }
      return { tagName, attribs: next };
    },
  },
  exclusiveFilter: (frame) => {
    // Strip empty span created when a non-checkbox input or invalid iframe was neutralized
    if (frame.tag === 'iframe' && !frame.attribs.src) return true;
    return false;
  },
};

/** Sanitize rich blog post HTML while preserving BlogMedia layout, Cloudinary media, and YouTube embeds. */
export function sanitizeBlogHtml(rawHtml: unknown): string {
  const input = typeof rawHtml === 'string' ? rawHtml.trim() : '';
  if (!input) return '';
  return sanitizeHtml(input, SANITIZE_OPTIONS).trim();
}

/** Strip HTML and normalize plain text for excerpts and reading-time calculation. */
export function htmlToPlainText(rawHtml: string | null | undefined): string {
  if (!rawHtml) return '';
  return sanitizeHtml(rawHtml, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Generate an auto-excerpt from HTML if no manual excerpt was provided. */
export function buildAutoExcerpt(rawHtml: string | null | undefined, maxLen = 180): string {
  const plain = htmlToPlainText(rawHtml);
  if (!plain) return '';
  if (plain.length <= maxLen) return plain;
  const cut = plain.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
  return `${cut || plain.slice(0, maxLen).trim()}…`;
}

/** Compute reading time (minutes) and embedded media counts across EN + BN bodies. */
export function computeBlogStats(htmlEn: string, htmlBn: string): {
  readingTimeMin: number;
  imageCount: number;
  videoCount: number;
} {
  const wordsEn = htmlToPlainText(htmlEn).split(/\s+/).filter(Boolean).length;
  const wordsBn = htmlToPlainText(htmlBn).split(/\s+/).filter(Boolean).length;
  const maxWords = Math.max(wordsEn, wordsBn);
  const readingTimeMin = Math.max(1, Math.ceil(maxWords / 190));

  const primaryHtml = htmlEn || htmlBn;
  const imageCount = (primaryHtml.match(/<img\b/gi) || []).length;
  const directVideos = (primaryHtml.match(/<video\b/gi) || []).length;
  const ytVideos = (primaryHtml.match(/data-bb-yt-embed=["']?1["']?/gi) || []).length;
  const videoCount = directVideos + ytVideos;

  return { readingTimeMin, imageCount, videoCount };
}

/** Sanitize customer or admin comment body: plain text only, UTF-8 Bangla safe, 1–1500 chars. */
export function sanitizeCommentBody(raw: unknown): string {
  const stripped = sanitizeHtml(String(raw ?? ''), {
    allowedTags: [],
    allowedAttributes: {},
  });
  return stripped
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 1500);
}
