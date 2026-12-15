// Guards the per-component accessibility report without a build or browser:
// the committed JSON, sweep results and Markdown must be exactly what the
// generator writes, and the parsers must read the real source documents.
// After `npm run build`, CI also regenerates the report from scratch
// (`npm run a11y:report:check`) and re-runs the axe sweep it is based on
// (tests/browser/a11y-sweep.spec.ts).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseDemoRoutes, componentsForRoute, parseAuditTable, parseScreenReaderMatrix, screenReaderByComponent,
  parseHighContrastSpec, countKeyboardTests, drivesKeyboard, buildReport, formatJson, formatMarkdown, formatSweep,
  // @ts-expect-error -- plain ESM script without type declarations
} from '../scripts/a11y-report-lib.mjs';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const jsonText = read('metrics/component-a11y.json');
const report = JSON.parse(jsonText);
const sweepText = read('metrics/a11y-sweep.json');
const sweep = JSON.parse(sweepText);

type Row = { name: string; demo: string | null; axe: { light: string[]; dark: string[] } | null };

describe('committed report files', () => {
  it('metrics/component-a11y.json is in the generator format', () => {
    expect(jsonText).toBe(formatJson(report));
  });

  it('docs/component-a11y.md is generated from the committed JSON', () => {
    expect(read('docs/component-a11y.md')).toBe(formatMarkdown(report));
  });

  it('metrics/a11y-sweep.json is in the generator format and covers every demo route in both themes', () => {
    expect(sweepText).toBe(formatSweep(sweep));
    const routes = parseDemoRoutes(read('demo/App.tsx')).map((r: { slug: string }) => r.slug);
    expect(Object.keys(sweep.pages).sort()).toEqual([...routes].sort());
    for (const slug of routes) {
      expect(sweep.pages[slug], slug).toHaveProperty('light');
      expect(sweep.pages[slug], slug).toHaveProperty('dark');
    }
  });

  it('every demo route is attributed to a component', () => {
    const exported = new Set(report.components.map((c: Row) => c.name));
    for (const route of parseDemoRoutes(read('demo/App.tsx'))) {
      expect(componentsForRoute(route, exported), route.slug).not.toEqual([]);
    }
  });

  it('lists each open sweep finding exactly once', () => {
    const fromSweep = Object.values(sweep.pages).reduce(
      (n: number, p: any) => n + Object.keys(p.light).length + Object.keys(p.dark).length, 0);
    expect(report.open).toHaveLength(fromSweep);
  });
});

describe('parsers read the real documents', () => {
  it('reads all 35 findings of the APG audit status table', () => {
    const rows = parseAuditTable(read('docs/A11Y-AUDIT.md'));
    expect(rows).toHaveLength(35);
    expect(rows[0]).toMatchObject({ id: 'H1', component: 'TkxDropdown', status: 'Fixed' });
  });

  it('reads the screen-reader matrix, including multi-component and caveat rows', () => {
    const rows = parseScreenReaderMatrix(read('docs/a11y-screen-reader-matrix.md'));
    expect(rows.length).toBeGreaterThan(40);
    const by = screenReaderByComponent(rows);
    expect(by.TkxButton).toEqual({ pass: 5, caveat: 0, fail: 0, untested: 0, na: 0 });
    expect(by.TkxToggle.caveat).toBe(1);
    expect(by.TkxVoterIdInput).toBeDefined();
  });

  it('reads the forced-colours and AAA lists from the high-contrast spec', () => {
    const hc = parseHighContrastSpec(read('tests/browser/high-contrast.spec.ts'));
    expect(hc.aaa).toContain('button');
    expect(hc.forcedColors).toContain('slider');
  });

  it('counts keyboard tests', () => {
    expect(countKeyboardTests(read('tests/browser/button.spec.ts'))).toBeGreaterThan(0);
    expect(drivesKeyboard("fireEvent.keyDown(el, { key: 'Enter' })")).toBe(true);
    expect(drivesKeyboard('render(<TkxCard />)')).toBe(false);
  });
});

describe('buildReport', () => {
  const base = {
    components: [{ name: 'TkxFoo', entry: 'tekivex-ui' }, { name: 'TkxBar', entry: 'tekivex-ui' }],
    routes: [{ slug: 'foo', page: 'FooPage' }],
    sweep: { axe: '4.13.0', pages: { foo: { light: { 'color-contrast': { impact: 'serious', nodes: 2 } }, dark: {} } } },
    unitTests: [{ file: 'a.test.tsx', src: "render(<TkxFoo />); fireEvent.keyDown(x, { key: 'Enter' })" }, { file: 'b.test.tsx', src: '<TkxFooBar />' }],
    browserSpecs: { foo: "test('keyboard: x', () => {}); test('axe', () => {})" },
    highContrast: { forcedColors: ['foo'], aaa: [] },
    screenReader: [{ label: 'TkxFoo', names: ['TkxFoo'], marks: ['pass', 'pass'] }, { label: 'TkxGone', names: ['TkxGone'], marks: ['pass'] }],
    audit: [{ id: 'M1', component: 'TkxFoo', finding: 'x', status: 'Fixed' }],
  };

  it('combines the evidence per component', () => {
    const r = buildReport(base);
    expect(r.components[0]).toEqual({
      name: 'TkxFoo', entry: 'tekivex-ui', unitTestFiles: 1, keyboardUnitFiles: 1, demo: 'foo',
      axe: { light: ['color-contrast'], dark: [] }, browserKeyboardTests: 1, forcedColors: true, aaa: false,
      screenReader: { pass: 2, caveat: 0, fail: 0, untested: 0, na: 0 }, apg: { findings: 1, fixed: 1 },
    });
    expect(r.components[1]).toMatchObject({ name: 'TkxBar', unitTestFiles: 0, demo: null, axe: null });
  });

  it('flags a screen-reader pass that the axe sweep contradicts, and matrix rows with no export', () => {
    const r = buildReport(base);
    expect(r.contradicted).toEqual(['TkxFoo']);
    expect(r.unmatchedScreenReader).toEqual(['TkxGone']);
    expect(r.open).toEqual([{ slug: 'foo', scheme: 'light', rule: 'color-contrast', impact: 'serious', nodes: 2 }]);
  });

  it('renders a row per component and every open finding', () => {
    const md = formatMarkdown(buildReport(base));
    expect(md).toMatch(/\| `TkxFoo` \| `tekivex-ui` \| 1 \(1\) \| ❌ `color-contrast` \| 1 \| FC \| 2\/2 ✅ \| 1\/1 \|/);
    expect(md).toMatch(/\| `TkxBar` \| `tekivex-ui` \| \*\*0\*\* \| — \|/);
    expect(md).toMatch(/\| `foo` \| light \| \[`color-contrast`\]/);
  });
});
