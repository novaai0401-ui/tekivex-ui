// Small display helpers shared by the interaction components.

import type { CSSProperties } from 'react';

/** JSON for display; never throws (cycles, BigInt). Strings pass through. */
export function formatValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined) return '';
  const seen = new WeakSet<object>();
  try {
    return (
      JSON.stringify(
        value,
        (_k, v: unknown) => {
          if (typeof v === 'bigint') return `${v.toString()}n`;
          if (v && typeof v === 'object') {
            if (seen.has(v)) return '[Circular]';
            seen.add(v);
          }
          return v;
        },
        2,
      ) ?? String(value)
    );
  } catch {
    return String(value);
  }
}

/**
 * A link target safe to put in href: http(s), mailto, or a relative URL.
 * Anything else (javascript:, data:, vbscript:, file:, …) returns null.
 */
export function safeLinkHref(raw: string | undefined): string | null {
  if (!raw) return null;
  // eslint-disable-next-line no-control-regex
  const t = raw.trim().replace(/[\u0000-\u001F\u007F\s]/g, '');
  if (!t) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(t);
  if (!scheme) return t.startsWith('//') ? `https:${t}` : t;
  return /^(https?|mailto)$/i.test(scheme[1]) ? t : null;
}

/** A filename safe to offer for download. */
export function safeFilename(name: string | undefined, fallback = 'artifact.txt'): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  const clean = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  return clean || fallback;
}

/** Visually hidden but read by screen readers. */
export const SR_ONLY: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0,0,0,0)',
  whiteSpace: 'nowrap',
  border: 0,
};
