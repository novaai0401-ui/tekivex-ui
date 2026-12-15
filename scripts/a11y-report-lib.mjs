// Pure helpers for scripts/a11y-report.mjs: parse the evidence the repository
// already holds, combine it per component, and render the report. No file or
// process access here, so tests can call them with fixtures.

/** Routes of the demo app: [{ slug, page, file }] from demo/App.tsx. */
export function parseDemoRoutes(appSource) {
  const files = Object.fromEntries(
    [...appSource.matchAll(/const (\w+Page) = lazy\(\(\) => import\('\.\/docs\/(\w+)'\)/g)].map((m) => [m[1], m[2]]),
  );
  return [...appSource.matchAll(/'\/components\/([a-z0-9-]+)': (\w+),/g)]
    .map(([, slug, page]) => ({ slug, page, file: files[page] ? `demo/docs/${files[page]}.tsx` : undefined }));
}

/** Pages whose name does not give the component they document. */
export const PAGE_COMPONENTS = {
  toast: ['TkxToastProvider'],
  typography: ['TkxTitle', 'TkxText', 'TkxParagraph'],
};

/** The components a demo route documents: TkxButton for ButtonPage, etc. */
export function componentsForRoute(route, exported) {
  if (PAGE_COMPONENTS[route.slug]) return PAGE_COMPONENTS[route.slug].filter((n) => exported.has(n));
  const guess = `Tkx${route.page.replace(/Page$/, '')}`;
  return exported.has(guess) ? [guess] : [];
}

/** Rows of the status table in docs/A11Y-AUDIT.md: [{ id, component, finding, status }]. */
export function parseAuditTable(md) {
  const rows = [];
  for (const line of md.split('\n')) {
    const m = /^\| ([HML]\d+) \| (Tkx\w+)[^|]*?— ([^|]+) \| (\w+) \|/.exec(line);
    if (m) rows.push({ id: m[1], component: m[2], finding: m[3].trim(), status: m[4] });
  }
  return rows;
}

/**
 * Rows of docs/a11y-screen-reader-matrix.md. A row may name several
 * components (`TkxPanInput` / `TkxVoterIdInput`) or a variant
 * (`TkxAlert` (variant=danger)); cells start with ✅, ⚠️, ❌, ◯ or "n/a".
 */
export function parseScreenReaderMatrix(md) {
  const rows = [];
  for (const line of md.split('\n')) {
    if (!/^\| `Tkx/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const names = [...cells[0].matchAll(/`(Tkx\w+)`/g)].map((m) => m[1]);
    const marks = cells.slice(1).map((c) => (c.startsWith('✅') ? 'pass' : c.startsWith('⚠') ? 'caveat' : c.startsWith('❌') ? 'fail' : c.startsWith('n/a') ? 'n/a' : 'untested'));
    rows.push({ label: cells[0].replace(/`/g, ''), names, marks });
  }
  return rows;
}

/** Fold screen-reader rows into one summary per component. */
export function screenReaderByComponent(rows) {
  const out = {};
  for (const r of rows) {
    for (const n of r.names) {
      const s = (out[n] ??= { pass: 0, caveat: 0, fail: 0, untested: 0, na: 0 });
      for (const m of r.marks) s[m === 'n/a' ? 'na' : m]++;
    }
  }
  return out;
}

