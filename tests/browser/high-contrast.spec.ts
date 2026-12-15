import { test, expect, type Page } from '@playwright/test';
import { gotoComponent, runAxe, formatViolations, LIVE_DEMO } from './helpers';

// ─────────────────────────────────────────────────────────────────────────────
// High-contrast modes, in a real browser.
//
// 1. Forced colours (Windows High Contrast and similar). The browser swaps
//    author colours for the system palette and drops box-shadows, so a focus
//    ring drawn with box-shadow, or a state shown only by background colour,
//    disappears. These tests check, under emulated `forced-colors: active`:
//      - keyboard focus visibly changes the focused control;
//      - toggling a switch / checkbox / radio visibly changes it;
//      - solid buttons and the slider track keep a visible boundary.
//    Forced-colours emulation is Chromium-only in Playwright, so this block
//    runs in the chromium project only.
//
// 2. `prefers-contrast: more`. ThemeProvider (and the demo) switch to the
//    built-in highContrastLight / highContrastDark themes. axe's AAA rule
//    (color-contrast-enhanced, 7:1) must pass on the rendered components.
// ─────────────────────────────────────────────────────────────────────────────

/** Pick the first visible focusable control in the first live demo; mark it. */
async function markFirstControl(page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.evaluate((sel) => {
    document.querySelectorAll('[data-hc-target],[data-hc-visual]').forEach((e) => {
      e.removeAttribute('data-hc-target');
      e.removeAttribute('data-hc-visual');
    });
    const region = document.querySelector('[aria-label^="Live demo"]')!;
    const candidates = [...region.querySelectorAll<HTMLElement>(sel)];
    for (const el of candidates) {
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') continue;
      // sr-only inputs (checkbox, radio) are drawn by their <label>.
      const visual = el.getBoundingClientRect().width > 4 ? el : (el.closest('label') as HTMLElement | null);
      if (!visual) continue;
      const r = visual.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      el.setAttribute('data-hc-target', '');
      visual.setAttribute('data-hc-visual', '');
      visual.scrollIntoView({ block: 'center' });
      const b = visual.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    }
    throw new Error(`no visible control matching ${sel}`);
  }, selector);
  return { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 };
}

/** Focus the marked control with the keyboard, so :focus-visible applies. */
async function keyboardFocusMarked(page: Page): Promise<void> {
  await page.evaluate(() => {
    const el = document.querySelector('[data-hc-target]')!;
    const sentinel = document.createElement('button');
    sentinel.id = '__hc_sentinel';
    sentinel.textContent = 'before';
    sentinel.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    el.parentNode!.insertBefore(sentinel, el);
    sentinel.focus();
  });
  await page.keyboard.press('Tab');
  await page.evaluate(() => document.getElementById('__hc_sentinel')?.remove());
  await expect(page.locator('[data-hc-target]')).toBeFocused();
}

const FOCUS_CASES: Array<[slug: string, selector: string]> = [
  ['button', 'button'],
  ['toggle', '[role="switch"]'],
  ['checkbox', 'input[type="checkbox"]'],
  ['radio', 'input[type="radio"]'],
  ['input', 'input'],
  ['textarea', 'textarea'],
  ['tabs', '[role="tab"]'],
  ['slider', '[role="slider"]'],
  ['select', '[role="combobox"]'],
  ['accordion', 'button[aria-expanded]'],
  ['pagination', 'button[aria-label]'],
  ['menu', 'button'],
];

