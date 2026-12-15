#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// a11y-report — the per-component accessibility report.
//
// Gathers the evidence the repository already has for each exported
// component (unit tests under the ARIA validator, the axe sweep of every demo
// page, real-browser keyboard and forced-colours tests, the manual
// screen-reader matrix, the APG audit) and writes:
//
//   metrics/component-a11y.json   machine-readable
//   docs/component-a11y.md        the report
//
// Usage (after `npm run build`, which provides the component list):
//   node scripts/a11y-report.mjs                    regenerate both files
//   node scripts/a11y-report.mjs --check            fail if they are out of date
//   node scripts/a11y-report.mjs --sweep-dir <dir>  first fold the per-page
//                                                   results the sweep wrote
//                                                   into metrics/a11y-sweep.json
// `npm run a11y:sweep` runs the browser sweep and then this with --sweep-dir.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  parseDemoRoutes, parseAuditTable, parseScreenReaderMatrix, parseHighContrastSpec,
  buildReport, formatJson, formatMarkdown, formatSweep,
} from './a11y-report-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
export const SWEEP_FILE = 'metrics/a11y-sweep.json';
export const JSON_FILE = 'metrics/component-a11y.json';
export const MD_FILE = 'docs/component-a11y.md';

function foldSweep(dir) {
  const axe = JSON.parse(read('node_modules/axe-core/package.json')).version;
  const pages = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    (pages[r.slug] ??= {})[r.colorScheme] = r.found;
  }
  for (const [slug, v] of Object.entries(pages)) {
    if (!v.light || !v.dark) throw new Error(`sweep results for ${slug} are missing a theme; did the sweep fail?`);
  }
  const routes = parseDemoRoutes(read('demo/App.tsx')).map((r) => r.slug);
  const missing = routes.filter((s) => !pages[s]);
  if (missing.length) throw new Error(`sweep results missing for: ${missing.join(', ')}`);
  return { axe, tags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], pages };
}

async function componentList() {
  const pkg = JSON.parse(read('package.json'));
  const out = [];
  for (const [sub, target] of Object.entries(pkg.exports)) {
    const file = typeof target === 'string' ? target : target?.import?.default ?? target?.default;
    if (!file || !/\.js$/.test(file)) continue;
    const mod = await import(/* @vite-ignore */ pathToFileURL(join(ROOT, file)).href);
    const entry = sub === '.' ? pkg.name : `${pkg.name}/${sub.slice(2)}`;
    for (const name of Object.keys(mod).filter((n) => /^Tkx[A-Z]/.test(n)).sort()) {
      if (out.some((c) => c.name === name)) continue;
      // Two names for one function (e.g. TkxPeerChat = TkxMessageThread).
      const same = out.find((c) => c.ref === mod[name]);
      out.push({ name, entry, ref: mod[name], ...(same ? { aliasOf: same.aliasOf ?? same.name } : {}) });
    }
  }
  return out;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

export async function gather() {
  const sweep = JSON.parse(read(SWEEP_FILE));
  const browserDir = join(ROOT, 'tests/browser');
  const unitTests = walk(join(ROOT, 'tests'))
    .filter((p) => /\.test\.tsx?$/.test(p) && !p.startsWith(browserDir))
    .sort()
    .map((p) => ({ file: relative(ROOT, p), src: readFileSync(p, 'utf8') }));
  const browserSpecs = Object.fromEntries(readdirSync(browserDir)
    .filter((f) => f.endsWith('.spec.ts') && !['a11y-sweep.spec.ts', 'high-contrast.spec.ts'].includes(f))
    .map((f) => [f.replace('.spec.ts', ''), readFileSync(join(browserDir, f), 'utf8')]));
  return buildReport({
    components: (await componentList()).map(({ ref, ...c }) => c),
    routes: parseDemoRoutes(read('demo/App.tsx')),
    sweep,
    unitTests,
    browserSpecs,
    highContrast: parseHighContrastSpec(read('tests/browser/high-contrast.spec.ts')),
    screenReader: parseScreenReaderMatrix(read('docs/a11y-screen-reader-matrix.md')),
    audit: parseAuditTable(read('docs/A11Y-AUDIT.md')),
  });
}

async function main() {
  const argv = process.argv.slice(2);
  if (!existsSync(join(ROOT, 'dist/index.js'))) {
    console.error('✗ dist/ not found. Run `npm run build` first.');
    process.exit(1);
  }
  const i = argv.indexOf('--sweep-dir');
  if (i >= 0) {
    writeFileSync(join(ROOT, SWEEP_FILE), formatSweep(foldSweep(argv[i + 1])));
    console.log(`✓ Updated ${SWEEP_FILE}`);
  }
  const report = await gather();
  const json = formatJson(report);
  const md = formatMarkdown(report);
  if (argv.includes('--check')) {
    const stale = [[JSON_FILE, json], [MD_FILE, md]]
      .filter(([f, text]) => !existsSync(join(ROOT, f)) || readFileSync(join(ROOT, f), 'utf8') !== text)
      .map(([f]) => f);
    if (stale.length) {
      console.error(`✗ ${stale.join(' and ')} out of date. Run \`npm run a11y:report\` and commit the result.`);
      process.exit(1);
    }
    console.log(`✓ ${MD_FILE} is up to date (${report.components.length} components, ${report.open.length} open axe findings).`);
    return;
  }
  writeFileSync(join(ROOT, JSON_FILE), json);
  writeFileSync(join(ROOT, MD_FILE), md);
  console.log(`✓ Wrote ${JSON_FILE} and ${MD_FILE}: ${report.components.length} components, ${report.open.length} open axe findings.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}
