#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// check-bundle-budgets — enforce gzip size budgets for the published package.
//
// Two kinds of budget live in bundle-budgets.json:
//
//   entries    One per file that package.json "exports" points at (ESM, CJS
//              and CSS). Every exported file must have a budget, and every
//              budget must name an exported file, so a new entry point cannot
//              ship untracked and a removed one cannot leave a stale budget.
//
//   scenarios  What a consumer actually pays: a tiny app that imports a few
//              named exports is bundled from dist/ with Vite (minified,
//              tree-shaken, React external, NODE_ENV=production) and the
//              output is gzipped. Peer dependencies (React, recharts, three)
//              stay external, so only this package's code is counted. This
//              catches tree-shaking regressions that per-file sizes cannot see.
//
// Usage (after `npm run build`):
//   node scripts/check-bundle-budgets.mjs            check, exit 1 on failure
//   node scripts/check-bundle-budgets.mjs --update   rewrite every budget to
//                                                    current size + headroom
//
// Raising a budget is a reviewed change: run --update, commit the JSON diff
// and say in the PR why the growth is worth it.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, existsSync, mkdtempSync, readdirSync, rmSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUDGETS_FILE = join(ROOT, 'bundle-budgets.json');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const PEERS = Object.keys(PKG.peerDependencies ?? {});

/** Headroom given to a budget by --update. */
const HEADROOM = 0.05;
/** Budgets are rounded up to this many bytes so small changes don't churn the file. */
const ROUND_TO = 256;
/** Below this share of its budget, a row is flagged as loose (not a failure). */
const LOOSE_BELOW = 0.8;

const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const budgetFor = (size) => Math.ceil((size * (1 + HEADROOM)) / ROUND_TO) * ROUND_TO;

/** Every JS/CSS file reachable through package.json "exports" (types excluded). */
export function exportedFiles(exportsField) {
  const files = new Set();
  const visit = (node, key) => {
    if (typeof node === 'string') {
      if (key !== 'types' && /\.(c?js|mjs|css)$/.test(node)) files.add(node.replace(/^\.\//, ''));
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) visit(v, k);
    }
  };
  visit(exportsField);
  return [...files].sort();
}

/** Resolve `tekivex-ui` / `tekivex-ui/<sub>` to its ESM file in dist/. */
function resolveSpecifier(spec) {
  const sub = spec === PKG.name ? '.' : `./${spec.slice(PKG.name.length + 1)}`;
  const target = PKG.exports?.[sub];
  const file = typeof target === 'string' ? target : target?.import?.default ?? target?.default;
  if (!file) throw new Error(`"${spec}" is not an export of ${PKG.name}`);
  return join(ROOT, file);
}

/** One budget per line, so a size change is a one-line diff. */
export function formatBudgets(budgets) {
  const block = (obj) => Object.entries(obj).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return [
    '{',
    `  "$comment": ${JSON.stringify(budgets.$comment ?? '')},`,
    `  "entries": {\n${block(budgets.entries)}\n  },`,
    `  "scenarios": {\n${block(budgets.scenarios)}\n  }`,
    '}',
    '',
  ].join('\n');
}

export async function measureScenario(scenario) {
  const { build } = await import('vite');
  const dir = mkdtempSync(join(tmpdir(), 'tkx-budget-'));
  try {
    // An empty name list means "import for side effects only": whatever is
    // left after tree-shaking runs on import whether or not it is used.
    const lines = Object.entries(scenario.imports).map(([spec, names]) =>
      names.length
        ? `export { ${names.join(', ')} } from ${JSON.stringify(resolveSpecifier(spec))};`
        : `import ${JSON.stringify(resolveSpecifier(spec))};`,
    );
    writeFileSync(join(dir, 'entry.js'), `${lines.join('\n')}\n`);
    await build({
      root: dir,
      configFile: false,
      logLevel: 'silent',
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        outDir: join(dir, 'out'),
        minify: true,
        lib: { entry: join(dir, 'entry.js'), formats: ['es'], fileName: 'bundle' },
        rollupOptions: { external: (id) => PEERS.some((p) => id === p || id.startsWith(`${p}/`)) },
      },
    });
    const out = readdirSync(join(dir, 'out')).filter((f) => /\.[cm]?js$/.test(f));
    return out.reduce((sum, f) => sum + gz(readFileSync(join(dir, 'out', f))), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const update = process.argv.includes('--update');
  if (!existsSync(join(ROOT, 'dist'))) {
    console.error('✗ dist/ not found. Run `npm run build` first.');
    process.exit(1);
  }
  const budgets = JSON.parse(readFileSync(BUDGETS_FILE, 'utf8'));
  budgets.entries ??= {};
  budgets.scenarios ??= {};

  const errors = [];
  const rows = [];
  const exported = exportedFiles(PKG.exports);

  // Entry points
  for (const file of exported) {
    const abs = join(ROOT, file);
    if (!existsSync(abs)) { errors.push(`${file}: exported but missing from dist/`); continue; }
    const size = gz(readFileSync(abs));
    if (update) budgets.entries[file] = { gzip: budgetFor(size) };
    const budget = budgets.entries[file]?.gzip;
    if (budget == null) errors.push(`${file}: exported but has no budget in bundle-budgets.json`);
    rows.push({ kind: 'entry', name: file, size, budget });
  }
  for (const file of Object.keys(budgets.entries)) {
    if (!exported.includes(file)) {
      if (update) delete budgets.entries[file];
      else errors.push(`${file}: has a budget but is no longer exported (remove it)`);
    }
  }

  // Consumer scenarios
  for (const [name, scenario] of Object.entries(budgets.scenarios)) {
    let size;
    try {
      size = await measureScenario(scenario);
    } catch (err) {
      errors.push(`scenario "${name}": ${err.message}`);
      continue;
    }
    if (update) scenario.gzip = budgetFor(size);
    rows.push({ kind: 'scenario', name, size, budget: scenario.gzip });
  }

  // Report
  const table = ['| | Name | gzip | Budget | Used |', '|---|---|---:|---:|---:|'];
  for (const r of rows) {
    const used = r.budget ? r.size / r.budget : NaN;
    if (r.budget != null && r.size > r.budget) errors.push(`${r.name}: ${kb(r.size)} gzip exceeds its ${kb(r.budget)} budget`);
    const flag = r.budget == null ? '✗' : r.size > r.budget ? '✗' : used < LOOSE_BELOW ? '◦' : '✓';
    table.push(`| ${flag} | ${r.kind === 'scenario' ? `scenario: ${r.name}` : `\`${r.name}\``} | ${kb(r.size)} | ${r.budget ? kb(r.budget) : '—'} | ${Number.isNaN(used) ? '—' : `${Math.round(used * 100)}%`} |`);
  }
  const report = `### Bundle budgets\n\n${table.join('\n')}\n\n✓ within budget · ◦ under ${LOOSE_BELOW * 100}% of budget (tighten with \`npm run size:update\`) · ✗ failing\n`;
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);

  if (update) {
    writeFileSync(BUDGETS_FILE, formatBudgets(budgets));
    console.log(`Updated ${BUDGETS_FILE.replace(`${ROOT}/`, '')} (current size + ${HEADROOM * 100}%, rounded up to ${ROUND_TO} B).`);
    const fatal = errors.filter((e) => !/exceeds its/.test(e));
    if (fatal.length) { console.error(fatal.map((e) => `✗ ${e}`).join('\n')); process.exit(1); }
    return;
  }
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    console.error('\nIf the growth is intended, run `npm run size:update` and explain it in the PR.');
    process.exit(1);
  }
  console.log(`✓ ${rows.length} budgets checked, all within limits.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
