#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// component-sizes — what each component costs a consumer, measured for real.
//
// For every `Tkx*` export of every package entry, two tiny apps are bundled
// from dist/ the same way check-bundle-budgets.mjs bundles its scenarios
// (Vite, minified, tree-shaken, NODE_ENV=production, peers external) and
// gzipped:
//
//   alone   `export { TkxX } from 'tekivex-ui'`: the whole cost of using
//           only this component, shared engine and theme included.
//   added   size of { TkxButton, TkxX } minus size of { TkxButton }: what
//           this component adds to an app that already uses the shared
//           engine. This is the number to compare components by.
//
// The results are committed in metrics/component-sizes.json and rendered as
// docs/component-sizes.md.
//
// Usage (after `npm run build`):
//   node scripts/component-sizes.mjs            check: fail if a component is
//                                               new, gone, or has grown more
//                                               than the tolerance below
//   node scripts/component-sizes.mjs --update   re-measure and rewrite the
//                                               JSON and the Markdown table
//
// Growth is allowed when it is explained: run --update, commit both files
// and say in the PR why the component got bigger.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { measureScenario } from './check-bundle-budgets.mjs';
import { BASELINE, GROWTH_PCT, GROWTH_BYTES, kb, formatJson, formatMarkdown, compare } from './component-sizes-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
export const JSON_FILE = join(ROOT, 'metrics/component-sizes.json');
export const MD_FILE = join(ROOT, 'docs/component-sizes.md');

/** Builds run this many at a time. */
const CONCURRENCY = 6;

/** Package entries whose ESM file exports `Tkx*` names, with those names. */
async function componentExports() {
  const out = [];
  for (const [sub, target] of Object.entries(PKG.exports)) {
    const file = typeof target === 'string' ? target : target?.import?.default ?? target?.default;
    if (!file || !/\.js$/.test(file)) continue;
    const mod = await import(/* @vite-ignore */ pathToFileURL(join(ROOT, file)).href);
    const names = Object.keys(mod).filter((n) => /^Tkx[A-Z]/.test(n)).sort();
    if (names.length) out.push({ spec: sub === '.' ? PKG.name : `${PKG.name}/${sub.slice(2)}`, names });
  }
  return out;
}

async function pool(items, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i]); }
  }));
  return results;
}

/** Imports for a scenario that uses `extra` alongside the baseline. */
function withBaseline(spec, name) {
  const imports = { [BASELINE.spec]: [BASELINE.name] };
  imports[spec] = [...(imports[spec] ?? []), name].filter((n, i, a) => a.indexOf(n) === i);
  return imports;
}

export async function measureAll() {
  const baseline = await measureScenario({ imports: { [BASELINE.spec]: [BASELINE.name] } });
  const entries = await componentExports();
  const jobs = entries.flatMap(({ spec, names }) => names.map((name) => ({ spec, name })));
  const sizes = await pool(jobs, async ({ spec, name }) => {
    const alone = await measureScenario({ imports: { [spec]: [name] } });
    const both = await measureScenario({ imports: withBaseline(spec, name) });
    return { alone, added: Math.max(0, both - baseline) };
  });
  const components = {};
  jobs.forEach(({ spec, name }, i) => { (components[spec] ??= {})[name] = sizes[i]; });
  return { baseline: { ...BASELINE, gzip: baseline }, components };
}

async function main() {
  const update = process.argv.includes('--update');
  if (!existsSync(join(ROOT, 'dist'))) {
    console.error('✗ dist/ not found. Run `npm run build` first.');
    process.exit(1);
  }
  const started = Date.now();
  const fresh = await measureAll();
  const count = Object.values(fresh.components).reduce((n, c) => n + Object.keys(c).length, 0);
  console.log(`Measured ${count} components in ${((Date.now() - started) / 1000).toFixed(0)} s.`);

  if (update) {
    writeFileSync(JSON_FILE, formatJson(fresh));
    writeFileSync(MD_FILE, formatMarkdown(fresh));
    console.log('Updated metrics/component-sizes.json and docs/component-sizes.md.');
    return;
  }
  if (!existsSync(JSON_FILE)) {
    console.error('✗ metrics/component-sizes.json is missing. Run `npm run size:components:update`.');
    process.exit(1);
  }
  const errors = compare(JSON.parse(readFileSync(JSON_FILE, 'utf8')), fresh);
  const top = Object.entries(fresh.components)
    .flatMap(([s, c]) => Object.entries(c).map(([n, v]) => ({ n, s, ...v })))
    .sort((a, b) => b.added - a.added).slice(0, 15);
  const summary = [
    '### Largest components (added to an app that uses TkxButton)',
    '',
    '| Component | Added | Alone |', '|---|---:|---:|',
    ...top.map((c) => `| \`${c.n}\` | ${kb(c.added)} | ${kb(c.alone)} |`),
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (errors.length) {
    console.error(errors.map((e) => `✗ ${e}`).join('\n'));
    console.error('\nIf the change is intended, run `npm run size:components:update`, commit both files and explain the growth in the PR.');
    process.exit(1);
  }
  console.log(`✓ ${count} component sizes within ${GROWTH_PCT * 100}% / ${GROWTH_BYTES} B of the recorded values.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
