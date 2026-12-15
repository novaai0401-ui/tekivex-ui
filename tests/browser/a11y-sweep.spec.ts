import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { gotoComponent, injectAxe, WCAG21_AA_TAGS, LIVE_DEMO } from './helpers';

// ─────────────────────────────────────────────────────────────────────────────
// Every component demo page, light and dark: axe-core (WCAG 2.1 A + AA) on the
// page's live examples, in Chromium.
//
// The per-component specs (button.spec.ts, …) cover 20 components in depth.
// This sweep covers every page shallowly, and is the measured input to
// docs/component-a11y.md. Its serious and critical results are committed in
// metrics/a11y-sweep.json, and a run fails when they differ, both ways:
//
//   - a new serious/critical rule on a page is a regression;
//   - a recorded one that no longer fires means a fix landed and the report
//     is stale.
//
// Either way: `npm run a11y:sweep` re-runs this sweep, rewrites the JSON and
// regenerates the report. Commit both and say in the PR what changed.
//
// The scan covers the demo's live examples, so it can also flag markup the
// demo page wrote itself; the report lists findings as untriaged until
// someone attributes them.
// ─────────────────────────────────────────────────────────────────────────────

const ROUTES = [...readFileSync(path.resolve('demo/App.tsx'), 'utf8').matchAll(/'\/components\/([a-z0-9-]+)':/g)].map((m) => m[1]);
const RECORDED = JSON.parse(readFileSync(path.resolve('metrics/a11y-sweep.json'), 'utf8')) as {
  pages: Record<string, Record<'light' | 'dark', Record<string, { impact: string; nodes: number }>>>;
};
const OUT = process.env.TKX_A11Y_SWEEP_OUT;

test.describe.configure({ mode: 'parallel' });
test.skip(({ browserName }) => browserName !== 'chromium', 'the sweep runs in Chromium; per-component specs cover all three engines');

test('the sweep finds every component route', () => {
  expect(ROUTES.length).toBeGreaterThan(50);
});

for (const slug of ROUTES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${slug} (${colorScheme})`, async ({ page }) => {
      // TkxOTP calls navigator.credentials.get({ otp }) on mount (WebOTP).
      // Headless Chromium crashes the tab on that request; real browsers just
      // wait for an SMS. Hide the API so the page can be scanned.
      await page.addInitScript(() => { delete (window as { OTPCredential?: unknown }).OTPCredential; });
      // The demo picks its theme from prefers-color-scheme on first load.
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await gotoComponent(page, slug);
      await injectAxe(page);
      const violations = await page.evaluate(async ({ sel, tags }) => {
        const r = await (window as any).axe.run({ include: [[sel]] }, {
          runOnly: { type: 'tag', values: tags },
          resultTypes: ['violations'],
        });
        return r.violations.map((v: any) => ({
          id: v.id, impact: v.impact, nodes: v.nodes.length,
          targets: v.nodes.slice(0, 3).map((n: any) => n.target.join(' ')),
        }));
      }, { sel: LIVE_DEMO, tags: WCAG21_AA_TAGS }) as Array<{ id: string; impact: string; nodes: number; targets: string[] }>;

      const found = Object.fromEntries(violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((v) => [v.id, { impact: v.impact, nodes: v.nodes }]));

      if (OUT) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(path.join(OUT, `${slug}.${colorScheme}.json`), JSON.stringify({ slug, colorScheme, found }));
        return;
      }

      const recorded = RECORDED.pages[slug]?.[colorScheme];
      expect(recorded, `${slug} (${colorScheme}) is not in metrics/a11y-sweep.json; run \`npm run a11y:sweep\``).toBeDefined();
      const detail = violations
        .filter((v) => found[v.id])
        .map((v) => `  [${v.impact}] ${v.id} ×${v.nodes}: ${v.targets.join(' | ')}`)
        .join('\n');
      expect(
        Object.keys(found),
        `Serious/critical axe rules on ${slug} (${colorScheme}) differ from metrics/a11y-sweep.json.\n` +
          `A new rule is a regression; a missing one means a fix landed. Either way run \`npm run a11y:sweep\`\n` +
          `and commit the JSON and docs/component-a11y.md.\nNow:\n${detail || '  (none)'}`,
      ).toEqual(Object.keys(recorded!));
    });
  }
}