/** Slugs the forced-colours / high-contrast spec exercises, by kind. */
export function parseHighContrastSpec(src) {
  const focus = [...src.matchAll(/\['([a-z0-9-]+)',\s*'[^']*'\]/g)].map((m) => m[1]);
  const state = [...src.matchAll(/\['([a-z0-9-]+)',\s*'[^']*',\s*'[^']*'\]/g)].map((m) => m[1]);
  const aaa = /AAA_COMPONENTS = \[([^\]]*)\]/.exec(src)?.[1].match(/'([a-z0-9-]+)'/g)?.map((s) => s.slice(1, -1)) ?? [];
  return { forcedColors: [...new Set([...focus, ...state])], aaa };
}

/** Count `test('keyboard…` cases in a per-component browser spec. */
export const countKeyboardTests = (src) => [...src.matchAll(/\btest\(\s*['`"]keyboard/g)].length;

/** Does a unit test file drive the keyboard? */
export const drivesKeyboard = (src) => /keyDown|keyboard\(|\.keyboard\b|key:\s*['"](Enter|Escape|Arrow|Tab| )/.test(src);

const IMPACT_ORDER = { critical: 0, serious: 1 };

/**
 * Combine everything into the report data.
 *   components   [{ name, entry }] every Tkx* export
 *   routes       parseDemoRoutes()
 *   sweep        metrics/a11y-sweep.json
 *   unitTests    [{ file, src }] unit test sources
 *   browserSpecs { [slug]: src } per-component browser specs
 *   highContrast parseHighContrastSpec()
 *   screenReader parseScreenReaderMatrix()
 *   audit        parseAuditTable()
 */
export function buildReport({ components, routes, sweep, unitTests, browserSpecs, highContrast, screenReader, audit }) {
  const exported = new Set(components.map((c) => c.name));
  const routeOf = {};
  for (const r of routes) for (const n of componentsForRoute(r, exported)) routeOf[n] ??= r.slug;
  const srBy = screenReaderByComponent(screenReader);
  const auditBy = {};
  for (const a of audit) (auditBy[a.component] ??= []).push(a);

  // Aliases (one function, two exported names) share their evidence.
  const groupOf = (name) => {
    const canon = components.find((c) => c.name === name)?.aliasOf ?? name;
    return [canon, ...components.filter((c) => c.aliasOf === canon).map((c) => c.name)];
  };
  const rows = components.map(({ name, entry, aliasOf }) => {
    const group = groupOf(name);
    const alt = group.join('|');
    // A file counts when it renders the component: a JSX tag or createElement.
    const renders = new RegExp(`<(?:${alt})[\\s/>]|createElement\\(\\s*(?:${alt})\\b`);
    const tests = unitTests.filter((t) => renders.test(t.src));
    const slug = group.map((n) => routeOf[n]).find(Boolean);
    const page = slug ? sweep.pages[slug] : undefined;
    const findings = (scheme) => Object.keys(page?.[scheme] ?? {}).sort();
    const findingsOf = group.flatMap((n) => auditBy[n] ?? []);
    const srOf = group.map((n) => srBy[n]).find(Boolean);
    return {
      name, entry, ...(aliasOf ? { aliasOf } : {}),
      unitTestFiles: tests.length,
      keyboardUnitFiles: tests.filter((t) => drivesKeyboard(t.src)).length,
      demo: slug ?? null,
      axe: page ? { light: findings('light'), dark: findings('dark') } : null,
      browserKeyboardTests: slug && browserSpecs[slug] ? countKeyboardTests(browserSpecs[slug]) : 0,
      forcedColors: Boolean(slug && highContrast.forcedColors.includes(slug)),
      aaa: Boolean(slug && highContrast.aaa.includes(slug)),
      screenReader: srOf ?? null,
      apg: { findings: findingsOf.length, fixed: findingsOf.filter((a) => a.status === 'Fixed').length },
    };
  });

  const open = [];
  for (const [slug, schemes] of Object.entries(sweep.pages)) {
    for (const scheme of ['light', 'dark']) {
      for (const [rule, v] of Object.entries(schemes[scheme] ?? {})) {
        open.push({ slug, scheme, rule, impact: v.impact, nodes: v.nodes });
      }
    }
  }
  open.sort((a, b) => (IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]) || a.slug.localeCompare(b.slug) || a.rule.localeCompare(b.rule) || a.scheme.localeCompare(b.scheme));

  const unmatchedScreenReader = screenReader.flatMap((r) => r.names).filter((n) => !exported.has(n));
  const contradicted = rows
    .filter((r) => r.screenReader && r.screenReader.caveat === 0 && r.screenReader.fail === 0 && r.screenReader.pass > 0 &&
      r.axe && (r.axe.light.length || r.axe.dark.length))
    .map((r) => r.name);

  return {
    axeVersion: sweep.axe,
    components: rows,
    open,
    unmatchedScreenReader: [...new Set(unmatchedScreenReader)].sort(),
    contradicted,
  };
}

/** One page per line. */
export function formatSweep(sweep) {
  const pages = Object.entries(sweep.pages).sort(([a], [b]) => a.localeCompare(b))
    .map(([slug, v]) => `    ${JSON.stringify(slug)}: ${JSON.stringify({ light: v.light, dark: v.dark })}`);
  return [
    '{',
    `  "$comment": ${JSON.stringify('Serious and critical axe violations per demo page, recorded by tests/browser/a11y-sweep.spec.ts. Re-measure with `npm run a11y:sweep`.')},`,
    `  "axe": ${JSON.stringify(sweep.axe)},`,
    `  "tags": ${JSON.stringify(sweep.tags)},`,
    `  "pages": {\n${pages.join(',\n')}\n  }`,
    '}',
    '',
  ].join('\n');
}

/** One component per line, so a change is a one-line diff. */
export function formatJson(report) {
  const lines = report.components.map((c) => `    ${JSON.stringify(c)}`);
  return [
    '{',
    `  "$comment": ${JSON.stringify('Per-component accessibility evidence. Generated by scripts/a11y-report.mjs; regenerate with `npm run a11y:report`.')},`,
    `  "axeVersion": ${JSON.stringify(report.axeVersion)},`,
    `  "components": [\n${lines.join(',\n')}\n  ],`,
    `  "open": ${JSON.stringify(report.open)},`,
    `  "unmatchedScreenReader": ${JSON.stringify(report.unmatchedScreenReader)},`,
    `  "contradicted": ${JSON.stringify(report.contradicted)}`,
    '}',
    '',
  ].join('\n');
}

const sr = (s) => {
  if (!s) return '—';
  const tested = s.pass + s.caveat + s.fail;
  if (s.fail) return `❌ ${s.fail} fail`;
  if (s.caveat) return `⚠️ ${s.pass}/${tested} (+${s.caveat} caveat)`;
  return `${s.pass}/${tested} ✅`;
};
const axeCell = (a) => {
  if (!a) return '—';
  const all = [...new Set([...a.light, ...a.dark])];
  return all.length ? `❌ ${all.map((r) => `\`${r}\``).join(', ')}` : '✅';
};

export function formatMarkdown(report) {
  const c = report.components;
  const count = (f) => c.filter(f).length;
  const withDemo = c.filter((r) => r.axe);
  const lines = [
    '# Component accessibility report',
    '',
    '<!-- Generated by scripts/a11y-report.mjs. Do not edit by hand: run `npm run a11y:report` (or `npm run a11y:sweep` to re-measure). -->',
    '',
    'Every exported component, with the accessibility evidence the repository',
    'actually has for it. Automated columns are measured or counted from the',
    'test suites; the screen-reader column is the manual record in',
    '[a11y-screen-reader-matrix.md](a11y-screen-reader-matrix.md), repeated as is.',
    'The overall audit status is in [A11Y-AUDIT.md](A11Y-AUDIT.md).',
    '',
    '## Summary',
    '',
    `- **${c.length}** exported components${count((r) => r.aliasOf) ? ` (${count((r) => r.aliasOf)} ${count((r) => r.aliasOf) === 1 ? 'is an alias' : 'are aliases'}: a second name for the same component, sharing its evidence)` : ''}.`,
    `- **${count((r) => r.unitTestFiles > 0)}** are rendered by unit tests. Every such render passes the WAI-ARIA 1.2 validator (\`npm run aria:check\`, a CI gate). **${count((r) => r.unitTestFiles === 0)}** are not rendered by any unit test.`,
    `- **${withDemo.length}** have a demo page that the axe sweep scans in light and dark (Chromium, WCAG 2.1 A + AA, axe-core ${report.axeVersion}). **${count((r) => r.axe && !r.axe.light.length && !r.axe.dark.length)}** of those have no serious or critical violations; **${count((r) => r.axe && (r.axe.light.length || r.axe.dark.length))}** have open findings (below).`,
    `- **${count((r) => r.browserKeyboardTests > 0)}** have real-browser keyboard tests (Chromium, Firefox, WebKit); **${count((r) => r.keyboardUnitFiles > 0)}** have keyboard tests in jsdom.`,
    `- **${count((r) => r.forcedColors)}** are checked in forced-colours mode and **${count((r) => r.aaa)}** against AAA contrast in the high-contrast themes.`,
    `- **${count((r) => r.screenReader)}** appear in the manual screen-reader matrix; **${count((r) => r.apg.findings > 0)}** had findings in the APG audit (all ${c.reduce((n, r) => n + r.apg.findings, 0) === c.reduce((n, r) => n + r.apg.fixed, 0) ? 'fixed' : 'not all fixed'}).`,
    '',
    '## Per component',
    '',
    'Columns: unit test files that render the component (those driving the',
    'keyboard in brackets) · axe on the demo page, light and dark ·',
    'real-browser keyboard tests · forced colours (FC) and AAA contrast checks ·',
    'manual screen-reader results (passing cells / tested cells across the five',
    'AT combinations) · APG audit findings fixed / found.',
    '',
    '| Component | Import from | Unit tests | axe (demo page) | Keyboard (browser) | FC / AAA | Screen reader (manual) | APG audit |',
    '|---|---|---:|---|---:|---|---|---|',
    ...c.map((r) => `| \`${r.name}\`${r.aliasOf ? ` (= \`${r.aliasOf}\`)` : ''} | \`${r.entry}\` | ${r.unitTestFiles ? `${r.unitTestFiles} (${r.keyboardUnitFiles})` : '**0**'} | ${axeCell(r.axe)} | ${r.browserKeyboardTests || '—'} | ${[r.forcedColors ? 'FC' : '', r.aaa ? 'AAA' : ''].filter(Boolean).join(' · ') || '—'} | ${sr(r.screenReader)} | ${r.apg.findings ? `${r.apg.fixed}/${r.apg.findings}` : '—'} |`),
    '',
    '## Open axe findings',
    '',
    ...(report.open.length === 0
      ? [
        'None. `tests/browser/a11y-sweep.spec.ts` finds no serious or critical',
        'violation on any demo page in either theme, and CI fails if one appears.',
        '',
      ]
      : [
        `Serious and critical violations on the demo pages, as measured by \`tests/browser/a11y-sweep.spec.ts\`. ${report.open.length} findings across ${new Set(report.open.map((o) => o.slug)).size} pages.`,
        'They are **untriaged**: the scan covers each page\'s live examples, so some',
        'may come from markup or colours the demo page sets itself rather than from',
        'the component. Each one needs attributing, then fixing in the component or',
        'the demo. CI fails when this list changes, so it cannot go stale.',
        '',
        '| Page | Theme | Rule | Impact | Elements |',
        '|---|---|---|---|---:|',
        ...report.open.map((o) => `| \`${o.slug}\` | ${o.scheme} | [\`${o.rule}\`](https://dequeuniversity.com/rules/axe/${report.axeVersion.split('.').slice(0, 2).join('.')}/${o.rule}) | ${o.impact} | ${o.nodes} |`),
        '',
      ]),
  ];
  if (report.contradicted.length || report.unmatchedScreenReader.length) {
    lines.push('## Records that disagree', '');
    if (report.contradicted.length) {
      lines.push(
        'The manual screen-reader matrix records only passes for these components, but',
        'the axe sweep has open serious or critical findings on their demo pages. If a',
        'finding is the component\'s, the matrix is out of date for it; if it is the',
        'demo\'s, say so when triaging. Until then, re-test these before relying on',
        'the matrix:',
        '',
        ...report.contradicted.map((n) => `- \`${n}\``),
        '',
      );
    }
    if (report.unmatchedScreenReader.length) {
      lines.push(
        'The screen-reader matrix has rows for names that `tekivex-ui` does not export',
        '(sister packages, renamed or removed components):',
        '',
        `${report.unmatchedScreenReader.map((n) => `\`${n}\``).join(', ')}`,
        '',
      );
    }
  }
  lines.push(
    '## How this is generated',
    '',
    '- **Components**: every `Tkx*` export of every entry point in `dist/`. Two names bound to the same function are reported as one component and its alias.',
    '- **Unit tests**: files under `tests/` (browser specs excluded) that render the component (`<TkxX` or `createElement(TkxX`). CI runs them all under the ARIA validator (`npm run aria:check`), so a render with a WAI-ARIA 1.2 violation fails.',
    '- **axe**: `tests/browser/a11y-sweep.spec.ts` loads each `/components/<page>` demo route in Chromium with `prefers-color-scheme` light and dark and runs axe-core\'s WCAG 2.1 A + AA rules on the live examples. Results: `metrics/a11y-sweep.json`. A page maps to the component it is named after (`ButtonPage` → `TkxButton`).',
    '- **Keyboard (browser)**: `keyboard…` tests in `tests/browser/<page>.spec.ts`, run in Chromium, Firefox and WebKit.',
    '- **FC / AAA**: the pages `tests/browser/high-contrast.spec.ts` checks in forced-colours mode and with axe\'s AAA contrast rule.',
    '- **Screen reader**: parsed from `docs/a11y-screen-reader-matrix.md`, a manual record that no test verifies.',
    '- **APG audit**: the status table in `docs/A11Y-AUDIT.md`.',
    '',
    '`npm run a11y:report` regenerates this file from those sources (after `npm run build`); `npm run a11y:sweep` re-runs the axe sweep first. CI fails if the file is out of date.',
    '',
  );
  return lines.join('\n');
}