test.describe('Forced colours (Windows High Contrast)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'forced-colors emulation is Chromium-only');
  // `forcedColors` / `contrast` are context options, not test fixtures, so
  // `test.use({ forcedColors })` would be silently ignored. Emulate per page.
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
  });

  for (const [slug, selector] of FOCUS_CASES) {
    test(`${slug}: keyboard focus is visible`, async ({ page }) => {
      await gotoComponent(page, slug);
      const clip = await markFirstControl(page, selector);
      await page.mouse.move(0, 0);
      const before = await page.screenshot({ clip, animations: 'disabled' });
      await keyboardFocusMarked(page);
      const after = await page.screenshot({ clip, animations: 'disabled' });
      expect(before.equals(after), `focusing the ${slug} control changed no pixels in forced-colors mode`).toBe(false);
    });
  }

  const STATE_CASES: Array<[slug: string, selector: string, read: string]> = [
    ['toggle', '[role="switch"]', 'aria-checked'],
    ['checkbox', 'input[type="checkbox"]', 'checked'],
    ['radio', 'input[type="radio"]:not(:checked)', 'checked'],
  ];
  for (const [slug, selector, read] of STATE_CASES) {
    test(`${slug}: on and off look different`, async ({ page }) => {
      await gotoComponent(page, slug);
      const clip = await markFirstControl(page, selector);
      const control = page.locator('[data-hc-target]');
      const state = () =>
        control.evaluate((el, r) => (r === 'checked' ? String((el as HTMLInputElement).checked) : el.getAttribute(r)), read);
      const before = await state();
      const off = await page.screenshot({ clip, animations: 'disabled' });
      await page.locator('[data-hc-visual]').click();
      await expect.poll(state).not.toBe(before);
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const on = await page.screenshot({ clip, animations: 'disabled' });
      expect(off.equals(on), `${slug} state change is invisible in forced-colors mode`).toBe(false);
    });
  }

  test('solid button and slider track keep a visible boundary', async ({ page }) => {
    await gotoComponent(page, 'button');
    const buttonOutline = await page
      .locator(`${LIVE_DEMO} button`)
      .first()
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(buttonOutline).toBe('solid');

    await gotoComponent(page, 'slider');
    const track = page.locator(`${LIVE_DEMO} [data-tkx-part="slider-track"]`).first();
    expect(await track.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    const [rangeBg, canvasBg] = await page
      .locator(`${LIVE_DEMO} [data-tkx-part="slider-range"]`)
      .first()
      .evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor]);
    expect(rangeBg).not.toBe(canvasBg);
  });
});

// Demo examples that paint with caller-chosen hex colours on purpose (they
// document overriding the theme), so the high-contrast theme does not apply.
// (axe's `exclude` does not drop a node that `include` names directly, so
// filter it out of the include selector instead.)
// They are Badge's "Custom Color via Theme" and Button's "Build Your Own"
// brand-colour examples: fixed brand hues with white text pass AA (4.5:1)
// but are not meant to reach the AAA 7:1 that this theme guarantees.
const THEMED_DEMOS = `${LIVE_DEMO}${[
  'Custom Color via Theme — createTheme',
  'Build Your Own — createTheme Brand Colors',
].map((title) => `:not([aria-label="Live demo: ${title}"])`).join('')}`;

const AAA_COMPONENTS = ['button', 'badge', 'alert', 'input', 'tabs', 'toggle', 'checkbox', 'pagination', 'table', 'card'];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`prefers-contrast: more (${colorScheme})`, () => {
    test.beforeEach(async ({ page }) => {
      // reducedMotion: entrance fades are mid-opacity when axe samples them,
      // which blends the colours and under-reports contrast.
      await page.emulateMedia({ contrast: 'more', colorScheme, reducedMotion: 'reduce' });
    });

    test('the high-contrast theme is applied', async ({ page }) => {
      await gotoComponent(page, 'button');
      const bg = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--tkx-bg').trim().toLowerCase(),
      );
      expect(bg).toBe(colorScheme === 'light' ? '#ffffff' : '#000000');
    });

    for (const slug of AAA_COMPONENTS) {
      test(`${slug}: text meets 7:1 (axe color-contrast-enhanced)`, async ({ page }) => {
        await gotoComponent(page, slug);
        const violations = await runAxe(page, {
          rules: ['color-contrast-enhanced'],
          include: THEMED_DEMOS,
        });
        expect(violations, formatViolations(violations)).toEqual([]);
      });
    }
  });
}
