import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import {
  ThemeProvider,
  useTheme,
  quantumDark,
  auroraLight,
  highContrastLight,
  highContrastDark,
  type ThemeTokens,
} from '../src/themes';
import { contrastRatio } from '../src/engine/wcag';
import { FORCED_COLORS_CSS, ensureForcedColorsStyles } from '../src/engine/forcedColors';

// High-contrast support has two halves:
//  - forced colours (Windows High Contrast): system-colour CSS, injected at
//    runtime and mirrored in global.css; checked in a real browser by
//    tests/browser/high-contrast.spec.ts, and for drift/shape here;
//  - `prefers-contrast: more`: ThemeProvider switches to the AAA themes.

const TEXT_TOKENS = ['text', 'textMuted', 'primary', 'secondary', 'danger', 'warning', 'success', 'info'] as const;
const SURFACES = ['bg', 'surface', 'surfaceAlt'] as const;

function worstPair(theme: ThemeTokens): { pair: string; ratio: number } {
  let worst = { pair: '', ratio: Infinity };
  for (const fg of TEXT_TOKENS) {
    for (const bg of SURFACES) {
      const ratio = contrastRatio(theme[fg], theme[bg]);
      if (ratio < worst.ratio) worst = { pair: `${fg} on ${bg}`, ratio };
    }
  }
  return worst;
}

