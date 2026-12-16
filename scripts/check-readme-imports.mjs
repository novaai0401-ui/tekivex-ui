#!/usr/bin/env node
// check-readme-imports.mjs — every name README.md imports from tekivex-ui exists.
//
// README.md is the page npmjs.com shows, so a broken example there is the
// first thing many users copy. This reads every ```ts / ```tsx block, finds
// `import { … } from 'tekivex-ui'` or `'tekivex-ui/<entry>'`, and checks each
// name against what that entry's published type declarations export (runtime
// values and types alike), using the TypeScript compiler on the built dist/.
//
// Run after `npm run build`:  node scripts/check-readme-imports.mjs [file.md…]
// Exits 1 when a name or an entry point does not exist.

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['README.md'];

/** `tekivex-ui/agent` → the .d.ts that package.json "exports" names for it. */
function declarationFor(spec) {
  const sub = spec === PKG.name ? '.' : `.${spec.slice(PKG.name.length)}`;
  const entry = PKG.exports?.[sub];
  if (!entry) return { error: `no "${sub}" entry in package.json exports` };
  const types = entry.import?.types ?? entry.types;
  if (!types) return { error: `"${sub}" has no types condition` };
  const path = join(ROOT, types);
  if (!existsSync(path)) return { error: `${types} is missing (run npm run build first)` };
  return { path };
}

/** Named imports from tekivex-ui in the fenced ts/tsx/js/jsx blocks of a markdown file. */
function importsIn(file) {
  const text = readFileSync(resolve(ROOT, file), 'utf8');
  const out = [];
  const fence = /^```(?:ts|tsx|js|jsx|typescript|javascript)\s*\n([\s\S]*?)^```/gm;
  for (const block of text.matchAll(fence)) {
    const blockLine = text.slice(0, block.index).split('\n').length;
    const imp = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
    for (const m of block[1].matchAll(imp)) {
      const spec = m[2];
      if (spec !== PKG.name && !spec.startsWith(`${PKG.name}/`)) continue;
      const line = blockLine + block[1].slice(0, m.index).split('\n').length;
      const names = m[1]
        .split(',')
        .map((s) => s.replace(/\/\/.*$/gm, '').trim())
        .filter(Boolean)
        .map((s) => s.replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim())
        .filter(Boolean);
      out.push({ file, line, spec, names });
    }
  }
  return out;
}

const imports = files.flatMap(importsIn);
const specs = [...new Set(imports.map((i) => i.spec))];
const resolved = new Map(specs.map((s) => [s, declarationFor(s)]));

const program = ts.createProgram(
  [...resolved.values()].filter((r) => r.path).map((r) => r.path),
  { noEmit: true, skipLibCheck: true, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext },
);
const checker = program.getTypeChecker();
const exportsOf = new Map();
for (const [spec, r] of resolved) {
  if (!r.path) continue;
  const sf = program.getSourceFile(r.path);
  const sym = sf && checker.getSymbolAtLocation(sf);
  exportsOf.set(spec, new Set(sym ? checker.getExportsOfModule(sym).map((s) => s.getName()) : []));
}

const problems = [];
let checked = 0;
for (const { file, line, spec, names } of imports) {
  const r = resolved.get(spec);
  if (r.error) {
    problems.push(`${file}:${line}  '${spec}': ${r.error}`);
    continue;
  }
  for (const name of names) {
    checked++;
    if (!exportsOf.get(spec).has(name)) problems.push(`${file}:${line}  '${name}' is not exported by '${spec}'`);
  }
}

if (problems.length) {
  console.error(`✗ ${problems.length} README import(s) do not resolve:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ ${checked} names in ${imports.length} imports from ${specs.length} entry points resolve (${files.join(', ')}).`);
