// Guards the shape of bundle-budgets.json without needing a build: every
// file package.json "exports" points at has a budget, no budget is stale, and
// every consumer scenario imports through a real entry point. The sizes
// themselves are checked after `npm run build` by `npm run size:check` (CI).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error -- plain ESM script without type declarations
import { exportedFiles, formatBudgets } from '../scripts/check-bundle-budgets.mjs';

const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const raw = readFileSync(join(root, 'bundle-budgets.json'), 'utf8');
const budgets = JSON.parse(raw);

describe('bundle-budgets.json', () => {
  const exported: string[] = exportedFiles(pkg.exports);

  it('lists every exported JS/CSS file, ESM and CJS', () => {
    expect(exported).toContain('dist/index.js');
    expect(exported).toContain('dist/index.cjs');
    expect(exported).toContain('dist/tekivex-ui.css');
    expect(exported.some((f) => f.endsWith('.d.ts'))).toBe(false);
  });

  it('has a positive budget for every exported file and none for anything else', () => {
    expect(Object.keys(budgets.entries).sort()).toEqual(exported);
    for (const b of Object.values(budgets.entries) as Array<{ gzip: number }>) {
      expect(b.gzip).toBeGreaterThan(0);
    }
  });

  it('has scenarios that import through real entry points, each with a budget', () => {
    const subpaths = Object.keys(pkg.exports);
    expect(Object.keys(budgets.scenarios).length).toBeGreaterThan(0);
    for (const [name, s] of Object.entries(budgets.scenarios) as Array<[string, { imports: Record<string, string[]>; gzip: number }]>) {
      expect(s.gzip, name).toBeGreaterThan(0);
      for (const [spec, names] of Object.entries(s.imports)) {
        const sub = spec === pkg.name ? '.' : `./${spec.slice(pkg.name.length + 1)}`;
        expect(subpaths, `${name}: ${spec}`).toContain(sub);
        expect(Array.isArray(names), name).toBe(true);
      }
    }
  });

  it('is in the one-line-per-budget format that size:update writes', () => {
    expect(formatBudgets(budgets)).toBe(raw);
  });
});
