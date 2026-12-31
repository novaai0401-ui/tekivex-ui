// @vitest-environment node
import { afterEach, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error -- plain build script without types
import { fixLinks } from '../scripts/site-links.mjs';

let dir = '';
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function site(html: string): string {
  dir = mkdtempSync(join(tmpdir(), 'site-'));
  mkdirSync(join(dir, 'themes'));
  writeFileSync(join(dir, 'themes/index.html'), '');
  writeFileSync(join(dir, 'index.html'), html);
  return dir;
}

it('adds the prefix to links that lack it and leaves the rest alone', () => {
  const kept =
    '<a href="/ui/themes/">a</a><a href="themes/">b</a><a href="#top">c</a>' +
    '<a href="https://example.com/themes/">d</a><a href="mailto:a@example.com">e</a>' +
    '<astro-island><a href="/themes/">demo</a></astro-island>';
  const d = site(`<a class="x" href="/themes/?q=1#dark">fix</a>${kept}`);
  expect(fixLinks(d, '/ui')).toEqual({ fixed: 1, broken: [] });
  expect(readFileSync(join(d, 'index.html'), 'utf8')).toBe(
    `<a class="x" href="/ui/themes/?q=1#dark">fix</a>${kept}`,
  );
});

it('reports links to pages that do not exist', () => {
  const d = site(
    '<a href="/gone/">a</a><a href="/ui/gone/">b</a><a href="https://www.tekivex.com/ui/gone/">c</a><a href="https://www.tekivex.com/ui/themes/">d</a>',
  );
  expect(fixLinks(d, '/ui')).toEqual({
    fixed: 0,
    broken: ['/ -> /gone/', '/ -> /ui/gone/', '/ -> https://www.tekivex.com/ui/gone/'],
  });
});

it('allows full links to articles on the main site, and no other page outside the prefix', () => {
  const d = site(
    '<a href="https://www.tekivex.com/use-cases/x">a</a><a href="/use-cases/x">b</a><a href="https://www.tekivex.com/themes/">c</a>',
  );
  expect(fixLinks(d, '/ui').broken).toEqual(['/ -> /use-cases/x', '/ -> https://www.tekivex.com/themes/']);
});

it('changes nothing for a site at the domain root', () => {
  expect(fixLinks(site('<a href="/themes/">a</a>'), '')).toEqual({ fixed: 0, broken: [] });
});
