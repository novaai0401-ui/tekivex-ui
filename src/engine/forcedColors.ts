// ══════════════════════════════════════════════════════════════════════════════
// FORCED COLORS (Windows High Contrast, and similar modes)
// In forced-colors mode the browser replaces author colours with the user's
// system palette, and it drops box-shadows. Most components draw focus with
// `outline: none` plus a box-shadow, and draw state (switch on, checkbox
// checked, current page) with a background colour. In this mode both
// disappear, so focus is invisible and an "on" switch looks like an "off" one.
//
// These rules put the information back with system colours, which forced
// colours honour. `!important` is needed to beat inline styles. Everything
// sits inside `@media (forced-colors: active)`, so nothing changes outside
// that mode. Boundaries and state colours only apply to elements that carry a
// `tkx-` class or are TekiVex widget roles, so the host page's own controls
// are left alone. The focus rule applies to every focusable element: it only
// draws a system Highlight outline, which is what forced-colours users expect.
//
// The same CSS ships in src/styles/global.css for SSR and no-JS pages;
// tests/high-contrast.test.ts keeps the two in sync.
// ══════════════════════════════════════════════════════════════════════════════

export const FORCED_COLORS_CSS = `@media (forced-colors: active) {
  :is(a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])):focus-visible {
    outline: 2px solid Highlight !important;
    outline-offset: 2px !important;
  }
  input[class*="tkx-"]:focus-visible + span[aria-hidden="true"] {
    outline: 2px solid Highlight !important;
    outline-offset: 2px !important;
  }
  button[class*="tkx-"], [role="switch"], [role="slider"] {
    outline: 1px solid ButtonText;
    outline-offset: -1px;
  }
  [role="switch"] > span[aria-hidden="true"], [role="slider"] {
    background-color: ButtonText !important;
  }
  [data-tkx-part="slider-track"] {
    outline: 1px solid CanvasText;
  }
  [data-tkx-part="slider-range"] {
    background: Highlight !important;
  }
  [role="switch"][aria-checked="true"] {
    background-color: Highlight !important;
  }
  [role="switch"][aria-checked="true"] > span[aria-hidden="true"] {
    background-color: HighlightText !important;
  }
  input[class*="tkx-"]:checked + span[aria-hidden="true"],
  input[class*="tkx-"]:indeterminate + span[aria-hidden="true"] {
    background-color: Highlight !important;
    border-color: Highlight !important;
  }
  input[class*="tkx-"]:checked + span[aria-hidden="true"] svg {
    stroke: HighlightText !important;
  }
  input[class*="tkx-"]:checked + span[aria-hidden="true"] span,
  input[class*="tkx-"]:indeterminate + span[aria-hidden="true"] span {
    background-color: HighlightText !important;
  }
  [aria-current="page"][class*="tkx-"], button[aria-current="page"] {
    background-color: Highlight !important;
    color: HighlightText !important;
  }
  [role="tab"][aria-selected="true"] {
    text-decoration: underline 2px !important;
    text-underline-offset: 4px;
  }
  :is(button, input, [role="switch"], [role="slider"], [role="tab"])[class*="tkx-"]:disabled,
  [aria-disabled="true"]:is([role="switch"], [role="slider"], [role="tab"], button) {
    color: GrayText !important;
    outline-color: GrayText;
  }
}`;

const STYLE_ID = 'tkx-forced-colors';

/** Add the forced-colours stylesheet to the document once. No-op on the server. */
export function ensureForcedColorsStyles(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): void {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = FORCED_COLORS_CSS;
  // Prepend so an app's own forced-colors rules, added later, win ties.
  doc.head.insertBefore(el, doc.head.firstChild);
}
