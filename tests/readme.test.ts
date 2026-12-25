import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import facts from '../landing/src/compare/mui-grid.json';

const ROOT = join(__dirname, '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

describe('README', () => {
  const readme = read('README.md');

  it('compares features and versions exactly as the comparison page does', () => {
    const rows = [...readme.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].map((m) => m.slice(1, 5)).slice(1);
    expect(rows).toEqual(facts.features.map((f) => [f.feature, f.tekivex, f.mui, f.ag]));
    const { tekivex, mui, ag, checked } = facts.versions;
    expect(readme).toContain(`Checked in ${checked} against tekivex-ui ${tekivex}, MUI X ${mui} and AG Grid ${ag}.`);
  });

  // npmjs.com shows this file too, where relative links are not reliable.
  it('uses only absolute links, and its repository links point at files that exist', () => {
    const urls = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]!);
    expect(urls.filter((u) => !u.startsWith('https://'))).toEqual([]);
    const files = urls.flatMap((u) => u.match(/novaai0401-ui\/tekivex-ui\/(?:blob\/)?master\/([^#]+)/)?.[1] ?? []);
    expect(files.length).toBeGreaterThan(5);
    expect(files.filter((f) => !existsSync(join(ROOT, f)))).toEqual([]);
  });
});

it('docs/library.md links to files that exist', () => {
  const file = 'docs/library.md';
  const links = [...read(file).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]!).filter((u) => !/^(https?:|#)/.test(u));
  expect(links.length).toBeGreaterThan(5);
  expect(links.filter((u) => !existsSync(join(ROOT, dirname(file), u.split('#')[0]!)))).toEqual([]);
});
