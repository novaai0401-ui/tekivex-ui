// ══════════════════════════════════════════════════════════════════════════════
// Image source policy for agent messages.
//
// Image blocks in agent messages come from models, tools and retrieved content,
// none of which the app controls. Rendering a remote URL straight into <img>
// makes the user's browser contact that host: it learns the user's IP, timing
// and (without a referrer policy) the page URL — a tracking pixel the model can
// be prompt-injected into emitting. This module decides, deterministically on
// server and client, whether an image may load, must wait for the user, or is
// refused.
// ══════════════════════════════════════════════════════════════════════════════

import type { ImageSource } from '../core/types';

export interface AgentImagePolicy {
  /**
   * Origins whose images load without asking, e.g. `['https://cdn.example.com']`.
   * Relative URLs (same origin) always load. Absolute URLs — including ones on
   * your own origin — load only when listed here, so server and client render
   * the same markup.
   */
  allowedOrigins?: string[];
  /**
   * What to do with an image from any other origin. `'click-to-load'` (default)
   * renders a button that loads it on request; `'block'` never loads it.
   */
  remoteImages?: 'click-to-load' | 'block';
  /**
   * Map an allowed URL to the URL actually requested — e.g. route it through
   * your own image proxy: `(url) => '/img-proxy?u=' + encodeURIComponent(url.href)`.
   * Return `null` to refuse the image. Applies to absolute URL images that
   * would load (allowed or click-to-loaded) — not to relative (same-origin)
   * URLs or inline base64 images.
   */
  rewrite?: (url: URL) => string | null;
}

export type ResolvedImage =
  | { status: 'allowed'; src: string }
  | { status: 'remote'; src: string; host: string }
  | { status: 'blocked'; reason: string };

/** Raster formats safe to render inline. */
const INLINE_MEDIA_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
]);

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const RELATIVE_BASE = 'https://relative.tekivex.invalid';

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function applyRewrite(url: URL, policy: AgentImagePolicy): string | null {
  if (!policy.rewrite) return url.href;
  try {
    return policy.rewrite(url);
  } catch {
    return null;
  }
}

export function resolveAgentImage(
  source: ImageSource,
  policy: AgentImagePolicy = {},
): ResolvedImage {
  if (source.kind === 'base64') {
    const mediaType = (source.mediaType ?? 'image/png').toLowerCase();
    if (!INLINE_MEDIA_TYPES.has(mediaType)) {
      return { status: 'blocked', reason: `unsupported image type ${mediaType}` };
    }
    const data = source.data.replace(/\s+/g, '');
    if (!data || !BASE64_RE.test(data)) {
      return { status: 'blocked', reason: 'invalid image data' };
    }
    return { status: 'allowed', src: `data:${mediaType};base64,${data}` };
  }

  const raw = source.data.trim();
  let url: URL;
  try {
    url = new URL(raw, RELATIVE_BASE);
  } catch {
    return { status: 'blocked', reason: 'invalid image URL' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { status: 'blocked', reason: `${url.protocol.replace(':', '')} URLs are not allowed` };
  }

  const relative = url.origin === RELATIVE_BASE;
  const allowed = new Set(
    (policy.allowedOrigins ?? []).map(normalizeOrigin).filter((o): o is string => o !== null),
  );

  // Same-origin: no third party learns anything, so no rewrite either.
  if (relative) {
    return { status: 'allowed', src: url.href.slice(RELATIVE_BASE.length) };
  }

  if (allowed.has(url.origin)) {
    const src = applyRewrite(url, policy);
    return src ? { status: 'allowed', src } : { status: 'blocked', reason: 'refused by image policy' };
  }

  if (policy.remoteImages === 'block') {
    return { status: 'blocked', reason: `images from ${url.host} are not allowed` };
  }
  const src = applyRewrite(url, policy);
  return src
    ? { status: 'remote', src, host: url.host }
    : { status: 'blocked', reason: 'refused by image policy' };
}