describe('built-in theme contrast', () => {
  it.each([
    ['highContrastLight', highContrastLight],
    ['highContrastDark', highContrastDark],
  ])('%s: every text token is at least 7:1 (WCAG AAA) on every surface', (_name, theme) => {
    const worst = worstPair(theme);
    expect(worst.ratio, worst.pair).toBeGreaterThanOrEqual(7);
  });

  it.each([
    ['highContrastLight', highContrastLight],
    ['highContrastDark', highContrastDark],
  ])('%s: border is at least 3:1 against every surface (non-text contrast)', (_name, theme) => {
    for (const bg of SURFACES) expect(contrastRatio(theme.border, theme[bg]), bg).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ['quantumDark', quantumDark],
    ['auroraLight', auroraLight],
  ])('%s: text and textMuted are at least 4.5:1 (WCAG AA) on every surface', (_name, theme) => {
    for (const fg of ['text', 'textMuted'] as const) {
      for (const bg of SURFACES) {
        expect(contrastRatio(theme[fg], theme[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // Components draw text in every colour token (outlined buttons and badges,
  // tags, code tokens), so each one must reach AA on each surface. The
  // browser accessibility sweep found dark `secondary` (3.18:1), light
  // `warning` (2.37:1) and light `primary`/`success` on surfaceAlt (4.41:1).
  it.each([
    ['quantumDark', quantumDark],
    ['auroraLight', auroraLight],
  ])('%s: every text token is at least 4.5:1 (WCAG AA) on every surface', (_name, theme) => {
    const worst = worstPair(theme);
    expect(worst.ratio, worst.pair).toBeGreaterThanOrEqual(4.5);
  });
});

describe('forced-colors stylesheet', () => {
  const globalCss = readFileSync(resolve(__dirname, '../src/styles/global.css'), 'utf8');

  function forcedColorsBlock(css: string): string {
    const start = css.indexOf('@media (forced-colors: active)');
    expect(start, 'global.css has no forced-colors block').toBeGreaterThan(-1);
    let depth = 0;
    for (let i = css.indexOf('{', start); i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
    }
    throw new Error('unbalanced forced-colors block');
  }
  const norm = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();

  it('global.css carries the same rules the runtime injects', () => {
    expect(norm(forcedColorsBlock(globalCss))).toBe(norm(FORCED_COLORS_CSS));
  });

  it('only one forced-colors block exists in global.css', () => {
    expect(globalCss.split('@media (forced-colors: active)').length - 1).toBe(1);
  });

  it('never opts out of forced colours', () => {
    // `forced-color-adjust: none` keeps author colours, which is exactly what
    // a High Contrast user has asked the browser to replace.
    expect(FORCED_COLORS_CSS).not.toMatch(/forced-color-adjust\s*:\s*none/);
    expect(globalCss).not.toMatch(/forced-color-adjust\s*:\s*none/);
  });

  it('paints only with CSS system colours', () => {
    const values = [...FORCED_COLORS_CSS.matchAll(/:\s*([^;{}]+);/g)].map((m) => m[1]);
    for (const v of values) {
      expect(v, v).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|var\(--tkx/i);
    }
    expect(FORCED_COLORS_CSS).toMatch(/Highlight/);
    expect(FORCED_COLORS_CSS).toMatch(/ButtonText/);
  });

  it('gives every focusable element a focus-visible outline', () => {
    expect(FORCED_COLORS_CSS).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid Highlight/);
  });

  it('ensureForcedColorsStyles injects the sheet once, ahead of other styles', () => {
    document.getElementById('tkx-forced-colors')?.remove();
    const other = document.createElement('style');
    document.head.appendChild(other);
    ensureForcedColorsStyles(document);
    ensureForcedColorsStyles(document);
    const sheets = document.head.querySelectorAll('#tkx-forced-colors');
    expect(sheets).toHaveLength(1);
    expect(document.head.firstElementChild).toBe(sheets[0]);
    expect(sheets[0].textContent).toBe(FORCED_COLORS_CSS);
    other.remove();
  });

  it('ensureForcedColorsStyles is a no-op without a document', () => {
    expect(() => ensureForcedColorsStyles(undefined)).not.toThrow();
  });
});

describe('ThemeProvider and prefers-contrast: more', () => {
  const original = window.matchMedia;
  afterEach(() => {
    cleanup();
    window.matchMedia = original;
  });

  type Listener = (e: { matches: boolean }) => void;
  function mockMedia(initial: Record<string, boolean>) {
    const state = { ...initial };
    const listeners: Record<string, Listener[]> = {};
    window.matchMedia = vi.fn((query: string) => ({
      get matches() {
        return state[query] ?? false;
      },
      media: query,
      onchange: null,
      addListener: (l: Listener) => (listeners[query] ??= []).push(l),
      removeListener: () => {},
      addEventListener: (_: string, l: Listener) => (listeners[query] ??= []).push(l),
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    return {
      set(query: string, matches: boolean) {
        state[query] = matches;
        for (const l of listeners[query] ?? []) l({ matches });
      },
    };
  }

  const MORE = '(prefers-contrast: more)';
  const DARK = '(prefers-color-scheme: dark)';

  function renderBg(props: Record<string, unknown> = {}) {
    const seen: string[] = [];
    function Probe() {
      // Painted tokens are `var(--tkx-bg, <hex>)`; the hex is the fallback.
      seen.push(useTheme().bg);
      return null;
    }
    render(createElement(ThemeProvider, props, createElement(Probe)));
    return () => seen[seen.length - 1];
  }

  it('switches to highContrastLight in a light scheme', () => {
    mockMedia({ [MORE]: true });
    const bg = renderBg();
    expect(bg()).toContain(highContrastLight.bg);
  });

  it('switches to highContrastDark in a dark scheme', () => {
    mockMedia({ [MORE]: true, [DARK]: true });
    const bg = renderBg();
    expect(bg()).toContain(highContrastDark.bg);
  });

  it('follows the preference live', () => {
    const media = mockMedia({ [MORE]: false });
    const bg = renderBg();
    expect(bg()).toContain(auroraLight.bg);
    act(() => media.set(MORE, true));
    expect(bg()).toContain(highContrastLight.bg);
    act(() => media.set(MORE, false));
    expect(bg()).toContain(auroraLight.bg);
  });

  it('keeps an explicit theme', () => {
    mockMedia({ [MORE]: true });
    const bg = renderBg({ theme: quantumDark });
    expect(bg()).toContain(quantumDark.bg);
  });

  it('can be turned off with followContrastPreference={false}', () => {
    mockMedia({ [MORE]: true });
    const bg = renderBg({ followContrastPreference: false });
    expect(bg()).toContain(auroraLight.bg);
  });

  it('uses custom high-contrast themes when given', () => {
    mockMedia({ [MORE]: true });
    const custom = { ...highContrastLight, bg: '#fefefe' };
    const bg = renderBg({ highContrastLightTheme: custom });
    expect(bg()).toContain('#fefefe');
  });

  it('pins mode="dark" to the dark high-contrast variant', () => {
    mockMedia({ [MORE]: true });
    const bg = renderBg({ mode: 'dark' });
    expect(bg()).toContain(highContrastDark.bg);
  });

  it('writes the high-contrast tokens to :root', () => {
    mockMedia({ [MORE]: true });
    renderBg();
    expect(document.getElementById('tkx-theme')?.textContent).toContain(`--tkx-bg: ${highContrastLight.bg}`);
  });
});

describe('root exports', () => {
  it('exports the high-contrast themes from the package root', async () => {
    const root = await import('../index');
    expect(root.highContrastLight).toBe(highContrastLight);
    expect(root.highContrastDark).toBe(highContrastDark);
  });
});
