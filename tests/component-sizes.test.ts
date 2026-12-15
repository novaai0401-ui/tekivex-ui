// Guards metrics/component-sizes.json and docs/component-sizes.md without a
// build: both must be exactly what scripts/component-sizes.mjs writes, and the
// growth check must flag what it promises to. The sizes themselves are
// re-measured after `npm run build` by `npm run size:components` (CI).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  formatJson, formatMarkdown, compare, GROWTH_BYTES, GROWTH_PCT, BASELINE,
  // @ts-expect-error -- plain ESM script without type declarations
} from '../scripts/component-sizes-lib.mjs';

const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const raw = readFileSync(join(root, 'metrics/component-sizes.json'), 'utf8');
const data = JSON.parse(raw);
type Size = { alone: number; added: number };

describe('metrics/component-sizes.json', () => {
  it('is in the one-line-per-component format the script writes', () => {
    expect(raw).toBe(formatJson(data));
  });

  it('records the baseline it measures "added" against', () => {
    expect(data.baseline).toMatchObject(BASELINE);
    expect(data.baseline.gzip).toBeGreaterThan(0);
  });

  it('covers only real entry points, with sane sizes', () => {
    const subpaths = Object.keys(pkg.exports);
    let count = 0;
    for (const [spec, comps] of Object.entries(data.components) as Array<[string, Record<string, Size>]>) {
      const sub = spec === pkg.name ? '.' : `./${spec.slice(pkg.name.length + 1)}`;
      expect(subpaths).toContain(sub);
      for (const [name, s] of Object.entries(comps)) {
        count++;
        expect(name).toMatch(/^Tkx[A-Z]/);
        expect(s.alone, name).toBeGreaterThan(0);
        expect(s.added, name).toBeGreaterThanOrEqual(0);
      }
    }
    expect(count).toBeGreaterThan(100);
    expect(data.components[pkg.name]).toHaveProperty('TkxButton');
  });
});

describe('docs/component-sizes.md', () => {
  it('is generated from the committed JSON', () => {
    expect(readFileSync(join(root, 'docs/component-sizes.md'), 'utf8')).toBe(formatMarkdown(data));
  });
});

describe('compare()', () => {
  const at = (alone: number, extra: Record<string, Size> = {}) => ({
    baseline: data.baseline,
    components: { 'tekivex-ui': { TkxA: { alone, added: 100 }, ...extra } },
  });
  const big = 20_000;

  it('passes unchanged and shrinking sizes', () => {
    expect(compare(at(big), at(big))).toEqual([]);
    expect(compare(at(big), at(big - 5_000))).toEqual([]);
  });

  it(`tolerates growth within ${GROWTH_PCT * 100}% or ${GROWTH_BYTES} B`, () => {
    expect(compare(at(big), at(big + Math.floor(big * GROWTH_PCT)))).toEqual([]);
    expect(compare(at(2_000), at(2_000 + GROWTH_BYTES))).toEqual([]);
  });

  it('flags growth beyond both limits', () => {
    const errs = compare(at(big), at(big + Math.ceil(big * GROWTH_PCT) + 1));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(/tekivex-ui TkxA: .* up /);
  });

  it('flags new and removed components', () => {
    expect(compare(at(big), at(big, { TkxB: { alone: 1, added: 1 } }))[0]).toMatch(/TkxB: new component/);
    expect(compare(at(big, { TkxB: { alone: 1, added: 1 } }), at(big))[0]).toMatch(/TkxB: recorded but no longer exported/);
  });
});
